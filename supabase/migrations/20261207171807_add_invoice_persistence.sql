CREATE TYPE public.invoice_status AS ENUM ('issued', 'paid', 'overdue', 'cancelled');

CREATE TABLE public.invoices (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  number TEXT NOT NULL UNIQUE,
  order_id UUID NOT NULL UNIQUE REFERENCES public.orders(id) ON DELETE RESTRICT,
  supplier_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  buyer_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
  amount_cents BIGINT NOT NULL CHECK (amount_cents >= 0),
  net_amount_cents BIGINT NOT NULL CHECK (net_amount_cents >= 0),
  vat_rate NUMERIC(5,2) NOT NULL DEFAULT 20 CHECK (vat_rate >= 0 AND vat_rate <= 100),
  vat_amount_cents BIGINT NOT NULL CHECK (vat_amount_cents >= 0),
  payment_terms TEXT NOT NULL DEFAULT 'Paiement sécurisé à la réception',
  status public.invoice_status NOT NULL DEFAULT 'issued',
  issued_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  due_at TIMESTAMPTZ,
  paid_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

ALTER TABLE public.invoices ENABLE ROW LEVEL SECURITY;

CREATE INDEX invoices_supplier_id_idx ON public.invoices (supplier_id);
CREATE INDEX invoices_buyer_id_idx ON public.invoices (buyer_id);

CREATE POLICY invoices_select_parties
  ON public.invoices FOR SELECT
  USING (auth.uid() IN (supplier_id, buyer_id));

CREATE POLICY invoices_insert_supplier
  ON public.invoices FOR INSERT
  WITH CHECK (auth.uid() = supplier_id);

CREATE POLICY invoices_update_supplier
  ON public.invoices FOR UPDATE
  USING (auth.uid() = supplier_id)
  WITH CHECK (auth.uid() = supplier_id);

CREATE OR REPLACE FUNCTION public.enforce_invoice_mutations()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
  actor UUID := auth.uid();
  order_row RECORD;
BEGIN
  SELECT buyer_id, supplier_id, gmv_cents, status
    INTO order_row
  FROM public.orders
  WHERE id = NEW.order_id;

  IF order_row.supplier_id IS NULL THEN
    RAISE EXCEPTION 'invoice order not found';
  END IF;

  IF TG_OP = 'INSERT' THEN
    IF actor IS NOT NULL AND actor <> order_row.supplier_id THEN
      RAISE EXCEPTION 'only the order supplier can issue an invoice';
    END IF;
    IF order_row.status NOT IN ('shipped', 'delivered', 'disputed') THEN
      RAISE EXCEPTION 'invoice requires an eligible order status';
    END IF;
    IF NEW.supplier_id IS DISTINCT FROM order_row.supplier_id
       OR NEW.buyer_id IS DISTINCT FROM order_row.buyer_id
       OR NEW.amount_cents IS DISTINCT FROM order_row.gmv_cents THEN
      RAISE EXCEPTION 'invoice does not match the order';
    END IF;
  ELSE
    IF NEW.order_id IS DISTINCT FROM OLD.order_id
       OR NEW.supplier_id IS DISTINCT FROM OLD.supplier_id
       OR NEW.buyer_id IS DISTINCT FROM OLD.buyer_id
       OR NEW.amount_cents IS DISTINCT FROM OLD.amount_cents
       OR NEW.net_amount_cents IS DISTINCT FROM OLD.net_amount_cents
       OR NEW.vat_rate IS DISTINCT FROM OLD.vat_rate
       OR NEW.vat_amount_cents IS DISTINCT FROM OLD.vat_amount_cents THEN
      RAISE EXCEPTION 'invoice commercial fields are immutable';
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_enforce_invoice_mutations ON public.invoices;
CREATE TRIGGER trg_enforce_invoice_mutations
  BEFORE INSERT OR UPDATE ON public.invoices
  FOR EACH ROW
  EXECUTE FUNCTION public.enforce_invoice_mutations();