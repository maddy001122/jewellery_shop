<?php

namespace App\Controllers;

use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use PDO;

class AuditLogController
{
    public function __construct(private PDO $pdo) {}

    public function index(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'audit.view');

        $page = max(1, (int) ($_GET['page'] ?? 1));
        $limit = max(1, min(200, (int) ($_GET['limit'] ?? 50)));
        $where = [];
        $params = [];
        if (!empty($_GET['action'])) { $where[] = 'al.action LIKE :action'; $params['action'] = "%{$_GET['action']}%"; }
        if (!empty($_GET['entity_table'])) { $where[] = 'al.entity_table = :et'; $params['et'] = $_GET['entity_table']; }
        if (!empty($_GET['user_id'])) { $where[] = 'al.user_id = :uid'; $params['uid'] = $_GET['user_id']; }
        if (!empty($_GET['date_from'])) { $where[] = 'DATE(al.created_at) >= :from'; $params['from'] = $_GET['date_from']; }
        if (!empty($_GET['date_to'])) { $where[] = 'DATE(al.created_at) <= :to'; $params['to'] = $_GET['date_to']; }
        $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';

        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM audit_logs al {$whereSql}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $offset = ($page - 1) * $limit;
        $stmt = $this->pdo->prepare(
            "SELECT al.*, u.name AS user_name FROM audit_logs al LEFT JOIN users u ON u.id = al.user_id
             {$whereSql} ORDER BY al.id DESC LIMIT {$limit} OFFSET {$offset}"
        );
        $stmt->execute($params);

        Response::json(['data' => $stmt->fetchAll(), 'total' => $total, 'page' => $page, 'limit' => $limit, 'total_pages' => (int) ceil($total / $limit)]);
    }

    public function actions(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'audit.view');
        $stmt = $this->pdo->query('SELECT DISTINCT action FROM audit_logs ORDER BY action');
        Response::json(array_column($stmt->fetchAll(), 'action'));
    }
}
