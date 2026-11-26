<?php

namespace App\Services;

use PDO;

class SupplierLedgerService
{
    public function __construct(private PDO $pdo) {}

    public function record(int $supplierId, string $type, float $amount, ?int $purchaseId = null, ?string $notes = null, ?int $actorId = null): float
    {
        $this->pdo->prepare('SELECT id FROM suppliers WHERE id = :id FOR UPDATE')->execute(['id' => $supplierId]);

        $stmt = $this->pdo->prepare('SELECT balance_after FROM supplier_ledger WHERE supplier_id = :s ORDER BY id DESC LIMIT 1');
        $stmt->execute(['s' => $supplierId]);
        $balanceBefore = (float) ($stmt->fetchColumn() ?: 0);

        $signed = in_array($type, ['payment_made', 'purchase_return'], true) ? -abs($amount) : abs($amount);
        $balanceAfter = round($balanceBefore + $signed, 2);

        $this->pdo->prepare(
            'INSERT INTO supplier_ledger (supplier_id, transaction_type, amount, balance_after, purchase_id, notes, created_by)
             VALUES (:s, :t, :a, :ba, :p, :n, :actor)'
        )->execute(['s' => $supplierId, 't' => $type, 'a' => $signed, 'ba' => $balanceAfter, 'p' => $purchaseId, 'n' => $notes, 'actor' => $actorId]);

        return $balanceAfter;
    }

    public function currentPayable(int $supplierId): float
    {
        $stmt = $this->pdo->prepare('SELECT balance_after FROM supplier_ledger WHERE supplier_id = :s ORDER BY id DESC LIMIT 1');
        $stmt->execute(['s' => $supplierId]);
        return (float) ($stmt->fetchColumn() ?: 0);
    }
}
