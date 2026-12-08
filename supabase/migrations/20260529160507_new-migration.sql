-- Migration: ajout currency et statut paid
-- Date: 2026-05-29

-- 1) Étendre l'enum payment_status pour supporter 'paid'
DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_type WHERE typname = 'payment_status') THEN
    IF NOT EXISTS (
      SELECT 1
      FROM pg_enum e
      JOIN pg_type t ON t.oid = e.enumtypid
      WHERE t.typname = 'payment_status' AND e.enumlabel = 'paid'
    ) THEN
      ALTER TYPE payment_status ADD VALUE 'paid';
    END IF;
  END IF;
END;
$$ LANGUAGE plpgsql;

-- 2) Stocker la devise (utile si multi-devise à terme)
ALTER TABLE orders
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'EUR';

ALTER TABLE missions
  ADD COLUMN IF NOT EXISTS currency TEXT NOT NULL DEFAULT 'EUR';

-- (Optionnel) Index si besoin de filtrer par devise
CREATE INDEX IF NOT EXISTS idx_orders_currency ON orders(currency);
CREATE INDEX IF NOT EXISTS idx_missions_currency ON missions(currency);
