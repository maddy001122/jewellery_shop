<?php

namespace App\Helpers;

use Firebase\JWT\JWT;
use Firebase\JWT\Key;

class JwtHelper
{
    public static function issue(array $claims): string
    {
        $config = require __DIR__ . '/../../config/config.php';
        $now = time();
        $payload = array_merge($claims, [
            'iss' => 'jewellery-pos',
            'iat' => $now,
            'exp' => $now + ($config['jwt']['ttl_hours'] * 3600),
        ]);
        return JWT::encode($payload, $config['jwt']['secret'], 'HS256');
    }

    public static function verify(string $token): array
    {
        $config = require __DIR__ . '/../../config/config.php';
        $decoded = JWT::decode($token, new Key($config['jwt']['secret'], 'HS256'));
        return (array) $decoded;
    }
}
