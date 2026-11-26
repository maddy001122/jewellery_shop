<?php

use Dotenv\Dotenv;

$envDir = dirname(__DIR__);
if (file_exists($envDir . '/.env')) {
    Dotenv::createImmutable($envDir)->safeLoad();
}

return [
    'app' => [
        'name' => $_ENV['APP_NAME'] ?? 'Jewellery POS',
        'timezone' => $_ENV['APP_TIMEZONE'] ?? 'Asia/Kolkata',
    ],
    'db' => [
        'host' => $_ENV['DB_HOST'] ?? '127.0.0.1',
        'port' => $_ENV['DB_PORT'] ?? '3306',
        'database' => $_ENV['DB_DATABASE'] ?? 'jewellery_pos',
        'username' => $_ENV['DB_USERNAME'] ?? 'root',
        'password' => $_ENV['DB_PASSWORD'] ?? '',
    ],
    'jwt' => [
        'secret' => $_ENV['JWT_SECRET'] ?? 'insecure_default_change_me',
        'ttl_hours' => (int) ($_ENV['JWT_TTL_HOURS'] ?? 12),
    ],
    'cors' => [
        'allowed_origins' => array_filter(array_map('trim', explode(',', $_ENV['CORS_ALLOWED_ORIGINS'] ?? ''))),
    ],
    'bullion' => [
        'url' => $_ENV['BULLION_API_URL'] ?? 'https://api.dharun.dev/v1/bullion',
        'timeout_seconds' => (int) ($_ENV['BULLION_API_TIMEOUT_SECONDS'] ?? 6),
    ],
];
