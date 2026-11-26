<?php

namespace App\Controllers;

use App\Helpers\JwtHelper;
use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Models\UserModel;
use PDO;

class AuthController
{
    private UserModel $users;

    public function __construct(private PDO $pdo)
    {
        $this->users = new UserModel($pdo);
    }

    public function login(): void
    {
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $email = trim($data['email'] ?? '');
        $password = (string) ($data['password'] ?? '');

        $user = $email !== '' ? $this->users->findByEmail($email) : null;
        $ok = $user !== null && password_verify($password, $user['password_hash']);

        $this->pdo->prepare('INSERT INTO login_log (user_id, email, success, ip_address) VALUES (:uid, :email, :success, :ip)')
            ->execute([
                'uid' => $user['id'] ?? null,
                'email' => $email,
                'success' => $ok ? 1 : 0,
                'ip' => $_SERVER['REMOTE_ADDR'] ?? null,
            ]);

        if (!$ok) {
            Response::error('Invalid email or password', 401);
        }

        $permissions = $this->users->effectivePermissions((int) $user['id'], (int) $user['role_id']);
        $token = JwtHelper::issue([
            'sub' => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'role_id' => $user['role_id'],
            'branch_id' => $user['branch_id'],
            'permissions' => $permissions,
        ]);

        Response::json([
            'token' => $token,
            'user' => [
                'id' => $user['id'],
                'name' => $user['name'],
                'email' => $user['email'],
                'branch_id' => $user['branch_id'],
                'preferred_language' => $user['preferred_language'],
                'preferred_theme' => $user['preferred_theme'],
                'permissions' => $permissions,
            ],
        ]);
    }

    public function me(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        $user = $this->users->findById((int) $claims['sub']);
        if (!$user) {
            Response::error('Not found', 404);
        }
        Response::json([
            'id' => $user['id'],
            'name' => $user['name'],
            'email' => $user['email'],
            'branch_id' => $user['branch_id'],
            'preferred_language' => $user['preferred_language'],
            'preferred_theme' => $user['preferred_theme'],
            'permissions' => $claims['permissions'] ?? [],
        ]);
    }
}
