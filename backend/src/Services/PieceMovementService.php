<?php

namespace App\Services;

use PDO;
use RuntimeException;

/**
 * The ONLY code path allowed to change item_pieces.status/bucket. Every
 * transition is row-locked and logged to piece_movements. Legal
 * from-status -> to-status pairs are whitelisted below, so e.g. selling an
 * already-sold piece (double deduction) is structurally impossible: it
 * throws instead of silently re-deducting.
 *
 * Must be called inside the caller's own transaction (does not begin/commit).
 */
class PieceMovementService
{
    private const ALLOWED_TRANSITIONS = [
        // 'from_status' => ['to_status', ...]
        'in_stock' => ['sold', 'reserved', 'in_repair', 'scrapped', 'returned'],
        'reserved' => ['sold', 'in_stock'],
        'sold' => ['in_stock'], // sales return only
        'in_repair' => ['in_stock', 'scrapped'],
        'returned' => ['in_stock', 'scrapped'],
    ];

    public function __construct(private PDO $pdo) {}

    public function transition(
        int $pieceId,
        string $toStatus,
        string $toBucket,
        string $movementType,
        ?string $referenceTable = null,
        ?int $referenceId = null,
        ?int $actorId = null,
        ?string $remarks = null
    ): array {
        $stmt = $this->pdo->prepare('SELECT * FROM item_pieces WHERE id = :id FOR UPDATE');
        $stmt->execute(['id' => $pieceId]);
        $piece = $stmt->fetch();
        if (!$piece) {
            throw new RuntimeException("Piece #{$pieceId} not found");
        }

        $fromStatus = $piece['status'];
        $allowed = self::ALLOWED_TRANSITIONS[$fromStatus] ?? [];
        if (!in_array($toStatus, $allowed, true)) {
            throw new RuntimeException("Illegal stock transition for piece #{$pieceId}: {$fromStatus} -> {$toStatus} (likely a duplicate action, e.g. selling an already-sold piece)");
        }

        $this->pdo->prepare('UPDATE item_pieces SET status = :s, bucket = :b WHERE id = :id')
            ->execute(['s' => $toStatus, 'b' => $toBucket, 'id' => $pieceId]);

        $this->pdo->prepare(
            'INSERT INTO piece_movements (piece_id, movement_type, from_status, to_status, from_bucket, to_bucket, reference_table, reference_id, remarks, created_by)
             VALUES (:piece_id, :movement_type, :from_status, :to_status, :from_bucket, :to_bucket, :reference_table, :reference_id, :remarks, :actor)'
        )->execute([
            'piece_id' => $pieceId,
            'movement_type' => $movementType,
            'from_status' => $fromStatus,
            'to_status' => $toStatus,
            'from_bucket' => $piece['bucket'],
            'to_bucket' => $toBucket,
            'reference_table' => $referenceTable,
            'reference_id' => $referenceId,
            'remarks' => $remarks,
            'actor' => $actorId,
        ]);

        return array_merge($piece, ['status' => $toStatus, 'bucket' => $toBucket]);
    }
}
