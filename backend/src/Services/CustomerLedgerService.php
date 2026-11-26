<?php

namespace App\Services;

use PDO;

class CustomerLedgerService
{
    public function __construct(private PDO $pdo) {}

    public function record(int $customerId, string $type, float $amount, ?int $invoiceId = null, ?string $notes = null, ?int $actorId = null): float
    {
        $this->pdo->prepare('SELECT id FROM customers WHERE id = :id FOR UPDATE')->execute(['id' => $customerId]);

        $stmt = $this->pdo->prepare('SELECT balance_after FROM customer_ledger WHERE customer_id = :c ORDER BY id DESC LIMIT 1');
        $stmt->execute(['c' => $customerId]);
        $balanceBefore = (float) ($stmt->fetchColumn() ?: 0);

        $signed = in_array($type, ['payment_received', 'credit_reversal'], true) ? -abs($amount) : abs($amount);
        $balanceAfter = round($balanceBefore + $signed, 2);

        $this->pdo->prepare(
            'INSERT INTO customer_ledger (customer_id, transaction_type, amount, balance_after, invoice_id, notes, created_by)
             VALUES (:c, :t, :a, :ba, :inv, :n, :actor)'
        )->execute(['c' => $customerId, 't' => $type, 'a' => $signed, 'ba' => $balanceAfter, 'inv' => $invoiceId, 'n' => $notes, 'actor' => $actorId]);

        return $balanceAfter;
    }

    public function currentOutstanding(int $customerId): float
    {
        $stmt = $this->pdo->prepare('SELECT balance_after FROM customer_ledger WHERE customer_id = :c ORDER BY id DESC LIMIT 1');
        $stmt->execute(['c' => $customerId]);
        return (float) ($stmt->fetchColumn() ?: 0);
    }
}
