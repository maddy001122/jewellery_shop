<?php

namespace App\Controllers;

use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use PDO;

/** Product/style master. Physical stock lives on item_pieces (see ItemPieceController) — never weight/qty here. */
class ItemController
{
    public function __construct(private PDO $pdo) {}

    public function index(): void
    {
        JwtAuthMiddleware::authenticate();
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $limit = max(1, (int) ($_GET['limit'] ?? 20));
        $search = $_GET['search'] ?? null;
        $categoryId = $_GET['category_id'] ?? null;

        $where = [];
        $params = [];
        if ($search) { $where[] = '(i.name LIKE :s1 OR i.item_code LIKE :s2)'; $params['s1'] = $params['s2'] = "%{$search}%"; }
        if ($categoryId) { $where[] = 'i.category_id = :cat'; $params['cat'] = $categoryId; }
        $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM items i {$whereSql}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $offset = ($page - 1) * $limit;
        $sql = "SELECT i.*, c.name AS category_name, mt.name AS metal_type_name,
                       (SELECT COUNT(*) FROM item_pieces ip WHERE ip.item_id = i.id AND ip.status = 'in_stock') AS pieces_in_stock,
                       (SELECT COALESCE(SUM(ip.net_weight),0) FROM item_pieces ip WHERE ip.item_id = i.id AND ip.status = 'in_stock') AS net_weight_in_stock
                FROM items i
                JOIN categories c ON c.id = i.category_id
                JOIN metal_types mt ON mt.id = i.metal_type_id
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
        $insertData['item_code'] = 'TMP';

        $cols = array_keys($insertData);
        $sql = 'INSERT INTO items (' . implode(',', $cols) . ') VALUES (' . implode(',', array_map(fn($c) => ":{$c}", $cols)) . ')';
        $this->pdo->prepare($sql)->execute($insertData);
        $id = (int) $this->pdo->lastInsertId();

        $code = 'ITM' . str_pad((string) $id, 5, '0', STR_PAD_LEFT);
        $this->pdo->prepare('UPDATE items SET item_code = :c WHERE id = :id')->execute(['c' => $code, 'id' => $id]);

        $stmt = $this->pdo->prepare('SELECT * FROM items WHERE id = :id');
        $stmt->execute(['id' => $id]);
        Response::json($stmt->fetch(), 201);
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
