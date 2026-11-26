<?php

namespace App\Services;

use PDO;

class SettingsService
{
    public static function get(PDO $pdo, string $key, ?string $default = null): ?string
    {
        $stmt = $pdo->prepare('SELECT setting_value FROM settings WHERE setting_key = :k');
        $stmt->execute(['k' => $key]);
        $value = $stmt->fetchColumn();
        return $value !== false ? $value : $default;
    }

    public static function getBool(PDO $pdo, string $key, bool $default = false): bool
    {
        $raw = self::get($pdo, $key, $default ? '1' : '0');
        return $raw === '1' || $raw === 'true';
    }

    public static function getFloat(PDO $pdo, string $key, float $default = 0.0): float
    {
        $raw = self::get($pdo, $key, (string) $default);
        return (float) $raw;
    }

    public static function set(PDO $pdo, string $key, string $value, ?int $userId = null): void
    {
        $pdo->prepare('INSERT INTO settings (setting_key, setting_value, updated_by) VALUES (:k, :v, :u)
            ON DUPLICATE KEY UPDATE setting_value = :v2, updated_by = :u2')
            ->execute(['k' => $key, 'v' => $value, 'u' => $userId, 'v2' => $value, 'u2' => $userId]);
    }
}
