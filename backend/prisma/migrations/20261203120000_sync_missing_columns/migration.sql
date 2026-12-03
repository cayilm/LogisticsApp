-- Bring the migration history in line with schema.prisma.
-- 1) OrderItem.unitPrice (price snapshot at order time) existed in the schema
-- but no migration created the column, so a fresh database failed on order creation.
-- IF NOT EXISTS keeps this safe for databases where the column was added manually / via db push.
ALTER TABLE "order_items" ADD COLUMN IF NOT EXISTS "unit_price" DECIMAL(12,2) NOT NULL DEFAULT 0;

-- 2) Shipment.note existed in the schema but no migration created the column,
-- so a fresh database failed on shipment creation.
ALTER TABLE "shipments" ADD COLUMN IF NOT EXISTS "note" TEXT;

-- Schema default for Order.vatRate is 1, the initial migration created 20.
ALTER TABLE "orders" ALTER COLUMN "vat_rate" SET DEFAULT 1;
