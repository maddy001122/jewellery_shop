<?php

namespace App\Controllers;

use App\Helpers\Paginator;
use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Services\AuditLogService;
use App\Services\CustomerLedgerService;
use App\Services\PieceMovementService;
use PDO;

/**
 * Sales return. Traceable (has original_invoice_id) returns are processed
 * immediately. Untraceable ones (no original invoice found) are recorded
 * `pending_approval` and touch no stock/ledger until an authorized user
 * approves via `approve()` — see spec: "admin-approval path for untraceable".
 */
class SalesReturnController
{
    public function __construct(private PDO $pdo) {}

    public function index(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        $branchId = $_GET['branch_id'] ?? $claims['branch_id'];
        $status = $_GET['approval_status'] ?? null;
        $search = trim((string) ($_GET['search'] ?? ''));

        $where = ['sr.branch_id = :b'];
        $params = ['b' => $branchId];
        if ($status && $status !== 'all') {
            $where[] = 'sr.approval_status = :st';
            $params['st'] = $status;
        }
        if ($search !== '') {
            $where[] = '(sr.return_no LIKE :s1 OR sr.reason LIKE :s2 OR inv.invoice_number LIKE :s3 OR c.name LIKE :s4)';
            $params['s1'] = $params['s2'] = $params['s3'] = $params['s4'] = "%{$search}%";
        }
        $whereSql = 'WHERE ' . implode(' AND ', $where);
        $joins = 'FROM sales_returns sr LEFT JOIN invoices inv ON inv.id = sr.original_invoice_id LEFT JOIN customers c ON c.id = sr.customer_id';

        Response::json(Paginator::paginate(
            $this->pdo,
            "SELECT COUNT(*) {$joins} {$whereSql}",
            "SELECT sr.*, inv.invoice_number AS original_invoice_number, c.name AS customer_name {$joins} {$whereSql} ORDER BY sr.id DESC",
            $params,
            10
        ));
    }

    public function show(string $id): void
    {
        JwtAuthMiddleware::authenticate();
        $stmt = $this->pdo->prepare('SELECT * FROM sales_returns WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $ret = $stmt->fetch();
        if (!$ret) { Response::error('Not found', 404); }
        $items = $this->pdo->prepare('SELECT * FROM sales_return_items WHERE sales_return_id = :id');
        $items->execute(['id' => $id]);
        $ret['items'] = $items->fetchAll();
        Response::json($ret);
    }

    public function store(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'returns.create');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $branchId = $data['branch_id'] ?? $claims['branch_id'];

        $traceable = !empty($data['original_invoice_id']);
        if ($traceable) {
            $inv = $this->pdo->prepare("SELECT id FROM invoices WHERE id = :id AND status = 'completed'");
            $inv->execute(['id' => $data['original_invoice_id']]);
            $traceable = (bool) $inv->fetchColumn();
        }
        $approvalStatus = $traceable ? 'auto_approved' : 'pending_approval';

        $this->pdo->beginTransaction();
        try {
            $returnNo = 'SRT' . date('ymd') . '-' . random_int(1000, 9999);
            $this->pdo->prepare(
                'INSERT INTO sales_returns (return_no, original_invoice_id, branch_id, customer_id, return_date, reason, refund_amount, store_credit_amount, approval_status, created_by)
                 VALUES (:no, :inv, :b, :cust, :date, :reason, :refund, :credit, :status, :actor)'
            )->execute([
                'no' => $returnNo, 'inv' => $data['original_invoice_id'] ?? null, 'b' => $branchId, 'cust' => $data['customer_id'] ?? null,
                'date' => $data['return_date'] ?? date('Y-m-d'), 'reason' => $data['reason'] ?? null,
                'refund' => $data['refund_amount'] ?? 0, 'credit' => $data['store_credit_amount'] ?? 0,
                'status' => $approvalStatus, 'actor' => $claims['sub'],
            ]);
            $returnId = (int) $this->pdo->lastInsertId();

            foreach (($data['items'] ?? []) as $item) {
                $this->pdo->prepare(
                    'INSERT INTO sales_return_items (sales_return_id, piece_id, invoice_item_id, net_weight, amount) VALUES (:r, :p, :ii, :w, :a)'
                )->execute(['r' => $returnId, 'p' => $item['piece_id'] ?? null, 'ii' => $item['invoice_item_id'] ?? null, 'w' => $item['net_weight'] ?? 0, 'a' => $item['amount'] ?? 0]);
            }

            if ($traceable) {
                $this->applyReturn($returnId, (int) $claims['sub']);
            }

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error($e->getMessage(), 422);
        }

        Response::json(['id' => $returnId, 'return_no' => $returnNo, 'approval_status' => $approvalStatus], 201);
    }

    public function approve(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'returns.approve_untraceable');

        $stmt = $this->pdo->prepare("SELECT * FROM sales_returns WHERE id = :id AND approval_status = 'pending_approval'");
        $stmt->execute(['id' => $id]);
        $ret = $stmt->fetch();
        if (!$ret) { Response::error('Not found or already processed', 404); }

        $this->pdo->beginTransaction();
        try {
            $this->applyReturn((int) $id, (int) $claims['sub']);
            $this->pdo->prepare("UPDATE sales_returns SET approval_status = 'approved', approved_by = :u WHERE id = :id")
                ->execute(['u' => $claims['sub'], 'id' => $id]);
            AuditLogService::record($this->pdo, (int) $claims['sub'], (int) $ret['branch_id'], 'sales_return.approve_untraceable', 'sales_returns', (int) $id, ['return_no' => $ret['return_no']]);
            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error($e->getMessage(), 422);
        }
        Response::json(['success' => true]);
    }

    private function applyReturn(int $returnId, int $actorId): void
    {
        $ret = $this->pdo->prepare('SELECT * FROM sales_returns WHERE id = :id');
        $ret->execute(['id' => $returnId]);
        $returnRow = $ret->fetch();

        $pieceService = new PieceMovementService($this->pdo);
        $items = $this->pdo->prepare('SELECT * FROM sales_return_items WHERE sales_return_id = :id');
        $items->execute(['id' => $returnId]);
        foreach ($items->fetchAll() as $item) {
            if ($item['piece_id']) {
                $pieceService->transition((int) $item['piece_id'], 'in_stock', 'finished_goods', 'sales_return_in', 'sales_returns', $returnId, $actorId);
            }
        }

        if ((float) $returnRow['store_credit_amount'] > 0 && $returnRow['customer_id']) {
            (new CustomerLedgerService($this->pdo))->record(
                (int) $returnRow['customer_id'], 'credit_reversal', (float) $returnRow['store_credit_amount'], null, 'Store credit from sales return ' . $returnRow['return_no'], $actorId
            );
        }

        if ((float) $returnRow['refund_amount'] > 0) {
            $stmt = $this->pdo->prepare("SELECT id FROM cash_sessions WHERE branch_id = :b AND session_date = CURDATE() AND status = 'open'");
            $stmt->execute(['b' => $returnRow['branch_id']]);
            $sessionId = $stmt->fetchColumn();
            if ($sessionId) {
                $this->pdo->prepare('INSERT INTO cash_session_movements (cash_session_id, movement_type, amount, reference_table, reference_id) VALUES (:s, \'cash_refund\', :a, \'sales_returns\', :r)')
                    ->execute(['s' => $sessionId, 'a' => -abs((float) $returnRow['refund_amount']), 'r' => $returnId]);
            }
        }
    }
}
