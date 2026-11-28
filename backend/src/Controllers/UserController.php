<?php

namespace App\Controllers;

use App\Helpers\Paginator;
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
        $search = trim((string) ($_GET['search'] ?? ''));
        $roleId = $_GET['role_id'] ?? null;

        $where = [];
        $params = [];
        if ($roleId) {
            $where[] = 'u.role_id = :rid';
            $params['rid'] = $roleId;
        }
        if ($search !== '') {
            $where[] = '(u.name LIKE :s1 OR u.email LIKE :s2 OR u.phone LIKE :s3 OR r.name LIKE :s4)';
            $params['s1'] = $params['s2'] = $params['s3'] = $params['s4'] = "%{$search}%";
        }
        $whereSql = $where ? ('WHERE ' . implode(' AND ', $where)) : '';
        $joins = 'FROM users u JOIN roles r ON r.id = u.role_id';

        Response::json(Paginator::paginate(
            $this->pdo,
            "SELECT COUNT(*) {$joins} {$whereSql}",
            "SELECT u.id, u.name, u.email, u.phone, u.is_active, u.preferred_language, u.preferred_theme, r.name AS role_name, r.id AS role_id, u.branch_id
             {$joins} {$whereSql} ORDER BY u.id DESC",
            $params,
            10
        ));
    }

    public function store(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'users.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $email = trim((string) ($data['email'] ?? ''));
        $phone = trim((string) ($data['phone'] ?? ''));
        if (!\App\Helpers\Validator::isValidEmail($email) || $email === '') {
            Response::error('Please enter a valid email address', 422);
        }
        if ($phone !== '' && !\App\Helpers\Validator::isValidPhone($phone)) {
            Response::error('Phone number must be a valid 10-digit mobile number', 422);
        }
        $this->pdo->prepare('INSERT INTO users (branch_id, role_id, name, email, phone, password_hash) VALUES (:b, :r, :n, :e, :p, :h)')
            ->execute([
                'b' => $data['branch_id'] ?? null, 'r' => $data['role_id'], 'n' => trim((string) $data['name']), 'e' => $email,
                'p' => $phone !== '' ? preg_replace('/\D/', '', $phone) : null, 'h' => password_hash($data['password'], PASSWORD_BCRYPT),
            ]);
        $newId = (int) $this->pdo->lastInsertId();
        AuditLogService::record($this->pdo, (int) $claims['sub'], $claims['branch_id'] ?? null, 'user.create', 'users', $newId, ['email' => $email, 'role_id' => $data['role_id']]);
        Response::json(['id' => $newId], 201);
    }

    public function update(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'users.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        if (array_key_exists('email', $data)) {
            $email = trim((string) $data['email']);
            if ($email === '' || !\App\Helpers\Validator::isValidEmail($email)) {
                Response::error('Please enter a valid email address', 422);
            }
            $data['email'] = $email;
        }
        if (array_key_exists('phone', $data)) {
            $phone = trim((string) ($data['phone'] ?? ''));
            if ($phone !== '' && !\App\Helpers\Validator::isValidPhone($phone)) {
                Response::error('Phone number must be a valid 10-digit mobile number', 422);
            }
            $data['phone'] = $phone !== '' ? preg_replace('/\D/', '', $phone) : null;
        }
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

    public function destroy(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'users.manage');
        if ((int) $id === (int) $claims['sub']) {
            Response::error('You cannot delete your own active user account.', 422);
        }
        if ((int) $id === 1) {
            Response::error('The primary system administrator account cannot be deleted.', 422);
        }
        try {
            $this->pdo->prepare('DELETE FROM users WHERE id = :id')->execute(['id' => $id]);
            AuditLogService::record($this->pdo, (int) $claims['sub'], $claims['branch_id'] ?? null, 'user.delete', 'users', (int) $id, []);
            Response::json(['success' => true]);
        } catch (\PDOException $e) {
            Response::error('Cannot delete user with existing showroom activity logs or invoices; mark Inactive instead.', 422);
        }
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
