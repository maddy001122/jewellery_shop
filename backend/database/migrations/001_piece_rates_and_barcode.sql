-- Add piece-level purchase/selling rate tracking and purchase barcode prefix
ALTER TABLE item_pieces
  ADD COLUMN IF NOT EXISTS purchase_rate DECIMAL(12,4) NOT NULL DEFAULT 0 AFTER purchase_cost,
  ADD COLUMN IF NOT EXISTS selling_rate DECIMAL(12,4) NULL AFTER purchase_rate,
  ADD COLUMN IF NOT EXISTS selling_price DECIMAL(15,2) NULL AFTER selling_rate;

ALTER TABLE purchase_items
  ADD COLUMN IF NOT EXISTS barcode_prefix VARCHAR(40) NULL AFTER quantity,
  ADD COLUMN IF NOT EXISTS selling_rate DECIMAL(12,4) NULL AFTER rate_per_gram,
  ADD COLUMN IF NOT EXISTS selling_price DECIMAL(15,2) NULL AFTER selling_rate;
