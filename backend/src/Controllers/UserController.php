<?php

namespace App\Controllers;

use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Models\UserModel;
use App\Services\AuditLogService;
use PDO;

class UserController
{
    private UserModel $userModel;

    public function __construct(private PDO $pdo)
    {
        $this->userModel = new UserModel($pdo);
    }

    public function index(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'users.manage');
        $stmt = $this->pdo->query(
            'SELECT u.id, u.name, u.email, u.phone, u.is_active, u.preferred_language, u.preferred_theme, r.name AS role_name, r.id AS role_id, u.branch_id
             FROM users u JOIN roles r ON r.id = u.role_id ORDER BY u.id'
        );
        Response::json($stmt->fetchAll());
    }

    public function store(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'users.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $this->pdo->prepare('INSERT INTO users (branch_id, role_id, name, email, phone, password_hash) VALUES (:b, :r, :n, :e, :p, :h)')
            ->execute([
                'b' => $data['branch_id'] ?? null, 'r' => $data['role_id'], 'n' => $data['name'], 'e' => $data['email'],
                'p' => $data['phone'] ?? null, 'h' => password_hash($data['password'], PASSWORD_BCRYPT),
            ]);
        $newId = (int) $this->pdo->lastInsertId();
        AuditLogService::record($this->pdo, (int) $claims['sub'], $claims['branch_id'] ?? null, 'user.create', 'users', $newId, ['email' => $data['email'], 'role_id' => $data['role_id']]);
        Response::json(['id' => $newId], 201);
    }

    public function update(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'users.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $sets = [];
        $params = ['id' => $id];
        foreach (['name', 'email', 'phone', 'role_id', 'branch_id', 'is_active', 'preferred_language', 'preferred_theme'] as $field) {
            if (array_key_exists($field, $data)) { $sets[] = "{$field} = :{$field}"; $params[$field] = $data[$field]; }
        }
        if (!empty($data['password'])) { $sets[] = 'password_hash = :ph'; $params['ph'] = password_hash($data['password'], PASSWORD_BCRYPT); }
        if ($sets) {
            $this->pdo->prepare('UPDATE users SET ' . implode(',', $sets) . ' WHERE id = :id')->execute($params);
        }
        Response::json(['success' => true]);
    }

    public function roles(): void
    {
        JwtAuthMiddleware::authenticate();
        Response::json($this->pdo->query('SELECT * FROM roles ORDER BY id')->fetchAll());
    }

    public function permissions(): void
    {
        JwtAuthMiddleware::authenticate();
        Response::json($this->pdo->query('SELECT * FROM permissions ORDER BY module, code')->fetchAll());
    }

    public function rolePermissions(string $roleId): void
    {
        JwtAuthMiddleware::authenticate();
        $stmt = $this->pdo->prepare('SELECT permission_id FROM role_permissions WHERE role_id = :r');
        $stmt->execute(['r' => $roleId]);
        Response::json(array_column($stmt->fetchAll(), 'permission_id'));
    }

    public function setRolePermissions(string $roleId): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'roles.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $this->pdo->beginTransaction();
        try {
            $this->pdo->prepare('DELETE FROM role_permissions WHERE role_id = :r')->execute(['r' => $roleId]);
            foreach (($data['permission_ids'] ?? []) as $pid) {
                $this->pdo->prepare('INSERT INTO role_permissions (role_id, permission_id) VALUES (:r, :p)')->execute(['r' => $roleId, 'p' => $pid]);
            }
            AuditLogService::record($this->pdo, (int) $claims['sub'], $claims['branch_id'] ?? null, 'role.set_permissions', 'roles', (int) $roleId, ['permission_ids' => $data['permission_ids'] ?? []]);
            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error($e->getMessage(), 422);
        }
        Response::json(['success' => true]);
    }
}
