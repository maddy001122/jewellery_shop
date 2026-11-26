<?php

namespace App\Controllers;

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
        $where = ['branch_id = :b'];
        $params = ['b' => $branchId];
        if ($status) { $where[] = 'status = :s'; $params['s'] = $status; }
        $stmt = $this->pdo->prepare('SELECT * FROM old_gold_exchanges WHERE ' . implode(' AND ', $where) . ' ORDER BY id DESC LIMIT 200');
        $stmt->execute($params);
        Response::json($stmt->fetchAll());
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
