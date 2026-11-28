<?php

namespace App\Controllers;

use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use PDO;

/**
 * Barcode Management screen support: summary counts, mark-printed tracking,
 * and a safety net for any piece whose barcode never finalized past its
 * insert-time placeholder. The barcode itself is always minted at piece
 * creation (ItemPieceController::store) — nothing here generates a NEW
 * barcode for an existing piece, since that would break a label already
 * stuck on a physical item.
 */
class BarcodeLabelController
{
    public function __construct(private PDO $pdo) {}

    private function resolveBranchId(array $claims): int
    {
        $requested = $_GET['branch_id'] ?? null;
        if ($requested !== null && PermissionMiddleware::has($claims, 'branches.switch_context')) {
            return (int) $requested;
        }
        return (int) ($claims['branch_id'] ?? 0);
    }

    public function summary(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        $branchId = $this->resolveBranchId($claims);

        $totals = $this->pdo->prepare(
            'SELECT COUNT(*) AS total_pieces,
                    SUM(CASE WHEN label_printed_at IS NOT NULL THEN 1 ELSE 0 END) AS printed_count,
                    SUM(CASE WHEN label_printed_at IS NULL THEN 1 ELSE 0 END) AS not_printed_count
             FROM item_pieces WHERE branch_id = :b'
        );
        $totals->execute(['b' => $branchId]);
        $row = $totals->fetch() ?: ['total_pieces' => 0, 'printed_count' => 0, 'not_printed_count' => 0];

        $stuck = $this->pdo->prepare(
            "SELECT COUNT(*) FROM item_pieces WHERE branch_id = :b AND barcode LIKE 'TMP-%'"
        );
        $stuck->execute(['b' => $branchId]);

        $noStock = $this->pdo->prepare(
            'SELECT i.id, i.name, i.item_code, c.name AS category_name
             FROM items i
             JOIN categories c ON c.id = i.category_id
             LEFT JOIN item_pieces ip ON ip.item_id = i.id AND ip.branch_id = :b
             WHERE i.is_active = 1
             GROUP BY i.id, i.name, i.item_code, c.name
             HAVING COUNT(ip.id) = 0
             ORDER BY i.name'
        );
        $noStock->execute(['b' => $branchId]);

        Response::json([
            'total_pieces' => (int) $row['total_pieces'],
            'printed_count' => (int) $row['printed_count'],
            'not_printed_count' => (int) $row['not_printed_count'],
            'stuck_barcode_count' => (int) $stuck->fetchColumn(),
            'items_without_stock' => $noStock->fetchAll(),
        ]);
    }

    /** Call after a label print actually completes — not before — so "Printed" reflects reality, not intent. */
    public function markPrinted(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'inventory.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $pieceIds = array_values(array_filter(array_map('intval', $data['piece_ids'] ?? [])));
        if (empty($pieceIds)) {
            Response::error('No pieces specified', 422);
        }

        $placeholders = implode(',', array_fill(0, count($pieceIds), '?'));
        $stmt = $this->pdo->prepare(
            "UPDATE item_pieces SET label_printed_at = NOW(), label_print_count = label_print_count + 1 WHERE id IN ({$placeholders})"
        );
        $stmt->execute($pieceIds);

        Response::json(['success' => true, 'updated' => $stmt->rowCount()]);
    }

    /**
     * Safety net only: regenerates a barcode for a piece that somehow still carries its
     * insert-time 'TMP-...' placeholder (should never happen in normal operation — store()
     * always finalizes it in the same transaction). Never touches a piece with a real barcode.
     */
    public function regenerateStuck(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'inventory.manage');
        $branchId = $this->resolveBranchId($claims);

        $stmt = $this->pdo->prepare(
            "SELECT ip.id, i.item_code FROM item_pieces ip JOIN items i ON i.id = ip.item_id
             WHERE ip.branch_id = :b AND ip.barcode LIKE 'TMP-%'"
        );
        $stmt->execute(['b' => $branchId]);
        $stuck = $stmt->fetchAll();

        $fixed = 0;
        foreach ($stuck as $row) {
            $barcode = $row['item_code'] . '-' . str_pad((string) $row['id'], 6, '0', STR_PAD_LEFT);
            try {
                $this->pdo->prepare('UPDATE item_pieces SET barcode = :b WHERE id = :id')->execute(['b' => $barcode, 'id' => $row['id']]);
                $fixed++;
            } catch (\Throwable $e) {
                // Barcode collision on the deterministic fallback — leave it stuck rather than guess further.
            }
        }

        Response::json(['success' => true, 'fixed' => $fixed, 'found' => count($stuck)]);
    }
}
