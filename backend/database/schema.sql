-- Jewellery POS Management System — consolidated schema
-- MySQL/MariaDB (XAMPP). All weights in grams, DECIMAL(15,3).
-- All money DECIMAL(15,2). Rates-per-gram DECIMAL(12,4).
--
-- ARCHITECTURAL NOTES (read before touching billing/exchange/manufacturing code):
--
-- 1. Product master (`items`) vs physical stock (`item_pieces`): `items` is a
--    style/design catalog row (name, category, default purity/making-charge
--    config, no weight-on-hand). Every physical object the shop can sell is a
--    row in `item_pieces` with its OWN barcode, HUID, purity, gross/stone/net
--    weight and purchase cost — these can differ piece-to-piece even for the
--    same `items` style. A piece's lifecycle (in_stock -> sold / in_repair /
--    goldsmith_wip / scrapped) is the single source of truth for "is this
--    specific object available to sell", enforced by `PieceMovementService`
--    (one UPDATE path, row-locked) — this structurally prevents double-selling
--    the same physical piece (no separate negative-stock check needed for
--    serialized goods).
--
-- 2. Billing wastage (a charge the customer pays, computed from
--    making_charge/wastage_pct config) is NEVER the same number as physical
--    stock deduction. Selling a ready-made `item_pieces` row deducts exactly
--    that piece's net_weight/gross_weight (what's physically in the glass
--    case) — see `invoice_items.piece_id` + `piece_movements`. Manufacturing
--    wastage (actual metal lost while a goldsmith works raw metal) is tracked
--    separately in `manufacturing_receipts.wastage_weight`, booked out of
--    `goldsmith_metal_ledger`/`raw_metal_movements`. Never net these two
--    "wastage" concepts against each other.
--
-- 3. Old gold exchange purity: `old_gold_exchanges` always prices against the
--    PURE GOLD (999/24K) rate — `rate_basis` is fixed to 'pure_24k'. A piece's
--    `touch_percent` (tested fineness) converts net_weight to a fine-gold
--    equivalent exactly once (`fine_weight = net_weight * touch_percent/100 *
--    (1 - melting_deduction_percent/100)`), which is then priced at the pure
--    rate. NEVER multiply by a karat-specific rate (e.g. the 22K rate) on top
--    of a touch_percent conversion — that double-applies purity.
--
-- 4. Nothing here is ever UPDATEd once an invoice/purchase/exchange/manufacturing
--    receipt is completed — corrections are new reversal/adjustment rows.

SET FOREIGN_KEY_CHECKS = 0;

-- =========================================================================
-- 1. Company, branches, auth, roles, permissions, audit
-- =========================================================================

CREATE TABLE IF NOT EXISTS company (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  logo_path VARCHAR(255) NULL,
  address VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  state_name VARCHAR(100) NULL,
  state_code VARCHAR(2) NULL COMMENT 'GST state code, e.g. 33 for Tamil Nadu',
  pincode VARCHAR(10) NULL,
  phone VARCHAR(20) NULL,
  email VARCHAR(150) NULL,
  gstin VARCHAR(20) NULL,
  gst_registered TINYINT(1) NOT NULL DEFAULT 1,
  currency_symbol VARCHAR(5) NOT NULL DEFAULT '₹',
  timezone VARCHAR(50) NOT NULL DEFAULT 'Asia/Kolkata',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS branches (
  id INT PRIMARY KEY AUTO_INCREMENT,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  address VARCHAR(255) NULL,
  state_code VARCHAR(2) NULL,
  phone VARCHAR(20) NULL,
  invoice_prefix VARCHAR(10) NOT NULL DEFAULT 'INV',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS roles (
  id INT PRIMARY KEY AUTO_INCREMENT,
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  is_system TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS permissions (
  id INT PRIMARY KEY AUTO_INCREMENT,
  code VARCHAR(100) NOT NULL UNIQUE COMMENT 'e.g. billing.apply_discount, rates.manual_override',
  module VARCHAR(50) NOT NULL,
  description VARCHAR(255) NULL
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS role_permissions (
  role_id INT NOT NULL,
  permission_id INT NOT NULL,
  PRIMARY KEY (role_id, permission_id),
  FOREIGN KEY (role_id) REFERENCES roles(id) ON DELETE CASCADE,
  FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS users (
  id INT PRIMARY KEY AUTO_INCREMENT,
  branch_id INT NULL,
  role_id INT NOT NULL,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(150) NOT NULL UNIQUE,
  phone VARCHAR(20) NULL,
  password_hash VARCHAR(255) NOT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  preferred_language VARCHAR(5) NOT NULL DEFAULT 'en',
  preferred_theme VARCHAR(10) NOT NULL DEFAULT 'light',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (branch_id) REFERENCES branches(id) ON DELETE SET NULL,
  FOREIGN KEY (role_id) REFERENCES roles(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS user_permissions (
  id INT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NOT NULL,
  permission_id INT NOT NULL,
  effect ENUM('allow','deny') NOT NULL DEFAULT 'allow' COMMENT 'per-user override of the role default',
  UNIQUE KEY uq_user_perm (user_id, permission_id),
  FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE,
  FOREIGN KEY (permission_id) REFERENCES permissions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS login_log (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NULL,
  email VARCHAR(150) NULL,
  success TINYINT(1) NOT NULL,
  ip_address VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS audit_logs (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id INT NULL,
  branch_id INT NULL,
  action VARCHAR(100) NOT NULL COMMENT 'e.g. invoice.cancel, rate.manual_override, stock_adjustment.approve',
  entity_table VARCHAR(100) NULL,
  entity_id INT NULL,
  details JSON NULL,
  ip_address VARCHAR(45) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  INDEX idx_audit_entity (entity_table, entity_id),
  INDEX idx_audit_user (user_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS settings (
  setting_key VARCHAR(100) PRIMARY KEY,
  setting_value VARCHAR(500) NULL,
  updated_by INT NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- =========================================================================
-- 2. Masters: metals, purities, categories, tax codes, parties, goldsmiths
-- =========================================================================

CREATE TABLE IF NOT EXISTS metal_types (
  id INT PRIMARY KEY AUTO_INCREMENT,
  code VARCHAR(20) NOT NULL UNIQUE COMMENT 'gold, silver, platinum, diamond',
  name VARCHAR(50) NOT NULL,
  is_preciousmetal_by_weight TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purities (
  id INT PRIMARY KEY AUTO_INCREMENT,
  metal_type_id INT NOT NULL,
  karat_label VARCHAR(20) NOT NULL COMMENT 'e.g. 24K, 22K, 18K, 925 Silver',
  fineness_permille SMALLINT NOT NULL COMMENT 'e.g. 999, 916, 750, 925',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  sort_order SMALLINT NOT NULL DEFAULT 0,
  FOREIGN KEY (metal_type_id) REFERENCES metal_types(id),
  UNIQUE KEY uq_metal_karat (metal_type_id, karat_label)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS categories (
  id INT PRIMARY KEY AUTO_INCREMENT,
  parent_id INT NULL COMMENT 'NULL = top-level category, set = subcategory',
  name VARCHAR(100) NOT NULL,
  metal_type_id INT NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (parent_id) REFERENCES categories(id) ON DELETE CASCADE,
  FOREIGN KEY (metal_type_id) REFERENCES metal_types(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS tax_codes (
  id INT PRIMARY KEY AUTO_INCREMENT,
  code VARCHAR(20) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  hsn_code VARCHAR(20) NULL,
  cgst_rate DECIMAL(5,2) NOT NULL DEFAULT 1.50,
  sgst_rate DECIMAL(5,2) NOT NULL DEFAULT 1.50,
  igst_rate DECIMAL(5,2) NOT NULL DEFAULT 3.00,
  is_default TINYINT(1) NOT NULL DEFAULT 0,
  is_active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customers (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  mobile VARCHAR(20) NOT NULL,
  alt_mobile VARCHAR(20) NULL,
  address VARCHAR(255) NULL,
  city VARCHAR(100) NULL,
  state_code VARCHAR(2) NULL,
  gstin VARCHAR(20) NULL,
  dob DATE NULL,
  anniversary_date DATE NULL,
  notes VARCHAR(500) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_customer_mobile (mobile)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS suppliers (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  contact_number VARCHAR(20) NULL,
  address VARCHAR(255) NULL,
  gstin VARCHAR(20) NULL,
  opening_balance DECIMAL(15,2) NOT NULL DEFAULT 0,
  payment_terms VARCHAR(100) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS goldsmiths (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(150) NOT NULL,
  contact_number VARCHAR(20) NULL,
  address VARCHAR(255) NULL,
  specialization VARCHAR(150) NULL,
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB;

-- =========================================================================
-- 3. Product master vs serialized physical stock
-- =========================================================================

CREATE TABLE IF NOT EXISTS items (
  id INT PRIMARY KEY AUTO_INCREMENT,
  item_code VARCHAR(30) NOT NULL UNIQUE,
  name VARCHAR(150) NOT NULL,
  category_id INT NOT NULL,
  metal_type_id INT NOT NULL,
  default_purity_id INT NULL,
  making_charge_method ENUM('per_gram','percent_of_value','fixed_per_item','fixed_per_bill') NOT NULL DEFAULT 'per_gram',
  making_charge_value DECIMAL(15,2) NOT NULL DEFAULT 0,
  wastage_percent DECIMAL(6,3) NOT NULL DEFAULT 0,
  nominal_gross_weight DECIMAL(15,3) NULL COMMENT 'informational estimate only, NOT stock — real weight lives on item_pieces',
  tax_code_id INT NULL,
  supplier_id INT NULL,
  image_path VARCHAR(255) NULL,
  is_manufactured TINYINT(1) NOT NULL DEFAULT 0 COMMENT '1 = normally produced via manufacturing_orders, 0 = normally purchased ready-made',
  is_active TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (category_id) REFERENCES categories(id),
  FOREIGN KEY (metal_type_id) REFERENCES metal_types(id),
  FOREIGN KEY (default_purity_id) REFERENCES purities(id),
  FOREIGN KEY (tax_code_id) REFERENCES tax_codes(id),
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS item_pieces (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  item_id INT NOT NULL,
  branch_id INT NOT NULL,
  barcode VARCHAR(40) NOT NULL UNIQUE,
  huid VARCHAR(20) NULL UNIQUE,
  purity_id INT NOT NULL COMMENT 'actual tested purity of THIS piece, may differ from items.default_purity_id',
  gross_weight DECIMAL(15,3) NOT NULL,
  stone_weight DECIMAL(15,3) NOT NULL DEFAULT 0,
  other_weight DECIMAL(15,3) NOT NULL DEFAULT 0,
  net_weight DECIMAL(15,3) NOT NULL COMMENT 'gross_weight - stone_weight - other_weight, computed at insert time',
  stone_charges DECIMAL(15,2) NOT NULL DEFAULT 0,
  purchase_cost DECIMAL(15,2) NOT NULL DEFAULT 0 COMMENT 'historical cost basis, never recomputed',
  source_type ENUM('purchased','manufactured','old_gold_converted') NOT NULL,
  source_ref_table VARCHAR(50) NULL COMMENT 'purchase_items / manufacturing_receipts',
  source_ref_id BIGINT NULL,
  supplier_id INT NULL,
  bucket ENUM('finished_goods','damaged','goldsmith_wip') NOT NULL DEFAULT 'finished_goods',
  status ENUM('in_stock','reserved','sold','in_repair','returned','scrapped') NOT NULL DEFAULT 'in_stock',
  sold_invoice_item_id BIGINT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (item_id) REFERENCES items(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (purity_id) REFERENCES purities(id),
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
  INDEX idx_piece_item_status (item_id, status),
  INDEX idx_piece_branch_status (branch_id, status, bucket)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS piece_movements (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  piece_id BIGINT NOT NULL,
  movement_type ENUM('purchased_in','manufactured_in','old_gold_converted_in','sold_out','sales_return_in','purchase_return_out','sent_to_repair','received_from_repair','goldsmith_issue_out','goldsmith_receive_in','damaged_out','scrapped_out','verification_adjust') NOT NULL,
  from_status VARCHAR(20) NULL,
  to_status VARCHAR(20) NOT NULL,
  from_bucket VARCHAR(20) NULL,
  to_bucket VARCHAR(20) NOT NULL,
  reference_table VARCHAR(50) NULL,
  reference_id BIGINT NULL,
  remarks VARCHAR(255) NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (piece_id) REFERENCES item_pieces(id),
  INDEX idx_piece_mvmt_piece (piece_id, created_at)
) ENGINE=InnoDB;

-- =========================================================================
-- 4. Raw/bulk metal buckets (not serialized): raw gold, old gold unverified
-- =========================================================================

CREATE TABLE IF NOT EXISTS raw_metal_stock (
  id INT PRIMARY KEY AUTO_INCREMENT,
  branch_id INT NOT NULL,
  metal_type_id INT NOT NULL,
  purity_id INT NULL COMMENT 'NULL allowed for old_gold_unverified before testing',
  bucket ENUM('raw_gold','old_gold_unverified') NOT NULL,
  weight_on_hand DECIMAL(15,3) NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_raw_metal_balance (branch_id, metal_type_id, purity_id, bucket),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (metal_type_id) REFERENCES metal_types(id),
  FOREIGN KEY (purity_id) REFERENCES purities(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS raw_metal_movements (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  branch_id INT NOT NULL,
  metal_type_id INT NOT NULL,
  purity_id INT NULL,
  bucket ENUM('raw_gold','old_gold_unverified') NOT NULL,
  movement_type ENUM('old_gold_received','issued_to_goldsmith','refined_conversion_in','refined_conversion_out','purchased','converted_to_finished','adjusted','verification_adjust') NOT NULL,
  weight_change DECIMAL(15,3) NOT NULL COMMENT 'signed: + increases bucket, - decreases it',
  weight_after DECIMAL(15,3) NOT NULL,
  reference_table VARCHAR(50) NULL,
  reference_id BIGINT NULL,
  remarks VARCHAR(255) NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  INDEX idx_raw_mvmt_lookup (branch_id, metal_type_id, bucket, created_at)
) ENGINE=InnoDB;

-- =========================================================================
-- 5. Manufacturing / goldsmith job workflow (internal production)
-- =========================================================================

CREATE TABLE IF NOT EXISTS goldsmith_metal_ledger (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  goldsmith_id INT NOT NULL,
  metal_type_id INT NOT NULL,
  purity_id INT NULL,
  movement_type ENUM('issued','returned_finished','wastage_consumed','adjustment') NOT NULL,
  weight_change DECIMAL(15,3) NOT NULL COMMENT 'signed: + = goldsmith owes shop more metal, - = cleared',
  balance_after DECIMAL(15,3) NOT NULL,
  reference_table VARCHAR(50) NULL,
  reference_id BIGINT NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (goldsmith_id) REFERENCES goldsmiths(id),
  INDEX idx_goldsmith_ledger (goldsmith_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS manufacturing_orders (
  id INT PRIMARY KEY AUTO_INCREMENT,
  order_no VARCHAR(30) NOT NULL UNIQUE,
  branch_id INT NOT NULL,
  goldsmith_id INT NOT NULL,
  item_id INT NULL COMMENT 'style being made; NULL for a bespoke one-off',
  metal_type_id INT NOT NULL,
  purity_id INT NOT NULL,
  weight_issued DECIMAL(15,3) NOT NULL,
  issue_date DATE NOT NULL,
  expected_completion_date DATE NULL,
  status ENUM('issued','in_progress','partially_received','completed','cancelled') NOT NULL DEFAULT 'issued',
  notes VARCHAR(255) NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (goldsmith_id) REFERENCES goldsmiths(id),
  FOREIGN KEY (item_id) REFERENCES items(id),
  FOREIGN KEY (metal_type_id) REFERENCES metal_types(id),
  FOREIGN KEY (purity_id) REFERENCES purities(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS manufacturing_receipts (
  id INT PRIMARY KEY AUTO_INCREMENT,
  manufacturing_order_id INT NOT NULL,
  received_date DATE NOT NULL,
  weight_received DECIMAL(15,3) NOT NULL COMMENT 'finished gross weight handed back',
  stone_weight_added DECIMAL(15,3) NOT NULL DEFAULT 0,
  wastage_weight DECIMAL(15,3) NOT NULL COMMENT 'weight_issued_portion - weight_received - stone_weight_added, floored at 0',
  labour_charges DECIMAL(15,2) NOT NULL DEFAULT 0,
  other_charges DECIMAL(15,2) NOT NULL DEFAULT 0,
  pieces_created INT NOT NULL DEFAULT 0,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (manufacturing_order_id) REFERENCES manufacturing_orders(id)
) ENGINE=InnoDB;

-- =========================================================================
-- 6. Live/manual metal rates
-- =========================================================================

CREATE TABLE IF NOT EXISTS metal_rates (
  id INT PRIMARY KEY AUTO_INCREMENT,
  metal_type_id INT NOT NULL,
  purity_id INT NOT NULL,
  mode ENUM('api','manual') NOT NULL DEFAULT 'api',
  current_rate_per_gram DECIMAL(12,4) NOT NULL DEFAULT 0 COMMENT 'the rate billing actually uses right now',
  last_api_rate_per_gram DECIMAL(12,4) NULL,
  last_api_fetched_at DATETIME NULL,
  manual_rate_per_gram DECIMAL(12,4) NULL,
  manual_set_by INT NULL,
  manual_set_at DATETIME NULL,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_metal_rate (metal_type_id, purity_id),
  FOREIGN KEY (metal_type_id) REFERENCES metal_types(id),
  FOREIGN KEY (purity_id) REFERENCES purities(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS metal_rate_history (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  metal_type_id INT NOT NULL,
  purity_id INT NOT NULL,
  rate_per_gram DECIMAL(12,4) NOT NULL,
  source ENUM('api','manual','derived') NOT NULL COMMENT 'derived = karat not directly returned by the bullion API, computed from a same-metal purity the API did give, via fineness ratio (documented in MetalRateService)',
  session VARCHAR(5) NULL COMMENT 'AM/PM, from the bullion API',
  rate_date DATE NOT NULL,
  fetched_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (metal_type_id) REFERENCES metal_types(id),
  FOREIGN KEY (purity_id) REFERENCES purities(id),
  INDEX idx_rate_history_lookup (metal_type_id, purity_id, rate_date)
) ENGINE=InnoDB;

-- =========================================================================
-- 7. Billing / invoices (GST-aware, immutable line snapshots)
-- =========================================================================

CREATE TABLE IF NOT EXISTS invoice_sequences (
  branch_id INT NOT NULL,
  series VARCHAR(20) NOT NULL DEFAULT 'default',
  prefix VARCHAR(10) NOT NULL DEFAULT 'INV',
  current_number INT NOT NULL DEFAULT 0,
  PRIMARY KEY (branch_id, series),
  FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invoices (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  invoice_number VARCHAR(30) NULL UNIQUE,
  branch_id INT NOT NULL,
  customer_id INT NULL,
  cashier_id INT NOT NULL,
  invoice_date DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  tax_mode ENUM('exclusive','inclusive') NOT NULL DEFAULT 'exclusive',
  is_interstate TINYINT(1) NOT NULL DEFAULT 0,
  subtotal_metal_value DECIMAL(15,2) NOT NULL DEFAULT 0,
  subtotal_wastage_value DECIMAL(15,2) NOT NULL DEFAULT 0,
  subtotal_making_charges DECIMAL(15,2) NOT NULL DEFAULT 0,
  subtotal_stone_charges DECIMAL(15,2) NOT NULL DEFAULT 0,
  subtotal_other_charges DECIMAL(15,2) NOT NULL DEFAULT 0,
  item_discount_total DECIMAL(15,2) NOT NULL DEFAULT 0,
  bill_discount_type ENUM('none','percent','fixed') NOT NULL DEFAULT 'none',
  bill_discount_value DECIMAL(15,2) NOT NULL DEFAULT 0,
  bill_discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  taxable_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  cgst_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  sgst_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  igst_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  round_off DECIMAL(6,2) NOT NULL DEFAULT 0,
  grand_total DECIMAL(15,2) NOT NULL DEFAULT 0,
  old_gold_exchange_id INT NULL,
  old_gold_adjustment_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  advance_adjusted_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  due_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  status ENUM('held','completed','cancelled') NOT NULL DEFAULT 'held',
  cancelled_reason VARCHAR(255) NULL,
  cancelled_by INT NULL,
  cancelled_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (cashier_id) REFERENCES users(id),
  INDEX idx_invoice_branch_date (branch_id, invoice_date),
  INDEX idx_invoice_customer (customer_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invoice_items (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  invoice_id BIGINT NOT NULL,
  piece_id BIGINT NULL COMMENT 'the exact physical piece sold (serialized goods)',
  item_id INT NULL COMMENT 'style reference, kept even if piece_id is NULL (custom-weight counter sale)',
  description VARCHAR(255) NOT NULL,
  metal_type_id INT NOT NULL,
  purity_id INT NOT NULL,
  gross_weight DECIMAL(15,3) NOT NULL,
  stone_weight DECIMAL(15,3) NOT NULL DEFAULT 0,
  net_weight DECIMAL(15,3) NOT NULL,
  rate_per_gram_used DECIMAL(12,4) NOT NULL COMMENT 'snapshot — never recomputed from current metal_rates later',
  metal_value DECIMAL(15,2) NOT NULL,
  wastage_percent_used DECIMAL(6,3) NOT NULL DEFAULT 0,
  wastage_weight DECIMAL(15,3) NOT NULL DEFAULT 0,
  wastage_value DECIMAL(15,2) NOT NULL DEFAULT 0,
  making_charge_method_used VARCHAR(20) NOT NULL,
  making_charge_value_used DECIMAL(15,2) NOT NULL DEFAULT 0,
  making_charge_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  stone_charges DECIMAL(15,2) NOT NULL DEFAULT 0,
  other_charges DECIMAL(15,2) NOT NULL DEFAULT 0,
  line_subtotal DECIMAL(15,2) NOT NULL,
  discount_type ENUM('none','percent','fixed') NOT NULL DEFAULT 'none',
  discount_value DECIMAL(15,2) NOT NULL DEFAULT 0,
  discount_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  tax_code_id INT NULL,
  cgst_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  sgst_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  igst_rate DECIMAL(5,2) NOT NULL DEFAULT 0,
  taxable_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  cgst_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  sgst_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  igst_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  line_total DECIMAL(15,2) NOT NULL,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE,
  FOREIGN KEY (piece_id) REFERENCES item_pieces(id),
  FOREIGN KEY (item_id) REFERENCES items(id),
  INDEX idx_invitem_invoice (invoice_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS invoice_payments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  invoice_id BIGINT NOT NULL,
  payment_method ENUM('cash','upi','card','bank_transfer','credit','advance_adjustment','old_gold_adjustment') NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  reference_no VARCHAR(100) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (invoice_id) REFERENCES invoices(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================================
-- 8. Customer ledger (credit/outstanding) & supplier ledger — append-only
-- =========================================================================

CREATE TABLE IF NOT EXISTS customer_ledger (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  customer_id INT NOT NULL,
  transaction_type ENUM('invoice_due','payment_received','credit_reversal','opening_balance') NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  balance_after DECIMAL(15,2) NOT NULL,
  invoice_id BIGINT NULL,
  notes VARCHAR(255) NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  INDEX idx_cust_ledger (customer_id, created_at)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS supplier_ledger (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  supplier_id INT NOT NULL,
  transaction_type ENUM('purchase_due','payment_made','purchase_return','opening_balance') NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  balance_after DECIMAL(15,2) NOT NULL,
  purchase_id INT NULL,
  notes VARCHAR(255) NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
  INDEX idx_supp_ledger (supplier_id, created_at)
) ENGINE=InnoDB;

-- =========================================================================
-- 9. Old gold exchange, customer advances, savings scheme
-- =========================================================================

CREATE TABLE IF NOT EXISTS old_gold_exchanges (
  id INT PRIMARY KEY AUTO_INCREMENT,
  exchange_no VARCHAR(30) NOT NULL UNIQUE,
  branch_id INT NOT NULL,
  customer_id INT NOT NULL,
  metal_type_id INT NOT NULL,
  gross_weight DECIMAL(15,3) NOT NULL,
  stone_weight DECIMAL(15,3) NOT NULL DEFAULT 0,
  net_weight DECIMAL(15,3) NOT NULL,
  touch_percent DECIMAL(6,3) NOT NULL COMMENT 'tested fineness percent of the old gold',
  melting_deduction_percent DECIMAL(6,3) NOT NULL DEFAULT 0,
  fine_weight DECIMAL(15,3) NOT NULL COMMENT 'net_weight * touch% * (1-melting_deduction%) — applied exactly once',
  rate_basis VARCHAR(20) NOT NULL DEFAULT 'pure_24k',
  rate_per_gram_used DECIMAL(12,4) NOT NULL COMMENT 'snapshot of the pure-gold (999/24K) rate at exchange time',
  valuation_amount DECIMAL(15,2) NOT NULL,
  status ENUM('pending','adjusted_to_invoice','refunded','settled') NOT NULL DEFAULT 'pending',
  settled_invoice_id BIGINT NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (metal_type_id) REFERENCES metal_types(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customer_advances (
  id INT PRIMARY KEY AUTO_INCREMENT,
  customer_id INT NOT NULL,
  branch_id INT NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  balance_remaining DECIMAL(15,2) NOT NULL,
  payment_mode VARCHAR(20) NOT NULL,
  purpose VARCHAR(150) NULL,
  received_date DATE NOT NULL,
  status ENUM('active','fully_adjusted','refunded') NOT NULL DEFAULT 'active',
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS customer_advance_adjustments (
  id INT PRIMARY KEY AUTO_INCREMENT,
  advance_id INT NOT NULL,
  invoice_id BIGINT NULL,
  amount DECIMAL(15,2) NOT NULL,
  adjustment_type ENUM('invoice_adjustment','refund') NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (advance_id) REFERENCES customer_advances(id),
  FOREIGN KEY (invoice_id) REFERENCES invoices(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS gold_savings_schemes (
  id INT PRIMARY KEY AUTO_INCREMENT,
  scheme_code VARCHAR(30) NOT NULL UNIQUE,
  customer_id INT NOT NULL,
  branch_id INT NOT NULL,
  monthly_installment DECIMAL(15,2) NOT NULL,
  duration_months SMALLINT NOT NULL,
  bonus_benefit_description VARCHAR(255) NULL,
  start_date DATE NOT NULL,
  maturity_date DATE NULL,
  status ENUM('active','matured','redeemed','closed') NOT NULL DEFAULT 'active',
  total_paid DECIMAL(15,2) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS scheme_installments (
  id INT PRIMARY KEY AUTO_INCREMENT,
  scheme_id INT NOT NULL,
  installment_number SMALLINT NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  payment_mode VARCHAR(20) NOT NULL,
  paid_date DATE NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (scheme_id) REFERENCES gold_savings_schemes(id),
  UNIQUE KEY uq_scheme_installment (scheme_id, installment_number)
) ENGINE=InnoDB;

-- =========================================================================
-- 10. Purchases, returns
-- =========================================================================

CREATE TABLE IF NOT EXISTS purchases (
  id INT PRIMARY KEY AUTO_INCREMENT,
  purchase_invoice_no VARCHAR(30) NOT NULL,
  branch_id INT NOT NULL,
  supplier_id INT NOT NULL,
  purchase_date DATE NOT NULL,
  total_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  paid_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  due_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  status ENUM('completed','cancelled') NOT NULL DEFAULT 'completed',
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id),
  INDEX idx_purchase_supplier (supplier_id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_items (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  purchase_id INT NOT NULL,
  item_id INT NOT NULL,
  metal_type_id INT NOT NULL,
  purity_id INT NOT NULL,
  gross_weight DECIMAL(15,3) NOT NULL,
  stone_weight DECIMAL(15,3) NOT NULL DEFAULT 0,
  net_weight DECIMAL(15,3) NOT NULL,
  quantity INT NOT NULL DEFAULT 1,
  rate_per_gram DECIMAL(12,4) NOT NULL DEFAULT 0,
  making_charges DECIMAL(15,2) NOT NULL DEFAULT 0,
  tax_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  other_charges DECIMAL(15,2) NOT NULL DEFAULT 0,
  line_total DECIMAL(15,2) NOT NULL,
  FOREIGN KEY (purchase_id) REFERENCES purchases(id) ON DELETE CASCADE,
  FOREIGN KEY (item_id) REFERENCES items(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sales_returns (
  id INT PRIMARY KEY AUTO_INCREMENT,
  return_no VARCHAR(30) NOT NULL UNIQUE,
  original_invoice_id BIGINT NULL COMMENT 'NULL = untraceable, needs approval',
  branch_id INT NOT NULL,
  customer_id INT NULL,
  return_date DATE NOT NULL,
  reason VARCHAR(255) NULL,
  refund_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  store_credit_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  approval_status ENUM('auto_approved','pending_approval','approved','rejected') NOT NULL DEFAULT 'auto_approved',
  approved_by INT NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (original_invoice_id) REFERENCES invoices(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (customer_id) REFERENCES customers(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS sales_return_items (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  sales_return_id INT NOT NULL,
  piece_id BIGINT NULL,
  invoice_item_id BIGINT NULL,
  net_weight DECIMAL(15,3) NOT NULL DEFAULT 0,
  amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  FOREIGN KEY (sales_return_id) REFERENCES sales_returns(id) ON DELETE CASCADE,
  FOREIGN KEY (piece_id) REFERENCES item_pieces(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_returns (
  id INT PRIMARY KEY AUTO_INCREMENT,
  return_no VARCHAR(30) NOT NULL UNIQUE,
  original_purchase_id INT NULL,
  branch_id INT NOT NULL,
  supplier_id INT NOT NULL,
  return_date DATE NOT NULL,
  reason VARCHAR(255) NULL,
  refund_amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (original_purchase_id) REFERENCES purchases(id),
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (supplier_id) REFERENCES suppliers(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS purchase_return_items (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  purchase_return_id INT NOT NULL,
  piece_id BIGINT NULL,
  net_weight DECIMAL(15,3) NOT NULL DEFAULT 0,
  amount DECIMAL(15,2) NOT NULL DEFAULT 0,
  FOREIGN KEY (purchase_return_id) REFERENCES purchase_returns(id) ON DELETE CASCADE,
  FOREIGN KEY (piece_id) REFERENCES item_pieces(id)
) ENGINE=InnoDB;

-- =========================================================================
-- 11. Physical stock verification & approval-gated adjustments
-- =========================================================================

CREATE TABLE IF NOT EXISTS stock_verification_sessions (
  id INT PRIMARY KEY AUTO_INCREMENT,
  branch_id INT NOT NULL,
  session_date DATE NOT NULL,
  status ENUM('draft','submitted','approved','rejected') NOT NULL DEFAULT 'draft',
  created_by INT NULL,
  approved_by INT NULL,
  approved_at DATETIME NULL,
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_verification_lines (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  session_id INT NOT NULL,
  piece_id BIGINT NULL,
  raw_metal_stock_id INT NULL,
  expected_status VARCHAR(20) NULL,
  expected_weight DECIMAL(15,3) NULL,
  counted_result ENUM('found','missing','extra') NOT NULL,
  counted_weight DECIMAL(15,3) NULL,
  variance_weight DECIMAL(15,3) NOT NULL DEFAULT 0,
  remarks VARCHAR(255) NULL,
  FOREIGN KEY (session_id) REFERENCES stock_verification_sessions(id) ON DELETE CASCADE,
  FOREIGN KEY (piece_id) REFERENCES item_pieces(id),
  FOREIGN KEY (raw_metal_stock_id) REFERENCES raw_metal_stock(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS stock_adjustments (
  id INT PRIMARY KEY AUTO_INCREMENT,
  branch_id INT NOT NULL,
  verification_session_id INT NULL COMMENT 'NULL = ad-hoc adjustment, not from a verification session',
  piece_id BIGINT NULL,
  raw_metal_stock_id INT NULL,
  adjustment_type ENUM('found_extra','missing_lost','damaged','manual_correction') NOT NULL,
  weight_change DECIMAL(15,3) NOT NULL DEFAULT 0,
  reason VARCHAR(255) NOT NULL,
  requested_by INT NULL,
  approved_by INT NULL,
  status ENUM('pending_approval','approved','rejected') NOT NULL DEFAULT 'pending_approval',
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  approved_at DATETIME NULL,
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (verification_session_id) REFERENCES stock_verification_sessions(id),
  FOREIGN KEY (piece_id) REFERENCES item_pieces(id),
  FOREIGN KEY (raw_metal_stock_id) REFERENCES raw_metal_stock(id)
) ENGINE=InnoDB;

-- =========================================================================
-- 12. Customer repair / job-work (distinct from internal manufacturing)
-- =========================================================================

CREATE TABLE IF NOT EXISTS repair_jobs (
  id INT PRIMARY KEY AUTO_INCREMENT,
  job_no VARCHAR(30) NOT NULL UNIQUE,
  branch_id INT NOT NULL,
  customer_id INT NOT NULL,
  item_description VARCHAR(255) NOT NULL,
  received_weight DECIMAL(15,3) NOT NULL,
  metal_type_id INT NOT NULL,
  purity_id INT NULL,
  repair_type VARCHAR(100) NOT NULL,
  goldsmith_id INT NULL,
  job_charges DECIMAL(15,2) NOT NULL DEFAULT 0,
  expected_delivery_date DATE NULL,
  status ENUM('received','with_goldsmith','ready','delivered','cancelled') NOT NULL DEFAULT 'received',
  delivered_weight DECIMAL(15,3) NULL,
  delivered_date DATE NULL,
  payment_status ENUM('pending','paid') NOT NULL DEFAULT 'pending',
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (customer_id) REFERENCES customers(id),
  FOREIGN KEY (goldsmith_id) REFERENCES goldsmiths(id)
) ENGINE=InnoDB;

-- =========================================================================
-- 13. Cash management & day closing
-- =========================================================================

CREATE TABLE IF NOT EXISTS cash_sessions (
  id INT PRIMARY KEY AUTO_INCREMENT,
  branch_id INT NOT NULL,
  session_date DATE NOT NULL,
  opening_balance DECIMAL(15,2) NOT NULL DEFAULT 0,
  opened_by INT NOT NULL,
  opened_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  status ENUM('open','closed') NOT NULL DEFAULT 'open',
  expected_balance DECIMAL(15,2) NULL COMMENT 'computed at close time from cash_session_movements',
  actual_balance DECIMAL(15,2) NULL,
  variance DECIMAL(15,2) NULL COMMENT 'actual_balance - expected_balance; +excess / -shortage',
  variance_reason VARCHAR(255) NULL,
  closed_by INT NULL,
  closed_at DATETIME NULL,
  UNIQUE KEY uq_branch_session_date (branch_id, session_date),
  FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS cash_session_movements (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  cash_session_id INT NOT NULL,
  movement_type ENUM('opening','cash_sale','cash_collection','cash_expense','cash_refund','handover_out','adjustment') NOT NULL,
  amount DECIMAL(15,2) NOT NULL COMMENT 'signed: + adds to drawer, - removes',
  reference_table VARCHAR(50) NULL,
  reference_id BIGINT NULL,
  notes VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (cash_session_id) REFERENCES cash_sessions(id) ON DELETE CASCADE
) ENGINE=InnoDB;

-- =========================================================================
-- 14. Expenses & other income
-- =========================================================================

CREATE TABLE IF NOT EXISTS expense_categories (
  id INT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL UNIQUE,
  is_active TINYINT(1) NOT NULL DEFAULT 1
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS expenses (
  id INT PRIMARY KEY AUTO_INCREMENT,
  branch_id INT NOT NULL,
  category_id INT NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  payment_mode VARCHAR(20) NOT NULL,
  expense_date DATE NOT NULL,
  notes VARCHAR(255) NULL,
  attachment_path VARCHAR(255) NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (branch_id) REFERENCES branches(id),
  FOREIGN KEY (category_id) REFERENCES expense_categories(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS other_income (
  id INT PRIMARY KEY AUTO_INCREMENT,
  branch_id INT NOT NULL,
  category VARCHAR(100) NOT NULL,
  amount DECIMAL(15,2) NOT NULL,
  payment_mode VARCHAR(20) NOT NULL,
  income_date DATE NOT NULL,
  notes VARCHAR(255) NULL,
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (branch_id) REFERENCES branches(id)
) ENGINE=InnoDB;

SET FOREIGN_KEY_CHECKS = 1;
