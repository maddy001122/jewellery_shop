<?php

namespace App\Controllers;

use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Services\PieceMovementService;
use App\Services\WeightCalculator;
use PDO;

/** Serialized physical jewellery stock — every sellable object is one row here. */
class ItemPieceController
{
    public function __construct(private PDO $pdo) {}

    public function index(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        $branchId = $this->resolveBranchId($claims);
        $itemId = $_GET['item_id'] ?? null;
        $supplierId = $_GET['supplier_id'] ?? null;
        $categoryId = $_GET['category_id'] ?? null;
        $status = $_GET['status'] ?? 'in_stock';
        $printed = $_GET['printed'] ?? null; // 'yes' | 'no' | null (any)
        $dateFrom = $_GET['date_from'] ?? null;
        $dateTo = $_GET['date_to'] ?? null;
        $search = trim((string) ($_GET['search'] ?? ''));
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $limit = max(1, min(500, (int) ($_GET['limit'] ?? 10)));

        $where = ['ip.branch_id = :branch'];
        $params = ['branch' => $branchId];
        if ($itemId) {
            $where[] = 'ip.item_id = :item';
            $params['item'] = $itemId;
        }
        if ($supplierId) {
            $where[] = 'ip.supplier_id = :supplier';
            $params['supplier'] = $supplierId;
        }
        if ($categoryId) {
            $where[] = 'i.category_id = :category';
            $params['category'] = $categoryId;
        }
        if ($status !== '' && $status !== 'all') {
            $where[] = 'ip.status = :status';
            $params['status'] = $status;
        }
        if ($printed === 'yes') {
            $where[] = 'ip.label_printed_at IS NOT NULL';
        } elseif ($printed === 'no') {
            $where[] = 'ip.label_printed_at IS NULL';
        }
        if ($dateFrom) {
            $where[] = 'DATE(ip.created_at) >= :date_from';
            $params['date_from'] = $dateFrom;
        }
        if ($dateTo) {
            $where[] = 'DATE(ip.created_at) <= :date_to';
            $params['date_to'] = $dateTo;
        }
        if ($search !== '') {
            $where[] = '(ip.barcode LIKE :s1 OR ip.huid LIKE :s2 OR i.name LIKE :s3 OR i.item_code LIKE :s4 OR p.karat_label LIKE :s5 OR c.name LIKE :s6)';
            $params['s1'] = $params['s2'] = $params['s3'] = $params['s4'] = $params['s5'] = $params['s6'] = "%{$search}%";
        }
        $whereSql = 'WHERE ' . implode(' AND ', $where);

        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM item_pieces ip JOIN items i ON i.id = ip.item_id JOIN purities p ON p.id = ip.purity_id JOIN categories c ON c.id = i.category_id {$whereSql}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $offset = ($page - 1) * $limit;
        $sql = "SELECT ip.*, i.name AS item_name, i.item_code, i.metal_type_id, i.making_charge_method, i.making_charge_value, i.wastage_percent, i.tax_code_id,
                       p.karat_label, mt.name AS metal_name, c.name AS category_name, mr.current_rate_per_gram AS live_rate_per_gram
                FROM item_pieces ip
                JOIN items i ON i.id = ip.item_id
                JOIN purities p ON p.id = ip.purity_id
                JOIN metal_types mt ON mt.id = i.metal_type_id
                JOIN categories c ON c.id = i.category_id
                LEFT JOIN metal_rates mr ON mr.purity_id = ip.purity_id
                {$whereSql}
                ORDER BY ip.id DESC LIMIT {$limit} OFFSET {$offset}";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);

        Response::json(['data' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit, 'total_pages' => (int) ceil($total / $limit)]);
    }

    public function showByBarcode(string $barcode): void
    {
        JwtAuthMiddleware::authenticate();
        $stmt = $this->pdo->prepare(
            'SELECT ip.*, i.name AS item_name, i.item_code, i.metal_type_id, i.making_charge_method, i.making_charge_value, i.wastage_percent, i.tax_code_id,
                    p.karat_label, p.fineness_permille, mt.name AS metal_name, mr.current_rate_per_gram AS live_rate_per_gram
             FROM item_pieces ip
             JOIN items i ON i.id = ip.item_id
             JOIN purities p ON p.id = ip.purity_id
             JOIN metal_types mt ON mt.id = i.metal_type_id
             LEFT JOIN metal_rates mr ON mr.purity_id = ip.purity_id
             WHERE ip.barcode = :b1 OR ip.huid = :b2'
        );
        $stmt->execute(['b1' => $barcode, 'b2' => $barcode]);
        $piece = $stmt->fetch();
        $piece ? Response::json($piece) : Response::error('Piece not found', 404);
    }

    public function store(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'inventory.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];

        $itemStmt = $this->pdo->prepare('SELECT item_code FROM items WHERE id = :id');
        $itemStmt->execute(['id' => $data['item_id'] ?? 0]);
        $itemCode = $itemStmt->fetchColumn();
        if (!$itemCode) {
            Response::error('Unknown item', 422);
        }

        $grossWeight = (float) ($data['gross_weight'] ?? 0);
        $stoneWeight = (float) ($data['stone_weight'] ?? 0);
        $otherWeight = (float) ($data['other_weight'] ?? 0);
        $quantity = max(1, min(200, (int) ($data['quantity'] ?? 1)));

        try {
            $netWeight = WeightCalculator::netWeight($grossWeight, $stoneWeight, $otherWeight);
        } catch (\Throwable $e) {
            Response::error($e->getMessage(), 422);
        }

        $branchId = $this->resolveBranchId($claims);
        $sourceType = $data['source_type'] ?? 'purchased';
        $purchaseRate = (float) ($data['purchase_rate'] ?? 0);
        $purchaseCost = isset($data['purchase_cost']) && $data['purchase_cost'] !== '' && $data['purchase_cost'] !== null
            ? (float) $data['purchase_cost']
            : round($netWeight * $purchaseRate, 2);
        $sellingRate = isset($data['selling_rate']) && $data['selling_rate'] !== '' && $data['selling_rate'] !== null
            ? (float) $data['selling_rate']
            : null;
        $sellingPrice = isset($data['selling_price']) && $data['selling_price'] !== '' && $data['selling_price'] !== null
            ? (float) $data['selling_price']
            : null;
        $customBarcode = trim((string) ($data['barcode'] ?? ''));
        $huid = trim((string) ($data['huid'] ?? ''));

        $createdIds = [];
        $this->pdo->beginTransaction();
        try {
            for ($i = 0; $i < $quantity; $i++) {
                $this->pdo->prepare(
                    'INSERT INTO item_pieces (item_id, branch_id, barcode, huid, purity_id, gross_weight, stone_weight, other_weight, net_weight,
                     stone_charges, purchase_cost, purchase_rate, selling_rate, selling_price, source_type, source_ref_table, source_ref_id, supplier_id, bucket, status)
                     VALUES (:item, :branch, :barcode, :huid, :purity, :gross, :stone, :other, :net, :sc, :cost, :pr, :sr, :sp, :src, :srt, :sri, :sup, :bucket, \'in_stock\')'
                )->execute([
                    'item' => $data['item_id'],
                    'branch' => $branchId,
                    'barcode' => 'TMP-' . uniqid() . '-' . $i,
                    'huid' => ($quantity === 1 && $huid !== '') ? $huid : null,
                    'purity' => $data['purity_id'],
                    'gross' => $grossWeight,
                    'stone' => $stoneWeight,
                    'other' => $otherWeight,
                    'net' => $netWeight,
                    'sc' => (float) ($data['stone_charges'] ?? 0),
                    'cost' => $purchaseCost,
                    'pr' => $purchaseRate,
                    'sr' => $sellingRate,
                    'sp' => $sellingPrice,
                    'src' => $sourceType,
                    'srt' => $data['source_ref_table'] ?? null,
                    'sri' => $data['source_ref_id'] ?? null,
                    'sup' => !empty($data['supplier_id']) ? $data['supplier_id'] : null,
                    'bucket' => $data['bucket'] ?? 'finished_goods',
                ]);
                $pieceId = (int) $this->pdo->lastInsertId();

                if ($customBarcode !== '') {
                    $barcode = $quantity === 1 ? $customBarcode : ($customBarcode . '-' . ($i + 1));
                } else {
                    $barcode = $itemCode . '-' . str_pad((string) $pieceId, 6, '0', STR_PAD_LEFT);
                }

                $this->pdo->prepare('UPDATE item_pieces SET barcode = :b WHERE id = :id')->execute(['b' => $barcode, 'id' => $pieceId]);

                $movementType = match ($sourceType) {
                    'manufactured' => 'manufactured_in',
                    'old_gold_converted' => 'old_gold_converted_in',
                    default => 'purchased_in',
                };
                $this->pdo->prepare(
                    'INSERT INTO piece_movements (piece_id, movement_type, from_status, to_status, from_bucket, to_bucket, reference_table, reference_id, created_by)
                     VALUES (:pid, :mt, NULL, \'in_stock\', NULL, :bucket, :rt, :ri, :actor)'
                )->execute([
                    'pid' => $pieceId,
                    'mt' => $movementType,
                    'bucket' => $data['bucket'] ?? 'finished_goods',
                    'rt' => $data['source_ref_table'] ?? null,
                    'ri' => $data['source_ref_id'] ?? null,
                    'actor' => $claims['sub'],
                ]);
                $createdIds[] = $pieceId;
            }

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            $msg = str_contains($e->getMessage(), 'Duplicate entry')
                ? 'Barcode or HUID already exists in inventory'
                : $e->getMessage();
            Response::error($msg, 422);
        }

        $placeholders = implode(',', array_fill(0, count($createdIds), '?'));
        $stmt = $this->pdo->prepare("SELECT * FROM item_pieces WHERE id IN ({$placeholders}) ORDER BY id ASC");
        $stmt->execute($createdIds);
        $rows = $stmt->fetchAll();
        $first = $rows[0] ?? [];
        $first['created_count'] = count($rows);
        $first['pieces'] = $rows;
        Response::json($first, 201);
    }

    /** Mark a piece damaged / scrapped / send to repair — anything outside a sale. */
    public function transition(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'inventory.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];

        $service = new PieceMovementService($this->pdo);
        $this->pdo->beginTransaction();
        try {
            $piece = $service->transition(
                (int) $id, $data['to_status'], $data['to_bucket'] ?? 'finished_goods', $data['movement_type'],
                null, null, (int) $claims['sub'], $data['remarks'] ?? null
            );
            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error($e->getMessage(), 422);
        }
        Response::json($piece);
    }

    private function resolveBranchId(array $claims): int
    {
        $requested = $_GET['branch_id'] ?? null;
        if ($requested !== null && PermissionMiddleware::has($claims, 'branches.switch_context')) {
            return (int) $requested;
        }
        return (int) ($claims['branch_id'] ?? 0);
    }
}
