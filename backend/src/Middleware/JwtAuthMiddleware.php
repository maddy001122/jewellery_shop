<?php

namespace App\Middleware;

use App\Helpers\JwtHelper;
use App\Helpers\Response;

class JwtAuthMiddleware
{
    public static function authenticate(): array
    {
        $header = $_SERVER['HTTP_AUTHORIZATION'] ?? '';
        if (!preg_match('/^Bearer\s+(.+)$/i', $header, $m)) {
            Response::error('Unauthorized', 401);
        }
        try {
            return JwtHelper::verify($m[1]);
        } catch (\Throwable $e) {
            Response::error('Invalid or expired token', 401);
        }
    }
}
