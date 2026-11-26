<?php

namespace App\Services;

use PDO;
use RuntimeException;

/**
 * Single writer for bulk (non-serialized) metal buckets: raw_gold,
 * old_gold_unverified. Mirrors item_pieces' row-lock-then-audit pattern but
 * for a running weight balance instead of a status machine.
 */
class RawMetalLedgerService
{
    public function __construct(private PDO $pdo) {}

    public function applyMovement(
        int $branchId,
        int $metalTypeId,
        ?int $purityId,
        string $bucket,
        float $weightChange,
        string $movementType,
        ?string $referenceTable = null,
        ?int $referenceId = null,
        ?int $actorId = null,
        ?string $remarks = null
    ): float {
        $stmt = $this->pdo->prepare(
            'SELECT * FROM raw_metal_stock WHERE branch_id = :b AND metal_type_id = :m AND bucket = :bk
             AND (purity_id = :p1 OR (:p2 IS NULL AND purity_id IS NULL)) FOR UPDATE'
        );
        $stmt->execute(['b' => $branchId, 'm' => $metalTypeId, 'bk' => $bucket, 'p1' => $purityId, 'p2' => $purityId]);
        $row = $stmt->fetch();

        $currentWeight = $row ? (float) $row['weight_on_hand'] : 0.0;
        $weightAfter = round($currentWeight + $weightChange, 3);

        if ($weightAfter < 0 && !SettingsService::getBool($this->pdo, 'allow_negative_stock', false)) {
            throw new RuntimeException("Insufficient {$bucket} stock for metal #{$metalTypeId}: have {$currentWeight}g, tried to remove " . abs($weightChange) . 'g');
        }

        if ($row) {
            $this->pdo->prepare('UPDATE raw_metal_stock SET weight_on_hand = :w WHERE id = :id')
                ->execute(['w' => $weightAfter, 'id' => $row['id']]);
        } else {
            $this->pdo->prepare(
                'INSERT INTO raw_metal_stock (branch_id, metal_type_id, purity_id, bucket, weight_on_hand) VALUES (:b, :m, :p, :bk, :w)'
            )->execute(['b' => $branchId, 'm' => $metalTypeId, 'p' => $purityId, 'bk' => $bucket, 'w' => $weightAfter]);
        }

        $this->pdo->prepare(
            'INSERT INTO raw_metal_movements (branch_id, metal_type_id, purity_id, bucket, movement_type, weight_change, weight_after, reference_table, reference_id, remarks, created_by)
             VALUES (:b, :m, :p, :bk, :mt, :wc, :wa, :rt, :ri, :rm, :actor)'
        )->execute([
            'b' => $branchId, 'm' => $metalTypeId, 'p' => $purityId, 'bk' => $bucket,
            'mt' => $movementType, 'wc' => $weightChange, 'wa' => $weightAfter,
            'rt' => $referenceTable, 'ri' => $referenceId, 'rm' => $remarks, 'actor' => $actorId,
        ]);

        return $weightAfter;
    }

    public function currentWeight(int $branchId, int $metalTypeId, ?int $purityId, string $bucket): float
    {
        $stmt = $this->pdo->prepare(
            'SELECT weight_on_hand FROM raw_metal_stock WHERE branch_id = :b AND metal_type_id = :m AND bucket = :bk
             AND (purity_id = :p1 OR (:p2 IS NULL AND purity_id IS NULL))'
        );
        $stmt->execute(['b' => $branchId, 'm' => $metalTypeId, 'bk' => $bucket, 'p1' => $purityId, 'p2' => $purityId]);
        $v = $stmt->fetchColumn();
        return $v !== false ? (float) $v : 0.0;
    }
}
