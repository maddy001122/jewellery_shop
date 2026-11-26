<?php

namespace App\Models;

use PDO;

class UserModel
{
    public function __construct(private PDO $pdo) {}

    public function findByEmail(string $email): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM users WHERE email = :email AND is_active = 1');
        $stmt->execute(['email' => $email]);
        return $stmt->fetch() ?: null;
    }

    public function findById(int $id): ?array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM users WHERE id = :id');
        $stmt->execute(['id' => $id]);
        return $stmt->fetch() ?: null;
    }

    /** Effective permission codes = role defaults, with per-user allow/deny overrides applied. */
    public function effectivePermissions(int $userId, int $roleId): array
    {
        $stmt = $this->pdo->prepare(
            'SELECT p.code FROM role_permissions rp JOIN permissions p ON p.id = rp.permission_id WHERE rp.role_id = :role_id'
        );
        $stmt->execute(['role_id' => $roleId]);
        $codes = array_column($stmt->fetchAll(), 'code');

        $stmt = $this->pdo->prepare(
            'SELECT p.code, up.effect FROM user_permissions up JOIN permissions p ON p.id = up.permission_id WHERE up.user_id = :user_id'
        );
        $stmt->execute(['user_id' => $userId]);
        foreach ($stmt->fetchAll() as $override) {
            if ($override['effect'] === 'allow' && !in_array($override['code'], $codes, true)) {
                $codes[] = $override['code'];
            } elseif ($override['effect'] === 'deny') {
                $codes = array_values(array_diff($codes, [$override['code']]));
            }
        }
        return $codes;
    }
}
