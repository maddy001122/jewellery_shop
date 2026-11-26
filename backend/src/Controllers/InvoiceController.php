<?php

namespace App\Controllers;

use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Services\BillingCalculationService;
use App\Services\CustomerLedgerService;
use App\Services\InvoiceNumberService;
use App\Services\MetalRateService;
use App\Services\PieceMovementService;
use App\Services\SettingsService;
use PDO;

class InvoiceController
{
    public function __construct(private PDO $pdo, private MetalRateService $rates) {}

    /** Stateless preview for the POS screen — resolves live rates, runs the real calc engine, writes nothing. */
    public function calculate(): void
    {
        JwtAuthMiddleware::authenticate();
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        [$preparedLines, $billOptions] = $this->prepareLinesAndOptions($data);
        Response::json(BillingCalculationService::calculate($preparedLines, $billOptions));
    }

    /** Save/replace a held draft. Reserves the pieces (so another cashier can't sell them) without finalizing anything. */
    public function hold(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'billing.create');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $branchId = (int) ($data['branch_id'] ?? $claims['branch_id']);
        $pieceService = new PieceMovementService($this->pdo);

        $this->pdo->beginTransaction();
        try {
            if (!empty($data['held_invoice_id'])) {
                $this->releaseHeldInvoice((int) $data['held_invoice_id'], $pieceService, (int) $claims['sub']);
            }

            $this->pdo->prepare(
                'INSERT INTO invoices (branch_id, customer_id, cashier_id, tax_mode, status) VALUES (:b, :c, :cashier, :tm, \'held\')'
            )->execute(['b' => $branchId, 'c' => $data['customer_id'] ?? null, 'cashier' => $claims['sub'], 'tm' => $data['tax_mode'] ?? 'exclusive']);
            $invoiceId = (int) $this->pdo->lastInsertId();

            foreach (($data['lines'] ?? []) as $line) {
                if (!empty($line['piece_id'])) {
                    $pieceService->transition((int) $line['piece_id'], 'reserved', 'finished_goods', 'sold_out', 'invoices', $invoiceId, (int) $claims['sub'], 'held for billing');
                }
                $this->insertDraftLine($invoiceId, $line);
            }

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error($e->getMessage(), 422);
        }

        Response::json(['id' => $invoiceId, 'status' => 'held'], 201);
    }

    public function discardHold(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'billing.create');
        $pieceService = new PieceMovementService($this->pdo);
        $this->pdo->beginTransaction();
        try {
            $this->releaseHeldInvoice((int) $id, $pieceService, (int) $claims['sub']);
            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error($e->getMessage(), 422);
        }
        Response::json(['success' => true]);
    }

    /** The atomic sale transaction: lock pieces -> sell -> mint invoice number -> post payments/ledger -> commit. */
    public function complete(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'billing.create');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];

        $branchId = (int) ($data['branch_id'] ?? $claims['branch_id']);
        [$preparedLines, $billOptions] = $this->prepareLinesAndOptions($data);
        $calc = BillingCalculationService::calculate($preparedLines, $billOptions);

        $pieceService = new PieceMovementService($this->pdo);
        $numberService = new InvoiceNumberService($this->pdo);
        $customerLedger = new CustomerLedgerService($this->pdo);

        $this->pdo->beginTransaction();
        try {
            if (!empty($data['held_invoice_id'])) {
                $this->releaseHeldInvoice((int) $data['held_invoice_id'], $pieceService, (int) $claims['sub']);
            }

            $payments = $data['payments'] ?? [];
            $paidAmount = round(array_sum(array_column($payments, 'amount')), 2);
            $oldGoldAdjustment = (float) ($data['old_gold_adjustment_amount'] ?? 0);
            $advanceAdjustment = (float) ($data['advance_adjusted_amount'] ?? 0);
            // due_amount is what the customer still owes — an overpayment is change given at the counter, not a negative due.
            $dueAmount = max(0, round($calc['grand_total'] - $paidAmount - $oldGoldAdjustment - $advanceAdjustment, 2));

            $invoiceNumber = $numberService->next($branchId);

            $this->pdo->prepare(
                'INSERT INTO invoices (invoice_number, branch_id, customer_id, cashier_id, tax_mode, is_interstate,
                 subtotal_metal_value, subtotal_wastage_value, subtotal_making_charges, subtotal_stone_charges, subtotal_other_charges,
                 item_discount_total, bill_discount_type, bill_discount_value, bill_discount_amount, taxable_amount,
                 cgst_amount, sgst_amount, igst_amount, round_off, grand_total, old_gold_exchange_id, old_gold_adjustment_amount,
                 advance_adjusted_amount, paid_amount, due_amount, status)
                 VALUES (:no, :b, :c, :cashier, :tm, :inter, :sm, :sw, :smk, :ss, :so, :idt, :bdt, :bdv, :bda, :ta,
                 :cgst, :sgst, :igst, :ro, :gt, :oge, :oga, :aa, :paid, :due, \'completed\')'
            )->execute([
                'no' => $invoiceNumber, 'b' => $branchId, 'c' => $data['customer_id'] ?? null, 'cashier' => $claims['sub'],
                'tm' => $billOptions['tax_mode'], 'inter' => $billOptions['is_interstate'] ? 1 : 0,
                'sm' => $calc['subtotal_metal_value'], 'sw' => $calc['subtotal_wastage_value'], 'smk' => $calc['subtotal_making_charges'],
                'ss' => $calc['subtotal_stone_charges'], 'so' => $calc['subtotal_other_charges'], 'idt' => $calc['item_discount_total'],
                'bdt' => $data['bill_discount_type'] ?? 'none', 'bdv' => (float) ($data['bill_discount_value'] ?? 0), 'bda' => $calc['bill_discount_amount'],
                'ta' => $calc['taxable_amount'], 'cgst' => $calc['cgst_amount'], 'sgst' => $calc['sgst_amount'], 'igst' => $calc['igst_amount'],
                'ro' => $calc['round_off'], 'gt' => $calc['grand_total'], 'oge' => $data['old_gold_exchange_id'] ?? null, 'oga' => $oldGoldAdjustment,
                'aa' => $advanceAdjustment, 'paid' => $paidAmount, 'due' => $dueAmount,
            ]);
            $invoiceId = (int) $this->pdo->lastInsertId();

            foreach ($calc['lines'] as $i => $line) {
                if (($line['key'] ?? null) === '__fixed_bill_making_charge') {
                    continue; // bill-level charge, not a sellable line — already folded into invoice totals
                }
                $input = $data['lines'][$i];
                if (!empty($input['piece_id'])) {
                    $pieceService->transition((int) $input['piece_id'], 'sold', 'finished_goods', 'sold_out', 'invoices', $invoiceId, (int) $claims['sub']);
                }
                $this->insertFinalLine($invoiceId, $input, $line);
            }

            foreach ($payments as $p) {
                $this->pdo->prepare('INSERT INTO invoice_payments (invoice_id, payment_method, amount, reference_no) VALUES (:i, :m, :a, :r)')
                    ->execute(['i' => $invoiceId, 'm' => $p['payment_method'], 'a' => $p['amount'], 'r' => $p['reference_no'] ?? null]);
                if ($p['payment_method'] === 'cash') {
                    $this->logCashMovement($branchId, 'cash_sale', (float) $p['amount'], 'invoices', $invoiceId);
                }
            }

            if ($oldGoldAdjustment > 0 && !empty($data['old_gold_exchange_id'])) {
                $this->pdo->prepare('UPDATE old_gold_exchanges SET status = \'adjusted_to_invoice\', settled_invoice_id = :i WHERE id = :e')
                    ->execute(['i' => $invoiceId, 'e' => $data['old_gold_exchange_id']]);
                $this->pdo->prepare('INSERT INTO invoice_payments (invoice_id, payment_method, amount, reference_no) VALUES (:i, \'old_gold_adjustment\', :a, NULL)')
                    ->execute(['i' => $invoiceId, 'a' => $oldGoldAdjustment]);
            }

            if ($advanceAdjustment > 0 && !empty($data['advance_id'])) {
                $this->pdo->prepare('UPDATE customer_advances SET balance_remaining = balance_remaining - :a WHERE id = :id')
                    ->execute(['a' => $advanceAdjustment, 'id' => $data['advance_id']]);
                $this->pdo->prepare('INSERT INTO customer_advance_adjustments (advance_id, invoice_id, amount, adjustment_type) VALUES (:adv, :inv, :amt, \'invoice_adjustment\')')
                    ->execute(['adv' => $data['advance_id'], 'inv' => $invoiceId, 'amt' => $advanceAdjustment]);
            }

            if ($dueAmount > 0 && !empty($data['customer_id'])) {
                $customerLedger->record((int) $data['customer_id'], 'invoice_due', $dueAmount, $invoiceId, null, (int) $claims['sub']);
            }

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error($e->getMessage(), 422);
        }

        Response::json($this->fullInvoice($invoiceId), 201);
    }

    public function cancel(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'billing.cancel_invoice');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $pieceService = new PieceMovementService($this->pdo);
        $customerLedger = new CustomerLedgerService($this->pdo);

        $stmt = $this->pdo->prepare('SELECT * FROM invoices WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $invoice = $stmt->fetch();
        if (!$invoice || $invoice['status'] !== 'completed') {
            Response::error('Only a completed invoice can be cancelled', 422);
        }

        $this->pdo->beginTransaction();
        try {
            $items = $this->pdo->prepare('SELECT * FROM invoice_items WHERE invoice_id = :id');
            $items->execute(['id' => $id]);
            foreach ($items->fetchAll() as $item) {
                if ($item['piece_id']) {
                    $pieceService->transition((int) $item['piece_id'], 'in_stock', 'finished_goods', 'sales_return_in', 'invoices', (int) $id, (int) $claims['sub'], 'invoice cancelled');
                }
            }
            if ((float) $invoice['due_amount'] > 0 && $invoice['customer_id']) {
                $customerLedger->record((int) $invoice['customer_id'], 'credit_reversal', (float) $invoice['due_amount'], (int) $id, 'invoice cancelled', (int) $claims['sub']);
            }
            $this->pdo->prepare('UPDATE invoices SET status = \'cancelled\', cancelled_reason = :r, cancelled_by = :u, cancelled_at = NOW() WHERE id = :id')
                ->execute(['r' => $data['reason'] ?? null, 'u' => $claims['sub'], 'id' => $id]);
            \App\Services\AuditLogService::record($this->pdo, (int) $claims['sub'], (int) $invoice['branch_id'], 'invoice.cancel', 'invoices', (int) $id, ['reason' => $data['reason'] ?? null, 'grand_total' => $invoice['grand_total']]);
            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error($e->getMessage(), 422);
        }

        Response::json($this->fullInvoice((int) $id));
    }

    public function show(string $id): void
    {
        JwtAuthMiddleware::authenticate();
        Response::json($this->fullInvoice((int) $id));
    }

    public function index(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        $branchId = $_GET['branch_id'] ?? $claims['branch_id'];
        $status = $_GET['status'] ?? null;
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $limit = max(1, (int) ($_GET['limit'] ?? 20));

        $where = ['branch_id = :b'];
        $params = ['b' => $branchId];
        if ($status) { $where[] = 'status = :st'; $params['st'] = $status; }
        $whereSql = 'WHERE ' . implode(' AND ', $where);

        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM invoices {$whereSql}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $offset = ($page - 1) * $limit;
        $stmt = $this->pdo->prepare("SELECT * FROM invoices {$whereSql} ORDER BY id DESC LIMIT {$limit} OFFSET {$offset}");
        $stmt->execute($params);

        Response::json(['data' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit, 'total_pages' => (int) ceil($total / $limit)]);
    }

    private function fullInvoice(int $id): array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM invoices WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $invoice = $stmt->fetch();
        if (!$invoice) {
            Response::error('Not found', 404);
        }
        $items = $this->pdo->prepare('SELECT * FROM invoice_items WHERE invoice_id = :id');
        $items->execute(['id' => $id]);
        $payments = $this->pdo->prepare('SELECT * FROM invoice_payments WHERE invoice_id = :id');
        $payments->execute(['id' => $id]);
        $invoice['items'] = $items->fetchAll();
        $invoice['payments'] = $payments->fetchAll();
        return $invoice;
    }

    /** Releases a held draft's reserved pieces back to in_stock and removes the draft rows (nothing financial was ever finalized for a 'held' invoice, so this is safe — never done to a 'completed' one). */
    private function releaseHeldInvoice(int $invoiceId, PieceMovementService $pieceService, int $actorId): void
    {
        $items = $this->pdo->prepare('SELECT * FROM invoice_items WHERE invoice_id = :id');
        $items->execute(['id' => $invoiceId]);
        foreach ($items->fetchAll() as $item) {
            if ($item['piece_id']) {
                $pieceService->transition((int) $item['piece_id'], 'in_stock', 'finished_goods', 'sold_out', null, null, $actorId, 'released from hold');
            }
        }
        $this->pdo->prepare('DELETE FROM invoice_items WHERE invoice_id = :id')->execute(['id' => $invoiceId]);
        $this->pdo->prepare('DELETE FROM invoices WHERE id = :id AND status = \'held\'')->execute(['id' => $invoiceId]);
    }

    private function insertDraftLine(int $invoiceId, array $line): void
    {
        $this->pdo->prepare(
            'INSERT INTO invoice_items (invoice_id, piece_id, item_id, description, metal_type_id, purity_id, gross_weight, stone_weight, net_weight,
             rate_per_gram_used, metal_value, wastage_percent_used, wastage_weight, wastage_value, making_charge_method_used, making_charge_value_used,
             making_charge_amount, stone_charges, other_charges, line_subtotal, discount_type, discount_value, discount_amount, tax_code_id,
             cgst_rate, sgst_rate, igst_rate, taxable_amount, cgst_amount, sgst_amount, igst_amount, line_total)
             VALUES (:invoice, :piece, :item, :desc, :metal, :purity, :gross, :stone, :net, 0, 0, :wp, 0, 0, :mcm, :mcv, 0, :sc, :oc, 0,
             :dt, :dv, 0, :tax, 0, 0, 0, 0, 0, 0, 0, 0)'
        )->execute([
            'invoice' => $invoiceId, 'piece' => $line['piece_id'] ?? null, 'item' => $line['item_id'] ?? null,
            'desc' => $line['description'] ?? '', 'metal' => $line['metal_type_id'], 'purity' => $line['purity_id'],
            'gross' => $line['gross_weight'] ?? 0, 'stone' => $line['stone_weight'] ?? 0, 'net' => $line['net_weight'] ?? 0,
            'wp' => $line['wastage_percent'] ?? 0, 'mcm' => $line['making_charge_method'] ?? 'per_gram', 'mcv' => $line['making_charge_value'] ?? 0,
            'sc' => $line['stone_charges'] ?? 0, 'oc' => $line['other_charges'] ?? 0, 'dt' => $line['discount_type'] ?? 'none',
            'dv' => $line['discount_value'] ?? 0, 'tax' => $line['tax_code_id'] ?? null,
        ]);
    }

    private function insertFinalLine(int $invoiceId, array $input, array $calcLine): void
    {
        $this->pdo->prepare(
            'INSERT INTO invoice_items (invoice_id, piece_id, item_id, description, metal_type_id, purity_id, gross_weight, stone_weight, net_weight,
             rate_per_gram_used, metal_value, wastage_percent_used, wastage_weight, wastage_value, making_charge_method_used, making_charge_value_used,
             making_charge_amount, stone_charges, other_charges, line_subtotal, discount_type, discount_value, discount_amount, tax_code_id,
             cgst_rate, sgst_rate, igst_rate, taxable_amount, cgst_amount, sgst_amount, igst_amount, line_total)
             VALUES (:invoice, :piece, :item, :desc, :metal, :purity, :gross, :stone, :net, :rate, :mv, :wp, :ww, :wv, :mcm, :mcv,
             :mca, :sc, :oc, :ls, :dt, :dv, :da, :tax, :cgstr, :sgstr, :igstr, :ta, :cgsta, :sgsta, :igsta, :lt)'
        )->execute([
            'invoice' => $invoiceId, 'piece' => $input['piece_id'] ?? null, 'item' => $input['item_id'] ?? null,
            'desc' => $input['description'] ?? '', 'metal' => $input['metal_type_id'], 'purity' => $input['purity_id'],
            'gross' => $input['gross_weight'] ?? 0, 'stone' => $input['stone_weight'] ?? 0, 'net' => $calcLine['net_weight'],
            'rate' => $calcLine['rate_per_gram'], 'mv' => $calcLine['metal_value'], 'wp' => $calcLine['wastage_percent'],
            'ww' => $calcLine['wastage_weight'], 'wv' => $calcLine['wastage_value'], 'mcm' => $calcLine['making_charge_method'],
            'mcv' => $calcLine['making_charge_value'], 'mca' => $calcLine['making_charge_amount'], 'sc' => $calcLine['stone_charges'],
            'oc' => $calcLine['other_charges'], 'ls' => $calcLine['line_subtotal'], 'dt' => $calcLine['discount_type'],
            'dv' => $calcLine['discount_value'], 'da' => $calcLine['discount_amount'], 'tax' => $input['tax_code_id'] ?? null,
            'cgstr' => $calcLine['cgst_rate'], 'sgstr' => $calcLine['sgst_rate'], 'igstr' => $calcLine['igst_rate'],
            'ta' => $calcLine['taxable_amount'], 'cgsta' => $calcLine['cgst_amount'], 'sgsta' => $calcLine['sgst_amount'],
            'igsta' => $calcLine['igst_amount'], 'lt' => $calcLine['line_total'],
        ]);
    }

    private function logCashMovement(int $branchId, string $movementType, float $amount, string $refTable, int $refId): void
    {
        $stmt = $this->pdo->prepare("SELECT id FROM cash_sessions WHERE branch_id = :b AND session_date = CURDATE() AND status = 'open'");
        $stmt->execute(['b' => $branchId]);
        $sessionId = $stmt->fetchColumn();
        if ($sessionId) {
            $this->pdo->prepare('INSERT INTO cash_session_movements (cash_session_id, movement_type, amount, reference_table, reference_id) VALUES (:s, :t, :a, :rt, :ri)')
                ->execute(['s' => $sessionId, 't' => $movementType, 'a' => $amount, 'rt' => $refTable, 'ri' => $refId]);
        }
    }

    /** @return array{0: array, 1: array} [preparedLines, billOptions] — resolves live rates & tax rates fresh, never trusts a client-sent rate. */
    private function prepareLinesAndOptions(array $data): array
    {
        $taxCodes = [];
        $stmt = $this->pdo->query('SELECT * FROM tax_codes WHERE is_active = 1');
        foreach ($stmt->fetchAll() as $tc) {
            $taxCodes[$tc['id']] = $tc;
        }
        $defaultTax = $this->pdo->query("SELECT * FROM tax_codes WHERE is_default = 1 LIMIT 1")->fetch() ?: reset($taxCodes);

        $preparedLines = [];
        foreach (($data['lines'] ?? []) as $line) {
            $tax = $taxCodes[$line['tax_code_id'] ?? null] ?? $defaultTax;
            $netWeight = isset($line['net_weight']) ? (float) $line['net_weight']
                : \App\Services\WeightCalculator::netWeight((float) ($line['gross_weight'] ?? 0), (float) ($line['stone_weight'] ?? 0), (float) ($line['other_weight'] ?? 0));
            $preparedLines[] = [
                'key' => $line['piece_id'] ?? $line['item_id'] ?? uniqid(),
                'net_weight' => $netWeight,
                'rate_per_gram' => $this->rates->getCurrentRate((int) $line['purity_id']),
                'wastage_percent' => (float) ($line['wastage_percent'] ?? 0),
                'making_charge_method' => $line['making_charge_method'] ?? 'per_gram',
                'making_charge_value' => (float) ($line['making_charge_value'] ?? 0),
                'stone_charges' => (float) ($line['stone_charges'] ?? 0),
                'other_charges' => (float) ($line['other_charges'] ?? 0),
                'discount_type' => $line['discount_type'] ?? 'none',
                'discount_value' => (float) ($line['discount_value'] ?? 0),
                'cgst_rate' => (float) $tax['cgst_rate'],
                'sgst_rate' => (float) $tax['sgst_rate'],
                'igst_rate' => (float) $tax['igst_rate'],
            ];
        }

        $isInterstate = (bool) ($data['is_interstate'] ?? false);
        $billOptions = [
            'tax_mode' => $data['tax_mode'] ?? SettingsService::get($this->pdo, 'gst_mode_default', 'exclusive'),
            'is_interstate' => $isInterstate,
            'bill_discount_type' => $data['bill_discount_type'] ?? 'none',
            'bill_discount_value' => (float) ($data['bill_discount_value'] ?? 0),
            'fixed_bill_making_charge' => (float) ($data['fixed_bill_making_charge'] ?? 0),
            'fixed_bill_making_charge_tax' => [
                'cgst_rate' => (float) $defaultTax['cgst_rate'], 'sgst_rate' => (float) $defaultTax['sgst_rate'], 'igst_rate' => (float) $defaultTax['igst_rate'],
            ],
        ];

        return [$preparedLines, $billOptions];
    }
}
