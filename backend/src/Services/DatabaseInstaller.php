<?php

namespace App\Services;

use PDO;

/**
 * Idempotent MySQL 8 / MariaDB schema, seed, and column-migration installer.
 * Useful on managed hosts (e.g. EthioDeploy) where the web SQL Editor may be blocked
 * while the app container itself has direct access to the internal MySQL service.
 */
class DatabaseInstaller
{
    public static function isInitialized(PDO $pdo): bool
    {
        $stmt = $pdo->query("SHOW TABLES LIKE 'users'");
        return (bool) $stmt->fetchColumn();
    }

    public static function ensureInstalled(PDO $pdo): array
    {
        $dbDir = dirname(__DIR__, 2) . '/database';
        $installedSchema = false;

        if (!self::isInitialized($pdo)) {
            self::runSqlFile($pdo, $dbDir . '/schema.sql');
            self::runSqlFile($pdo, $dbDir . '/seed.sql');
            $installedSchema = true;
        }

        // Apply migrations safely using INFORMATION_SCHEMA checks (works on both MySQL 8 and MariaDB)
        $migrationsApplied = self::applyMigrations($pdo);

        return [
            'initialized' => true,
            'fresh_schema_installed' => $installedSchema,
            'migrations_applied' => $migrationsApplied,
        ];
    }

    private static function applyMigrations(PDO $pdo): array
    {
        $applied = [];

        // 001: item_pieces & purchase_items rate/barcode tracking
        if (self::addColumnIfMissing($pdo, 'item_pieces', 'purchase_rate', 'DECIMAL(12,4) NOT NULL DEFAULT 0 AFTER purchase_cost')) {
            $applied[] = 'item_pieces.purchase_rate';
        }
        if (self::addColumnIfMissing($pdo, 'item_pieces', 'selling_rate', 'DECIMAL(12,4) NULL AFTER purchase_rate')) {
            $applied[] = 'item_pieces.selling_rate';
        }
        if (self::addColumnIfMissing($pdo, 'item_pieces', 'selling_price', 'DECIMAL(15,2) NULL AFTER selling_rate')) {
            $applied[] = 'item_pieces.selling_price';
        }
        if (self::addColumnIfMissing($pdo, 'purchase_items', 'barcode_prefix', 'VARCHAR(40) NULL AFTER quantity')) {
            $applied[] = 'purchase_items.barcode_prefix';
        }
        if (self::addColumnIfMissing($pdo, 'purchase_items', 'selling_rate', 'DECIMAL(12,4) NULL AFTER rate_per_gram')) {
            $applied[] = 'purchase_items.selling_rate';
        }
        if (self::addColumnIfMissing($pdo, 'purchase_items', 'selling_price', 'DECIMAL(15,2) NULL AFTER selling_rate')) {
            $applied[] = 'purchase_items.selling_price';
        }

        // 002: old_gold_exchanges nullable customer_id & item_description
        $colStmt = $pdo->prepare(
            "SELECT IS_NULLABLE FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'old_gold_exchanges' AND COLUMN_NAME = 'customer_id'"
        );
        $colStmt->execute();
        if ($colStmt->fetchColumn() === 'NO') {
            $pdo->exec('ALTER TABLE old_gold_exchanges MODIFY COLUMN customer_id INT NULL');
            $applied[] = 'old_gold_exchanges.customer_id_nullable';
        }
        if (self::addColumnIfMissing($pdo, 'old_gold_exchanges', 'item_description', 'VARCHAR(200) NULL AFTER metal_type_id')) {
            $applied[] = 'old_gold_exchanges.item_description';
        }

        // 003: barcode label tracking
        if (self::addColumnIfMissing($pdo, 'item_pieces', 'label_printed_at', 'DATETIME NULL AFTER updated_at')) {
            $applied[] = 'item_pieces.label_printed_at';
        }
        if (self::addColumnIfMissing($pdo, 'item_pieces', 'label_print_count', 'INT NOT NULL DEFAULT 0 AFTER label_printed_at')) {
            $applied[] = 'item_pieces.label_print_count';
        }

        return $applied;
    }

    private static function addColumnIfMissing(PDO $pdo, string $table, string $column, string $definition): bool
    {
        $stmt = $pdo->prepare(
            'SELECT COUNT(*) FROM INFORMATION_SCHEMA.COLUMNS
             WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = :t AND COLUMN_NAME = :c'
        );
        $stmt->execute(['t' => $table, 'c' => $column]);
        if ((int) $stmt->fetchColumn() > 0) {
            return false;
        }
        $pdo->exec("ALTER TABLE {$table} ADD COLUMN {$column} {$definition}");
        return true;
    }

    private static function runSqlFile(PDO $pdo, string $path): void
    {
        if (!file_exists($path)) {
            throw new \RuntimeException("SQL file not found: {$path}");
        }
        $sql = (string) file_get_contents($path);
        $lines = explode("\n", str_replace(["\r\n", "\r"], "\n", $sql));
        $cleanLines = [];
        foreach ($lines as $line) {
            $trimmed = ltrim($line);
            if (str_starts_with($trimmed, '--') || str_starts_with($trimmed, '#')) {
                continue;
            }
            $cleanLines[] = $line;
        }
        $cleanSql = implode("\n", $cleanLines);

        foreach (self::splitStatements($cleanSql) as $stmt) {
            $stmt = trim($stmt);
            if ($stmt !== '') {
                $pdo->exec($stmt);
            }
        }
    }

    private static function splitStatements(string $sql): array
    {
        $statements = [];
        $buf = '';
        $inSingle = false;
        $inDouble = false;
        $len = strlen($sql);

        for ($i = 0; $i < $len; $i++) {
            $ch = $sql[$i];
            $prev = $i > 0 ? $sql[$i - 1] : '';

            if ($ch === "'" && !$inDouble && $prev !== '\\') {
                $inSingle = !$inSingle;
            } elseif ($ch === '"' && !$inSingle && $prev !== '\\') {
                $inDouble = !$inDouble;
            }

            if ($ch === ';' && !$inSingle && !$inDouble) {
                $statements[] = $buf;
                $buf = '';
            } else {
                $buf .= $ch;
            }
        }
        if (trim($buf) !== '') {
            $statements[] = $buf;
        }
        return $statements;
    }
}
