<?php

namespace App\Services;

use PDO;

/** One call = one audit_logs row. Never update/delete an existing row — this is an append-only trail. */
class AuditLogService
{
    public static function record(PDO $pdo, ?int $userId, ?int $branchId, string $action, ?string $entityTable = null, ?int $entityId = null, array $details = []): void
    {
        $pdo->prepare(
            'INSERT INTO audit_logs (user_id, branch_id, action, entity_table, entity_id, details, ip_address) VALUES (:u, :b, :a, :et, :ei, :d, :ip)'
        )->execute([
            'u' => $userId,
            'b' => $branchId,
            'a' => $action,
            'et' => $entityTable,
            'ei' => $entityId,
            'd' => !empty($details) ? json_encode($details) : null,
            'ip' => $_SERVER['REMOTE_ADDR'] ?? null,
        ]);
    }
}
