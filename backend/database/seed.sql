-- Jewellery POS — seed data: masters, roles/permissions, default admin, default branch/company.
-- Default login: admin@jewellerypos.local / Admin@123  (change immediately in production)

INSERT INTO company (id, name, address, city, state_name, state_code, phone, gstin, gst_registered, currency_symbol, timezone)
VALUES (1, 'SRI SUBBULAKSHMI JEWELLERY', '14-7-46/க.எண்-10, அதிபன் காம்ப்ளக்ஸ், IOB பேங்க் எதிரில், சாந்தி ரைஸ் மில் அருகில்', 'சுரண்டை - 627 859', 'Tamil Nadu', '33', '98422 52283', '33CXUPS2161P2ZL', 1, '₹', 'Asia/Kolkata');

INSERT INTO branches (id, code, name, state_code, invoice_prefix, is_active)
VALUES (1, 'MAIN', 'Main Showroom', '33', 'JWL', 1);

-- ---------------------------------------------------------------- roles
INSERT INTO roles (code, name, is_system) VALUES
 ('super_admin', 'Super Admin', 1),
 ('shop_admin', 'Shop Admin', 0),
 ('manager', 'Manager', 0),
 ('cashier', 'Cashier', 0),
 ('inventory_staff', 'Inventory Staff', 0),
 ('accountant', 'Accountant', 0);

-- ------------------------------------------------------------ permissions
INSERT INTO permissions (code, module, description) VALUES
 ('users.manage', 'users', 'Create/edit users'),
 ('roles.manage', 'users', 'Manage roles & permission assignments'),
 ('settings.manage', 'settings', 'Change shop settings'),
 ('branches.switch_context', 'branches', 'View/act across branches, not just own'),
 ('catalog.manage_items', 'catalog', 'Create/edit items, categories, purities'),
 ('rates.manual_override', 'rates', 'Enter a manual gold/silver rate'),
 ('rates.refresh', 'rates', 'Manually refresh the live rate'),
 ('billing.create', 'billing', 'Create/complete invoices'),
 ('billing.apply_discount', 'billing', 'Apply discount within configured limit'),
 ('billing.apply_discount_above_limit', 'billing', 'Apply discount beyond the configured limit'),
 ('billing.cancel_invoice', 'billing', 'Cancel a completed invoice'),
 ('billing.reprint', 'billing', 'Reprint an old invoice'),
 ('inventory.manage', 'inventory', 'Purchases, stock entry, piece management'),
 ('inventory.approve_adjustment', 'inventory', 'Approve a stock adjustment'),
 ('inventory.manage_verification', 'inventory', 'Run physical stock verification'),
 ('suppliers.manage', 'suppliers', 'Manage supplier master & payments'),
 ('customers.manage', 'customers', 'Manage customer master'),
 ('old_gold.create', 'old_gold', 'Create an old gold exchange'),
 ('old_gold.approve', 'old_gold', 'Approve/settle an old gold exchange'),
 ('advances.manage', 'advances', 'Customer advances & gold savings schemes'),
 ('returns.create', 'returns', 'Create a sales/purchase return'),
 ('returns.approve_untraceable', 'returns', 'Approve a return with no traceable invoice'),
 ('manufacturing.manage', 'manufacturing', 'Manufacturing orders & goldsmith receipts'),
 ('repairs.manage', 'repairs', 'Customer repair/job-work tracking'),
 ('cash.manage_session', 'cash', 'Open/operate a cash session'),
 ('cash.close_day', 'cash', 'Close a cash session / day closing'),
 ('reports.view', 'reports', 'View reports'),
 ('reports.export', 'reports', 'Export reports to Excel'),
 ('expenses.manage', 'expenses', 'Record expenses/other income'),
 ('audit.view', 'audit', 'View the audit log');

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p WHERE r.code = 'super_admin';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p WHERE r.code = 'shop_admin';

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'manager' AND p.code IN (
  'catalog.manage_items','rates.refresh','billing.create','billing.apply_discount',
  'billing.apply_discount_above_limit','billing.cancel_invoice','billing.reprint',
  'inventory.manage','inventory.approve_adjustment','inventory.manage_verification',
  'suppliers.manage','customers.manage','old_gold.create','old_gold.approve',
  'advances.manage','returns.create','returns.approve_untraceable','manufacturing.manage',
  'repairs.manage','cash.manage_session','cash.close_day','reports.view','reports.export','expenses.manage'
);

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'cashier' AND p.code IN (
  'billing.create','billing.apply_discount','billing.reprint','customers.manage',
  'old_gold.create','advances.manage','returns.create','cash.manage_session','reports.view'
);

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'inventory_staff' AND p.code IN (
  'catalog.manage_items','inventory.manage','inventory.manage_verification',
  'suppliers.manage','manufacturing.manage','repairs.manage','reports.view'
);

INSERT INTO role_permissions (role_id, permission_id)
SELECT r.id, p.id FROM roles r JOIN permissions p
WHERE r.code = 'accountant' AND p.code IN (
  'customers.manage','suppliers.manage','expenses.manage','cash.close_day','reports.view','reports.export','audit.view'
);

-- default super admin — password: Admin@123
INSERT INTO users (branch_id, role_id, name, email, password_hash, is_active)
SELECT 1, r.id, 'Super Admin', 'admin@jewellerypos.local',
  '$2y$10$KdyZ3dkv4y9hqrac3Os4S.Zm2xdUv4jUf5Y1Zej0uSL8m.CmdyRR6', 1
FROM roles r WHERE r.code = 'super_admin';

-- --------------------------------------------------------------- metals
INSERT INTO metal_types (code, name, is_preciousmetal_by_weight) VALUES
 ('gold', 'Gold', 1),
 ('silver', 'Silver', 1),
 ('platinum', 'Platinum', 1),
 ('diamond', 'Diamond', 0);

INSERT INTO purities (metal_type_id, karat_label, fineness_permille, sort_order)
SELECT id, '24K', 999, 1 FROM metal_types WHERE code='gold'
UNION ALL SELECT id, '23.9K', 995, 2 FROM metal_types WHERE code='gold'
UNION ALL SELECT id, '22K', 916, 3 FROM metal_types WHERE code='gold'
UNION ALL SELECT id, '20K', 833, 4 FROM metal_types WHERE code='gold'
UNION ALL SELECT id, '18K', 750, 5 FROM metal_types WHERE code='gold'
UNION ALL SELECT id, '14K', 585, 6 FROM metal_types WHERE code='gold'
UNION ALL SELECT id, '999 Silver', 999, 1 FROM metal_types WHERE code='silver'
UNION ALL SELECT id, '925 Silver', 925, 2 FROM metal_types WHERE code='silver'
UNION ALL SELECT id, '999 Platinum', 999, 1 FROM metal_types WHERE code='platinum'
UNION ALL SELECT id, 'N/A', 1000, 1 FROM metal_types WHERE code='diamond';

-- live/manual rate config rows — current_rate_per_gram starts at 0 (= "not yet fetched";
-- MetalRateService/billing must treat <=0 as invalid and never bill against it).
INSERT INTO metal_rates (metal_type_id, purity_id, mode, current_rate_per_gram)
SELECT mt.id, p.id, 'api', 0 FROM purities p JOIN metal_types mt ON mt.id = p.metal_type_id;

-- ------------------------------------------------------------ categories
INSERT INTO categories (name, metal_type_id) SELECT 'Gold Earrings', id FROM metal_types WHERE code='gold'
UNION ALL SELECT 'Gold Rings', id FROM metal_types WHERE code='gold'
UNION ALL SELECT 'Gold Necklace', id FROM metal_types WHERE code='gold'
UNION ALL SELECT 'Gold Chain', id FROM metal_types WHERE code='gold'
UNION ALL SELECT 'Gold Bangles', id FROM metal_types WHERE code='gold'
UNION ALL SELECT 'Gold Bracelet', id FROM metal_types WHERE code='gold'
UNION ALL SELECT 'Gold Pendant', id FROM metal_types WHERE code='gold'
UNION ALL SELECT 'Gold Thali / Mangalyam', id FROM metal_types WHERE code='gold'
UNION ALL SELECT 'Gold Kolusu', id FROM metal_types WHERE code='gold'
UNION ALL SELECT 'Gold Nose Pin', id FROM metal_types WHERE code='gold'
UNION ALL SELECT 'Gold Coins', id FROM metal_types WHERE code='gold'
UNION ALL SELECT 'Silver Anklets', id FROM metal_types WHERE code='silver'
UNION ALL SELECT 'Silver Articles', id FROM metal_types WHERE code='silver'
UNION ALL SELECT 'Silver Chains', id FROM metal_types WHERE code='silver'
UNION ALL SELECT 'Silver Rings', id FROM metal_types WHERE code='silver'
UNION ALL SELECT 'Silver Pooja Items', id FROM metal_types WHERE code='silver'
UNION ALL SELECT 'Silver Coins', id FROM metal_types WHERE code='silver'
UNION ALL SELECT 'Silver Vessels', id FROM metal_types WHERE code='silver'
UNION ALL SELECT 'Diamond Jewellery', id FROM metal_types WHERE code='diamond'
UNION ALL SELECT 'Platinum Jewellery', id FROM metal_types WHERE code='platinum';

INSERT INTO categories (name, metal_type_id) VALUES ('Other Jewellery', NULL);

-- ------------------------------------------------------------- tax codes
INSERT INTO tax_codes (code, name, hsn_code, cgst_rate, sgst_rate, igst_rate, is_default, is_active)
VALUES ('GST3', 'Jewellery GST 3%', '7113', 1.50, 1.50, 3.00, 1, 1);

-- ------------------------------------------------------------ settings
INSERT INTO settings (setting_key, setting_value) VALUES
 ('weight_display_unit', 'g'),
 ('decimal_precision', '3'),
 ('allow_negative_stock', '0'),
 ('old_gold_melting_deduction_default_percent', '2'),
 ('gst_mode_default', 'exclusive'),
 ('metal_rate_cache_minutes', '10'),
 ('invoice_prefix', 'JWL'),
 ('discount_percent_limit_without_approval', '5'),
 ('default_making_charge_method', 'per_gram');

-- --------------------------------------------------------- expense cats
INSERT INTO expense_categories (name) VALUES
 ('Shop Rent'), ('Salary'), ('Electricity'), ('Transport'), ('Repair'), ('Marketing'), ('Other Expenses');
