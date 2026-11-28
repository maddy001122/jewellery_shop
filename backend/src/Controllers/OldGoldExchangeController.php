<?php

namespace App\Controllers;

use App\Helpers\Paginator;
use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Services\OldGoldExchangeService;
use PDO;

class OldGoldExchangeController
{
    public function __construct(private PDO $pdo, private OldGoldExchangeService $service) {}

    public function index(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        $branchId = $_GET['branch_id'] ?? $claims['branch_id'];
        $status = $_GET['status'] ?? null;
        $search = trim((string) ($_GET['search'] ?? ''));

        $where = ['oge.branch_id = :b'];
        $params = ['b' => $branchId];
        if ($status && $status !== 'all') {
            $where[] = 'oge.status = :s';
            $params['s'] = $status;
        }
        if ($search !== '') {
            $where[] = '(oge.exchange_no LIKE :s1 OR oge.item_description LIKE :s2 OR c.name LIKE :s3 OR c.mobile LIKE :s4 OR mt.name LIKE :s5)';
            $params['s1'] = $params['s2'] = $params['s3'] = $params['s4'] = $params['s5'] = "%{$search}%";
        }
        $whereSql = 'WHERE ' . implode(' AND ', $where);
        $joins = 'FROM old_gold_exchanges oge LEFT JOIN customers c ON c.id = oge.customer_id LEFT JOIN metal_types mt ON mt.id = oge.metal_type_id';

        Response::json(Paginator::paginate(
            $this->pdo,
            "SELECT COUNT(*) {$joins} {$whereSql}",
            "SELECT oge.*, c.name AS customer_name, c.mobile AS customer_mobile, mt.name AS metal_name {$joins} {$whereSql} ORDER BY oge.id DESC",
            $params,
            10
        ));
    }

    public function show(string $id): void
    {
        JwtAuthMiddleware::authenticate();
        $stmt = $this->pdo->prepare('SELECT * FROM old_gold_exchanges WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $row = $stmt->fetch();
        $row ? Response::json($row) : Response::error('Not found', 404);
    }

    public function store(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'old_gold.create');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $data['branch_id'] = $data['branch_id'] ?? $claims['branch_id'];
        try {
            Response::json($this->service->createExchange($data, (int) $claims['sub']), 201);
        } catch (\Throwable $e) {
            Response::error($e->getMessage(), 422);
        }
    }
}
