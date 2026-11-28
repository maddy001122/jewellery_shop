<?php

namespace App\Controllers;

use App\Helpers\Paginator;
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
        $days = max(1, min(3650, (int) ($_GET['days'] ?? 30)));
        $search = trim((string) ($_GET['search'] ?? ''));

        $where = ["mrh.fetched_at >= DATE_SUB(NOW(), INTERVAL {$days} DAY)"];
        $params = [];
        if ($purityId) {
            $where[] = 'mrh.purity_id = :p';
            $params['p'] = $purityId;
        }
        if ($search !== '') {
            $where[] = '(p.karat_label LIKE :s1 OR mt.name LIKE :s2 OR mrh.source LIKE :s3)';
            $params['s1'] = $params['s2'] = $params['s3'] = "%{$search}%";
        }
        $whereSql = 'WHERE ' . implode(' AND ', $where);
        $joins = 'FROM metal_rate_history mrh LEFT JOIN purities p ON p.id = mrh.purity_id LEFT JOIN metal_types mt ON mt.id = mrh.metal_type_id';

        Response::json(Paginator::paginate(
            $this->pdo,
            "SELECT COUNT(*) {$joins} {$whereSql}",
            "SELECT mrh.*, p.karat_label, mt.name AS metal_name {$joins} {$whereSql} ORDER BY mrh.fetched_at DESC, mrh.id DESC",
            $params,
            10
        ));
    }
}
