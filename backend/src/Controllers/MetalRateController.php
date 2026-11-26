<?php

namespace App\Controllers;

use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Services\MetalRateService;
use PDO;

class MetalRateController
{
    public function __construct(private PDO $pdo, private MetalRateService $service) {}

    public function index(): void
    {
        JwtAuthMiddleware::authenticate();
        Response::json($this->service->getAll());
    }

    public function refresh(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'rates.refresh');
        $force = isset($_GET['force']);
        Response::json($this->service->refresh($force));
    }

    public function setManual(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'rates.manual_override');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $this->service->setManualRate((int) $data['purity_id'], (float) $data['rate_per_gram'], (int) $claims['sub']);
        \App\Services\AuditLogService::record($this->pdo, (int) $claims['sub'], (int) $claims['branch_id'], 'metal_rate.manual_override', 'purities', (int) $data['purity_id'], ['rate_per_gram' => $data['rate_per_gram']]);
        Response::json($this->service->getAll());
    }

    public function setMode(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'rates.manual_override');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $this->service->setMode((int) $data['purity_id'], $data['mode'], (int) $claims['sub']);
        \App\Services\AuditLogService::record($this->pdo, (int) $claims['sub'], (int) $claims['branch_id'], 'metal_rate.set_mode', 'purities', (int) $data['purity_id'], ['mode' => $data['mode']]);
        Response::json($this->service->getAll());
    }

    public function history(): void
    {
        JwtAuthMiddleware::authenticate();
        $purityId = $_GET['purity_id'] ?? null;
        $days = (int) ($_GET['days'] ?? 30);
        $sql = 'SELECT * FROM metal_rate_history WHERE fetched_at >= DATE_SUB(NOW(), INTERVAL :days DAY)';
        $params = ['days' => $days];
        if ($purityId) { $sql .= ' AND purity_id = :p'; $params['p'] = $purityId; }
        $sql .= ' ORDER BY fetched_at DESC LIMIT 500';
        $stmt = $this->pdo->prepare($sql);
        $stmt->execute($params);
        Response::json($stmt->fetchAll());
    }
}
