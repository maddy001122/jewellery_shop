<?php

namespace App\Middleware;

use App\Helpers\Response;

class PermissionMiddleware
{
    public static function require(array $claims, string $permissionCode): void
    {
        $permissions = $claims['permissions'] ?? [];
        if (!in_array($permissionCode, $permissions, true)) {
            Response::error("Forbidden: missing permission '{$permissionCode}'", 403);
        }
    }

    public static function has(array $claims, string $permissionCode): bool
    {
        return in_array($permissionCode, $claims['permissions'] ?? [], true);
    }
}
