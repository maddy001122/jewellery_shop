<?php

use Dotenv\Dotenv;

$envDir = dirname(__DIR__);
if (file_exists($envDir . '/.env')) {
    Dotenv::createImmutable($envDir)->safeLoad();
}

$env = static function (string $key, ?string $default = null): ?string {
    if (array_key_exists($key, $_ENV) && $_ENV[$key] !== '') {
        return (string) $_ENV[$key];
    }
    if (array_key_exists($key, $_SERVER) && $_SERVER[$key] !== '') {
        return (string) $_SERVER[$key];
    }
    $val = getenv($key);
    return ($val !== false && $val !== '') ? (string) $val : $default;
};

return [
    'app' => [
        'name' => $env('APP_NAME', 'Jewellery POS'),
        'timezone' => $env('APP_TIMEZONE', 'Asia/Kolkata'),
    ],
    'db' => [
        'host' => $env('DB_HOST', '127.0.0.1'),
        'port' => $env('DB_PORT', '3306'),
        'database' => $env('DB_DATABASE', 'jewellery_pos'),
        'username' => $env('DB_USERNAME', 'root'),
        'password' => $env('DB_PASSWORD', ''),
    ],
    'jwt' => [
        'secret' => $env('JWT_SECRET', 'insecure_default_change_me'),
        'ttl_hours' => (int) $env('JWT_TTL_HOURS', '12'),
    ],
    'cors' => [
        'allowed_origins' => array_filter(array_map('trim', explode(',', (string) $env('CORS_ALLOWED_ORIGINS', '')))),
    ],
    'bullion' => [
        'url' => $env('BULLION_API_URL', 'https://api.dharun.dev/v1/bullion'),
        'timeout_seconds' => (int) $env('BULLION_API_TIMEOUT_SECONDS', '6'),
    ],
];
