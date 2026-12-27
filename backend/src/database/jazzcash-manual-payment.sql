-- New Auto Palace: temporary personal JazzCash manual-payment support
-- Run once against the new_auto_palace database only if DB_SYNC=false.
-- Take a database backup before applying schema changes.

ALTER TABLE sales
  ALTER COLUMN payment_method TYPE varchar(30);

CREATE TABLE IF NOT EXISTS sales_payments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  sale_id uuid NOT NULL REFERENCES sales(id) ON DELETE CASCADE,
  amount numeric(14,2) NOT NULL,
  method varchar(30) NOT NULL,
  transaction_reference varchar(100),
  verified_by_id uuid,
  verified_by_username varchar(60),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS "IDX_sales_payments_sale_id" ON sales_payments (sale_id);
