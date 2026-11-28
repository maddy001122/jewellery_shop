<?php

namespace App\Controllers;

use App\Helpers\Paginator;
use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Services\PieceMovementService;
use App\Services\SupplierLedgerService;
use PDO;

/** Purchase return: only unsold (`in_stock`) pieces can go back to a supplier. */
class PurchaseReturnController
{
    public function __construct(private PDO $pdo) {}

    public function index(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        $branchId = $_GET['branch_id'] ?? $claims['branch_id'];
        $search = trim((string) ($_GET['search'] ?? ''));

        $where = ['pr.branch_id = :b'];
        $params = ['b' => $branchId];
        if ($search !== '') {
            $where[] = '(pr.return_no LIKE :s1 OR pr.reason LIKE :s2 OR s.name LIKE :s3)';
            $params['s1'] = $params['s2'] = $params['s3'] = "%{$search}%";
        }
        $whereSql = 'WHERE ' . implode(' AND ', $where);
        $joins = 'FROM purchase_returns pr LEFT JOIN suppliers s ON s.id = pr.supplier_id';

        Response::json(Paginator::paginate(
            $this->pdo,
            "SELECT COUNT(*) {$joins} {$whereSql}",
            "SELECT pr.*, s.name AS supplier_name {$joins} {$whereSql} ORDER BY pr.id DESC",
            $params,
            10
        ));
    }

    public function show(string $id): void
    {
        JwtAuthMiddleware::authenticate();
        $stmt = $this->pdo->prepare('SELECT * FROM purchase_returns WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $ret = $stmt->fetch();
        if (!$ret) { Response::error('Not found', 404); }
        $items = $this->pdo->prepare('SELECT * FROM purchase_return_items WHERE purchase_return_id = :id');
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
        $pieceService = new PieceMovementService($this->pdo);
        $ledger = new SupplierLedgerService($this->pdo);

        $this->pdo->beginTransaction();
        try {
            $returnNo = 'PRT' . date('ymd') . '-' . random_int(1000, 9999);
            $refundAmount = (float) ($data['refund_amount'] ?? 0);
            $this->pdo->prepare(
                'INSERT INTO purchase_returns (return_no, original_purchase_id, branch_id, supplier_id, return_date, reason, refund_amount, created_by)
                 VALUES (:no, :p, :b, :s, :date, :reason, :refund, :actor)'
            )->execute([
                'no' => $returnNo, 'p' => $data['original_purchase_id'] ?? null, 'b' => $branchId, 's' => $data['supplier_id'],
                'date' => $data['return_date'] ?? date('Y-m-d'), 'reason' => $data['reason'] ?? null, 'refund' => $refundAmount, 'actor' => $claims['sub'],
            ]);
            $returnId = (int) $this->pdo->lastInsertId();

            foreach (($data['items'] ?? []) as $item) {
                $this->pdo->prepare(
                    'INSERT INTO purchase_return_items (purchase_return_id, piece_id, net_weight, amount) VALUES (:r, :p, :w, :a)'
                )->execute(['r' => $returnId, 'p' => $item['piece_id'], 'w' => $item['net_weight'] ?? 0, 'a' => $item['amount'] ?? 0]);

                $pieceService->transition((int) $item['piece_id'], 'returned', 'finished_goods', 'purchase_return_out', 'purchase_returns', $returnId, (int) $claims['sub']);
            }

            if ($refundAmount > 0) {
                $ledger->record((int) $data['supplier_id'], 'purchase_return', $refundAmount, $data['original_purchase_id'] ?? null, 'Purchase return ' . $returnNo, (int) $claims['sub']);
            }

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error($e->getMessage(), 422);
        }

        Response::json(['id' => $returnId, 'return_no' => $returnNo], 201);
    }
}
