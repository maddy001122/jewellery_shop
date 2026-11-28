-- Allow walk-in old gold exchanges on POS invoices and store optional exchange item description
ALTER TABLE old_gold_exchanges
  MODIFY COLUMN customer_id INT NULL,
  ADD COLUMN IF NOT EXISTS item_description VARCHAR(200) NULL AFTER metal_type_id;
