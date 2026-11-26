<?php

namespace App\Services;

use PDO;

class InvoiceNumberService
{
    public function __construct(private PDO $pdo) {}

    /** Must be called inside the enclosing transaction — the row lock is what prevents duplicate numbers. */
    public function next(int $branchId, string $series = 'default'): string
    {
        $stmt = $this->pdo->prepare('SELECT * FROM invoice_sequences WHERE branch_id = :b AND series = :s FOR UPDATE');
        $stmt->execute(['b' => $branchId, 's' => $series]);
        $row = $stmt->fetch();

        if (!$row) {
            $branchStmt = $this->pdo->prepare('SELECT invoice_prefix FROM branches WHERE id = :id');
            $branchStmt->execute(['id' => $branchId]);
            $prefix = $branchStmt->fetchColumn() ?: 'INV';
            $this->pdo->prepare('INSERT INTO invoice_sequences (branch_id, series, prefix, current_number) VALUES (:b, :s, :p, 0)')
                ->execute(['b' => $branchId, 's' => $series, 'p' => $prefix]);
            $row = ['branch_id' => $branchId, 'series' => $series, 'prefix' => $prefix, 'current_number' => 0];
        }

        $next = (int) $row['current_number'] + 1;
        $this->pdo->prepare('UPDATE invoice_sequences SET current_number = :n WHERE branch_id = :b AND series = :s')
            ->execute(['n' => $next, 'b' => $branchId, 's' => $series]);

        return sprintf('%s%s-%06d', $row['prefix'], date('y'), $next);
    }
}
