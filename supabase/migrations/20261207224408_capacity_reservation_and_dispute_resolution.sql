CREATE TABLE IF NOT EXISTS public.capacity_slots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  case_id UUID REFERENCES public.industrial_cases(id) ON DELETE SET NULL,
  starts_at TIMESTAMPTZ NOT NULL,
  ends_at TIMESTAMPTZ NOT NULL,
  capacity_units INTEGER NOT NULL CHECK (capacity_units > 0),
  reserved_units INTEGER NOT NULL DEFAULT 0
    CHECK (reserved_units >= 0 AND reserved_units <= capacity_units),
  status TEXT NOT NULL DEFAULT 'open'
    CHECK (status IN ('open', 'held', 'closed', 'cancelled')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  CHECK (ends_at > starts_at)
);

CREATE INDEX IF NOT EXISTS idx_capacity_slots_supplier_time
  ON public.capacity_slots(supplier_id, starts_at, ends_at);
CREATE INDEX IF NOT EXISTS idx_capacity_slots_case
  ON public.capacity_slots(case_id);

ALTER TABLE public.capacity_slots ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.capacity_slots FROM anon;
GRANT SELECT, INSERT, UPDATE ON public.capacity_slots TO authenticated;

CREATE POLICY capacity_slots_select_parties
  ON public.capacity_slots FOR SELECT TO authenticated
  USING (
    supplier_id = auth.uid()
    OR case_id IN (SELECT id FROM public.industrial_cases WHERE buyer_id = auth.uid())
  );

CREATE POLICY capacity_slots_insert_supplier
  ON public.capacity_slots FOR INSERT TO authenticated
  WITH CHECK (supplier_id = auth.uid());

CREATE POLICY capacity_slots_update_supplier
  ON public.capacity_slots FOR UPDATE TO authenticated
  USING (supplier_id = auth.uid())
  WITH CHECK (supplier_id = auth.uid());

CREATE OR REPLACE FUNCTION public.reserve_capacity_slot(
  p_slot_id UUID,
  p_units INTEGER
)
RETURNS public.capacity_slots
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  slot_row public.capacity_slots;
BEGIN
  IF auth.uid() IS NULL OR p_units IS NULL OR p_units <= 0 THEN
    RAISE EXCEPTION 'authenticated user and positive units are required';
  END IF;

  SELECT *
    INTO slot_row
  FROM public.capacity_slots
  WHERE id = p_slot_id
    AND supplier_id = auth.uid()
    AND status IN ('open', 'held')
  FOR UPDATE;

  IF slot_row.id IS NULL THEN
    RAISE EXCEPTION 'capacity slot not found or not owned by current supplier';
  END IF;
  IF slot_row.reserved_units + p_units > slot_row.capacity_units THEN
    RAISE EXCEPTION 'capacity slot has insufficient remaining units';
  END IF;

  UPDATE public.capacity_slots
  SET reserved_units = reserved_units + p_units,
      status = CASE
        WHEN reserved_units + p_units = capacity_units THEN 'held'
        ELSE status
      END,
      updated_at = now()
  WHERE id = p_slot_id
  RETURNING * INTO slot_row;

  RETURN slot_row;
END;
$$;

GRANT EXECUTE ON FUNCTION public.reserve_capacity_slot(UUID, INTEGER) TO authenticated;

CREATE TABLE IF NOT EXISTS public.dispute_resolutions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE RESTRICT,
  outcome TEXT NOT NULL
    CHECK (outcome IN ('refund_full', 'refund_partial', 'release_payment', 'reject')),
  refund_cents BIGINT NOT NULL DEFAULT 0 CHECK (refund_cents >= 0),
  penalty_cents BIGINT NOT NULL DEFAULT 0 CHECK (penalty_cents >= 0),
  reason TEXT NOT NULL,
  decided_by UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  decided_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.dispute_resolutions ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.dispute_resolutions FROM anon;
GRANT SELECT, INSERT ON public.dispute_resolutions TO authenticated;

CREATE POLICY dispute_resolutions_select_parties
  ON public.dispute_resolutions FOR SELECT TO authenticated
  USING (
    order_id IN (
      SELECT id FROM public.orders
      WHERE buyer_id = auth.uid()
         OR supplier_id = auth.uid()
         OR EXISTS (
           SELECT 1 FROM public.profiles
           WHERE id = auth.uid() AND role = 'admin'
         )
    )
  );

CREATE POLICY dispute_resolutions_insert_admin
  ON public.dispute_resolutions FOR INSERT TO authenticated
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  ));

DROP POLICY IF EXISTS orders_select_admin ON public.orders;
CREATE POLICY orders_select_admin
  ON public.orders FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  ));

DROP POLICY IF EXISTS orders_update_admin ON public.orders;
CREATE POLICY orders_update_admin
  ON public.orders FOR UPDATE TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'admin'
  ));

CREATE OR REPLACE FUNCTION public.resolve_order_dispute(
  p_order_id UUID,
  p_outcome TEXT,
  p_refund_cents BIGINT,
  p_penalty_cents BIGINT,
  p_reason TEXT
)
RETURNS public.dispute_resolutions
LANGUAGE plpgsql
SET search_path = public
AS $$
DECLARE
  actor_role user_role;
  order_row public.orders;
  resolution public.dispute_resolutions;
BEGIN
  SELECT role INTO actor_role FROM public.profiles WHERE id = auth.uid();
  IF actor_role IS DISTINCT FROM 'admin' THEN
    RAISE EXCEPTION 'only an admin can resolve a dispute';
  END IF;

  SELECT * INTO order_row
  FROM public.orders
  WHERE id = p_order_id
  FOR UPDATE;
  IF order_row.id IS NULL OR order_row.status <> 'disputed' THEN
    RAISE EXCEPTION 'order must be disputed before resolution';
  END IF;
  IF p_refund_cents < 0 OR p_penalty_cents < 0
     OR p_refund_cents + p_penalty_cents > order_row.gmv_cents THEN
    RAISE EXCEPTION 'resolution amounts exceed order GMV';
  END IF;
  IF p_outcome = 'refund_full' AND p_refund_cents <> order_row.gmv_cents THEN
    RAISE EXCEPTION 'full refund must equal order GMV';
  END IF;
  IF p_outcome = 'refund_partial' AND p_refund_cents = 0 THEN
    RAISE EXCEPTION 'partial refund must be positive';
  END IF;

  INSERT INTO public.dispute_resolutions (
    order_id, outcome, refund_cents, penalty_cents, reason, decided_by
  )
  VALUES (
    p_order_id, p_outcome, p_refund_cents, p_penalty_cents, p_reason, auth.uid()
  )
  RETURNING * INTO resolution;

  UPDATE public.orders
  SET payment_status = CASE
        WHEN p_refund_cents = order_row.gmv_cents THEN 'refunded'::payment_status
        ELSE payment_status
      END,
      status = CASE
        WHEN p_outcome = 'reject' THEN 'delivered'::order_status
        ELSE status
      END
  WHERE id = p_order_id;

  RETURN resolution;
END;
$$;

GRANT EXECUTE ON FUNCTION public.resolve_order_dispute(UUID, TEXT, BIGINT, BIGINT, TEXT)
  TO authenticated;