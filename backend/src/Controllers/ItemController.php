<?php

namespace App\Controllers;

use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Services\WeightCalculator;
use PDO;

/** Product/style master. Physical stock lives on item_pieces (see ItemPieceController). */
class ItemController
{
    public function __construct(private PDO $pdo) {}

    public function index(): void
    {
        JwtAuthMiddleware::authenticate();
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $limit = max(1, min(500, (int) ($_GET['limit'] ?? 10)));
        $search = trim((string) ($_GET['search'] ?? ''));
        $categoryId = $_GET['category_id'] ?? null;

        $where = [];
        $params = [];
        if ($search !== '') {
            $where[] = '(i.name LIKE :s1 OR i.item_code LIKE :s2 OR c.name LIKE :s3 OR mt.name LIKE :s4)';
            $params['s1'] = $params['s2'] = $params['s3'] = $params['s4'] = "%{$search}%";
        }
        if ($categoryId) {
            $where[] = 'i.category_id = :cat';
            $params['cat'] = $categoryId;
        }
        $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM items i JOIN categories c ON c.id = i.category_id JOIN metal_types mt ON mt.id = i.metal_type_id {$whereSql}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $offset = ($page - 1) * $limit;
        $sql = "SELECT i.*, c.name AS category_name, mt.name AS metal_type_name, p.karat_label AS default_purity_label,
                       (SELECT COUNT(*) FROM item_pieces ip WHERE ip.item_id = i.id AND ip.status = 'in_stock') AS pieces_in_stock,
                       (SELECT COALESCE(SUM(ip.net_weight),0) FROM item_pieces ip WHERE ip.item_id = i.id AND ip.status = 'in_stock') AS net_weight_in_stock
                FROM items i
                JOIN categories c ON c.id = i.category_id
                JOIN metal_types mt ON mt.id = i.metal_type_id
                LEFT JOIN purities p ON p.id = i.default_purity_id
                {$whereSql}
                ORDER BY i.id DESC LIMIT {$limit} OFFSET {$offset}";
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);

        Response::json(['data' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit, 'total_pages' => (int) ceil($total / $limit)]);
    }

    public function show(string $id): void
    {
        JwtAuthMiddleware::authenticate();
        $stmt = $this->pdo->prepare('SELECT * FROM items WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $item = $stmt->fetch();
        if (!$item) {
            Response::error('Not found', 404);
        }
        Response::json($item);
    }

    public function store(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'catalog.manage_items');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];

        $columns = ['name', 'category_id', 'metal_type_id', 'default_purity_id', 'making_charge_method',
            'making_charge_value', 'wastage_percent', 'nominal_gross_weight', 'tax_code_id', 'supplier_id',
            'image_path', 'is_manufactured', 'is_active'];
        $insertData = array_intersect_key($data, array_flip($columns));
        foreach (['default_purity_id', 'nominal_gross_weight', 'tax_code_id', 'supplier_id', 'image_path'] as $nullable) {
            if (array_key_exists($nullable, $insertData) && $insertData[$nullable] === '') {
                $insertData[$nullable] = null;
            }
        }
        $insertData['item_code'] = 'TMP' . uniqid();

        $openingQty = max(0, (int) ($data['opening_qty'] ?? 0));
        $openingGross = (float) ($data['opening_gross_weight'] ?? 0);

        $this->pdo->beginTransaction();
        try {
            $cols = array_keys($insertData);
            $sql = 'INSERT INTO items (' . implode(',', $cols) . ') VALUES (' . implode(',', array_map(fn($c) => ":{$c}", $cols)) . ')';
            $this->pdo->prepare($sql)->execute($insertData);
            $id = (int) $this->pdo->lastInsertId();

            $code = 'ITM' . str_pad((string) $id, 5, '0', STR_PAD_LEFT);
            $this->pdo->prepare('UPDATE items SET item_code = :c WHERE id = :id')->execute(['c' => $code, 'id' => $id]);

            $piecesCreated = 0;
            if ($openingQty > 0 && $openingGross > 0) {
                $purityId = !empty($data['opening_purity_id'])
                    ? (int) $data['opening_purity_id']
                    : (!empty($insertData['default_purity_id']) ? (int) $insertData['default_purity_id'] : null);

                if (!$purityId) {
                    $pStmt = $this->pdo->prepare('SELECT id FROM purities WHERE metal_type_id = :m ORDER BY sort_order ASC, id ASC LIMIT 1');
                    $pStmt->execute(['m' => $insertData['metal_type_id']]);
                    $purityId = (int) $pStmt->fetchColumn();
                }
                if (!$purityId) {
                    throw new \RuntimeException('Select a purity for opening stock');
                }

                $stoneWeight = (float) ($data['opening_stone_weight'] ?? 0);
                $netWeight = WeightCalculator::netWeight($openingGross, $stoneWeight, 0);
                $purchaseRate = (float) ($data['opening_purchase_rate'] ?? 0);
                $purchaseCost = isset($data['opening_purchase_cost']) && $data['opening_purchase_cost'] !== '' && $data['opening_purchase_cost'] !== null
                    ? (float) $data['opening_purchase_cost']
                    : round($netWeight * $purchaseRate, 2);
                $sellingRate = isset($data['opening_selling_rate']) && $data['opening_selling_rate'] !== '' && $data['opening_selling_rate'] !== null
                    ? (float) $data['opening_selling_rate']
                    : null;
                $sellingPrice = isset($data['opening_selling_price']) && $data['opening_selling_price'] !== '' && $data['opening_selling_price'] !== null
                    ? (float) $data['opening_selling_price']
                    : null;
                $stoneCharges = (float) ($data['opening_stone_charges'] ?? 0);
                $customBarcode = trim((string) ($data['opening_barcode'] ?? ''));
                $huid = trim((string) ($data['opening_huid'] ?? ''));
                $branchId = (int) ($claims['branch_id'] ?? 1);

                for ($i = 0; $i < $openingQty; $i++) {
                    $this->pdo->prepare(
                        'INSERT INTO item_pieces (item_id, branch_id, barcode, huid, purity_id, gross_weight, stone_weight, other_weight, net_weight,
                         stone_charges, purchase_cost, purchase_rate, selling_rate, selling_price, source_type, bucket, status)
                         VALUES (:item, :branch, :barcode, :huid, :purity, :gross, :stone, 0, :net, :sc, :cost, :pr, :sr, :sp, \'purchased\', \'finished_goods\', \'in_stock\')'
                    )->execute([
                        'item' => $id,
                        'branch' => $branchId,
                        'barcode' => 'TMP-' . uniqid() . '-' . $i,
                        'huid' => ($openingQty === 1 && $huid !== '') ? $huid : null,
                        'purity' => $purityId,
                        'gross' => $openingGross,
                        'stone' => $stoneWeight,
                        'net' => $netWeight,
                        'sc' => $stoneCharges,
                        'cost' => $purchaseCost,
                        'pr' => $purchaseRate,
                        'sr' => $sellingRate,
                        'sp' => $sellingPrice,
                    ]);
                    $pieceId = (int) $this->pdo->lastInsertId();

                    if ($customBarcode !== '') {
                        $barcode = $openingQty === 1 ? $customBarcode : ($customBarcode . '-' . ($i + 1));
                    } else {
                        $barcode = $code . '-' . str_pad((string) $pieceId, 6, '0', STR_PAD_LEFT);
                    }
                    $this->pdo->prepare('UPDATE item_pieces SET barcode = :b WHERE id = :id')->execute(['b' => $barcode, 'id' => $pieceId]);

                    $this->pdo->prepare(
                        'INSERT INTO piece_movements (piece_id, movement_type, from_status, to_status, from_bucket, to_bucket, remarks, created_by)
                         VALUES (:pid, \'purchased_in\', NULL, \'in_stock\', NULL, \'finished_goods\', \'Opening stock on item creation\', :actor)'
                    )->execute(['pid' => $pieceId, 'actor' => $claims['sub']]);
                    $piecesCreated++;
                }
            }

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error($e->getMessage(), 422);
        }

        $stmt = $this->pdo->prepare('SELECT * FROM items WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $item = $stmt->fetch();
        $item['pieces_created'] = $piecesCreated;
        Response::json($item, 201);
    }

    public function update(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'catalog.manage_items');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];

        $columns = ['name', 'category_id', 'metal_type_id', 'default_purity_id', 'making_charge_method',
            'making_charge_value', 'wastage_percent', 'nominal_gross_weight', 'tax_code_id', 'supplier_id',
            'image_path', 'is_manufactured', 'is_active'];
        $updateData = array_intersect_key($data, array_flip($columns));
        foreach (['default_purity_id', 'nominal_gross_weight', 'tax_code_id', 'supplier_id', 'image_path'] as $nullable) {
            if (array_key_exists($nullable, $updateData) && $updateData[$nullable] === '') {
                $updateData[$nullable] = null;
            }
        }
        if (empty($updateData)) {
            Response::error('No valid fields to update', 422);
        }
        $sets = implode(',', array_map(fn($c) => "{$c} = :{$c}", array_keys($updateData)));
        $updateData['id'] = $id;
        $this->pdo->prepare("UPDATE items SET {$sets} WHERE id = :id")->execute($updateData);

        $stmt = $this->pdo->prepare('SELECT * FROM items WHERE id = :id');
        $stmt->execute(['id' => $id]);
        Response::json($stmt->fetch());
    }

    public function destroy(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'catalog.manage_items');
        $this->pdo->prepare('UPDATE items SET is_active = 0 WHERE id = :id')->execute(['id' => $id]);
        Response::json(['success' => true]);
    }
}
