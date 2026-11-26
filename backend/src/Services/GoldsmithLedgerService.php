<?php

namespace App\Services;

use PDO;

/**
 * Append-only "how much metal does this goldsmith currently owe back" ledger.
 * Balance is always the latest row's balance_after — never a mutable column.
 * Positive balance = goldsmith is holding shop metal they still owe back.
 */
class GoldsmithLedgerService
{
    public function __construct(private PDO $pdo) {}

    public function record(
        int $goldsmithId,
        int $metalTypeId,
        ?int $purityId,
        string $movementType,
        float $weightChange,
        ?string $referenceTable = null,
        ?int $referenceId = null,
        ?int $actorId = null
    ): float {
        // Lock the goldsmith row to serialize concurrent writers for this goldsmith.
        $this->pdo->prepare('SELECT id FROM goldsmiths WHERE id = :id FOR UPDATE')->execute(['id' => $goldsmithId]);

        $stmt = $this->pdo->prepare(
            'SELECT balance_after FROM goldsmith_metal_ledger WHERE goldsmith_id = :g AND metal_type_id = :m ORDER BY id DESC LIMIT 1'
        );
        $stmt->execute(['g' => $goldsmithId, 'm' => $metalTypeId]);
        $balanceBefore = (float) ($stmt->fetchColumn() ?: 0);
        $balanceAfter = round($balanceBefore + $weightChange, 3);

        $this->pdo->prepare(
            'INSERT INTO goldsmith_metal_ledger (goldsmith_id, metal_type_id, purity_id, movement_type, weight_change, balance_after, reference_table, reference_id, created_by)
             VALUES (:g, :m, :p, :mt, :wc, :ba, :rt, :ri, :actor)'
        )->execute([
            'g' => $goldsmithId, 'm' => $metalTypeId, 'p' => $purityId, 'mt' => $movementType,
            'wc' => $weightChange, 'ba' => $balanceAfter, 'rt' => $referenceTable, 'ri' => $referenceId, 'actor' => $actorId,
        ]);

        return $balanceAfter;
    }

    public function currentBalance(int $goldsmithId, int $metalTypeId): float
    {
        $stmt = $this->pdo->prepare(
            'SELECT balance_after FROM goldsmith_metal_ledger WHERE goldsmith_id = :g AND metal_type_id = :m ORDER BY id DESC LIMIT 1'
        );
        $stmt->execute(['g' => $goldsmithId, 'm' => $metalTypeId]);
        return (float) ($stmt->fetchColumn() ?: 0);
    }
}
