-- Track whether a piece's barcode label has actually been printed, and how many times
-- (a jewellery piece's barcode is unique to that one physical object — "printed" status
-- lets the Barcode Management screen show Generated/Printed indicators per spec).
-- Note: this server's MySQL build does not accept `ADD COLUMN IF NOT EXISTS` (syntax error),
-- unlike migrations 001/002 which assume it works — if re-running on a fresh DB, run schema.sql
-- first, then this plain ALTER (it's a no-op error, not idempotent, if the columns already exist).
ALTER TABLE item_pieces
  ADD COLUMN label_printed_at DATETIME NULL AFTER updated_at,
  ADD COLUMN label_print_count INT NOT NULL DEFAULT 0 AFTER label_printed_at;
