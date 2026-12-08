CREATE TABLE IF NOT EXISTS public.listing_stock_reservations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE CASCADE,
  listing_id UUID NOT NULL REFERENCES public.listings(id) ON DELETE RESTRICT,
  quantity INTEGER NOT NULL CHECK (quantity > 0),
  status TEXT NOT NULL DEFAULT 'reserved'
    CHECK (status IN ('reserved', 'consumed', 'released')),
  expires_at TIMESTAMPTZ NOT NULL DEFAULT (now() + interval '30 minutes'),
  released_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.listing_stock_reservations ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.listing_stock_reservations FROM anon, authenticated;
GRANT SELECT ON public.listing_stock_reservations TO authenticated;

CREATE POLICY listing_stock_reservations_select_parties
  ON public.listing_stock_reservations FOR SELECT TO authenticated
  USING (order_id IN (
    SELECT id FROM public.orders WHERE buyer_id = auth.uid() OR supplier_id = auth.uid()
  ));

CREATE OR REPLACE FUNCTION public.reserve_listing_stock(
  p_order_id UUID,
  p_listing_id UUID,
  p_quantity INTEGER
)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  reserved BOOLEAN := FALSE;
BEGIN
  IF p_quantity IS NULL OR p_quantity < 1 THEN
    RAISE EXCEPTION 'invalid reservation quantity';
  END IF;

  UPDATE public.listings l
  SET stock = l.stock + expired.quantity
  FROM (
    SELECT listing_id, sum(quantity)::INTEGER AS quantity
    FROM public.listing_stock_reservations
    WHERE status = 'reserved' AND expires_at < now()
    GROUP BY listing_id
  ) AS expired
  WHERE expired.listing_id = l.id
    AND l.stock IS NOT NULL;

  UPDATE public.listing_stock_reservations
  SET status = 'released', released_at = now()
  WHERE status = 'reserved' AND expires_at < now();

  UPDATE public.listings
  SET stock = CASE WHEN stock IS NULL THEN NULL ELSE stock - p_quantity END,
      updated_at = now()
  WHERE id = p_listing_id
    AND (stock IS NULL OR stock >= p_quantity)
  RETURNING TRUE INTO reserved;

  IF NOT COALESCE(reserved, FALSE) THEN
    RETURN FALSE;
  END IF;

  INSERT INTO public.listing_stock_reservations (order_id, listing_id, quantity)
  VALUES (p_order_id, p_listing_id, p_quantity);
  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.release_listing_stock(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
DECLARE
  reservation public.listing_stock_reservations%ROWTYPE;
BEGIN
  SELECT * INTO reservation
  FROM public.listing_stock_reservations
  WHERE order_id = p_order_id AND status = 'reserved'
  FOR UPDATE;
  IF reservation.id IS NULL THEN
    RETURN FALSE;
  END IF;
  UPDATE public.listings
  SET stock = CASE WHEN stock IS NULL THEN NULL ELSE stock + reservation.quantity END,
      updated_at = now()
  WHERE id = reservation.listing_id;
  UPDATE public.listing_stock_reservations
  SET status = 'released', released_at = now()
  WHERE id = reservation.id;
  RETURN TRUE;
END;
$$;

CREATE OR REPLACE FUNCTION public.consume_listing_stock(p_order_id UUID)
RETURNS BOOLEAN
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, pg_temp
AS $$
BEGIN
  UPDATE public.listing_stock_reservations
  SET status = 'consumed'
  WHERE order_id = p_order_id AND status = 'reserved';
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.reserve_listing_stock(UUID, UUID, INTEGER) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.release_listing_stock(UUID) FROM PUBLIC;
REVOKE ALL ON FUNCTION public.consume_listing_stock(UUID) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.reserve_listing_stock(UUID, UUID, INTEGER) TO service_role;
GRANT EXECUTE ON FUNCTION public.release_listing_stock(UUID) TO service_role;
GRANT EXECUTE ON FUNCTION public.consume_listing_stock(UUID) TO service_role;
