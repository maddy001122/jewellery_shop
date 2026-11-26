<?php

namespace App\Controllers;

use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use PDO;

class CashSessionController
{
    public function __construct(private PDO $pdo) {}

    public function current(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        $branchId = $_GET['branch_id'] ?? $claims['branch_id'];
        $stmt = $this->pdo->prepare("SELECT * FROM cash_sessions WHERE branch_id = :b AND session_date = CURDATE()");
        $stmt->execute(['b' => $branchId]);
        $session = $stmt->fetch();
        if (!$session) {
            Response::json(null);
        }
        $session['movements'] = $this->movements((int) $session['id']);
        Response::json($session);
    }

    public function open(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'cash.manage_session');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $branchId = $data['branch_id'] ?? $claims['branch_id'];
        $opening = (float) ($data['opening_balance'] ?? 0);

        $this->pdo->beginTransaction();
        try {
            $this->pdo->prepare('INSERT INTO cash_sessions (branch_id, session_date, opening_balance, opened_by) VALUES (:b, CURDATE(), :o, :u)')
                ->execute(['b' => $branchId, 'o' => $opening, 'u' => $claims['sub']]);
            $id = (int) $this->pdo->lastInsertId();
            $this->pdo->prepare('INSERT INTO cash_session_movements (cash_session_id, movement_type, amount) VALUES (:id, \'opening\', :amt)')
                ->execute(['id' => $id, 'amt' => $opening]);
            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error('A cash session already exists for this branch today', 409);
        }

        $stmt = $this->pdo->prepare('SELECT * FROM cash_sessions WHERE id = :id');
        $stmt->execute(['id' => $id]);
        Response::json($stmt->fetch(), 201);
    }

    public function close(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'cash.close_day');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $actualBalance = (float) $data['actual_balance'];

        $movements = $this->movements((int) $id);
        $expected = round(array_sum(array_column($movements, 'amount')), 2);
        $variance = round($actualBalance - $expected, 2);

        $this->pdo->prepare(
            'UPDATE cash_sessions SET status = \'closed\', expected_balance = :e, actual_balance = :a, variance = :v,
             variance_reason = :r, closed_by = :u, closed_at = NOW() WHERE id = :id AND status = \'open\''
        )->execute(['e' => $expected, 'a' => $actualBalance, 'v' => $variance, 'r' => $data['variance_reason'] ?? null, 'u' => $claims['sub'], 'id' => $id]);

        $stmt = $this->pdo->prepare('SELECT * FROM cash_sessions WHERE id = :id');
        $stmt->execute(['id' => $id]);
        Response::json($stmt->fetch());
    }

    public function recordMovement(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'cash.manage_session');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $this->pdo->prepare(
            'INSERT INTO cash_session_movements (cash_session_id, movement_type, amount, reference_table, reference_id, notes) VALUES (:s, :t, :a, :rt, :ri, :n)'
        )->execute([
            's' => $data['cash_session_id'], 't' => $data['movement_type'], 'a' => $data['amount'],
            'rt' => $data['reference_table'] ?? null, 'ri' => $data['reference_id'] ?? null, 'n' => $data['notes'] ?? null,
        ]);
        Response::json(['success' => true], 201);
    }

    private function movements(int $sessionId): array
    {
        $stmt = $this->pdo->prepare('SELECT * FROM cash_session_movements WHERE cash_session_id = :id ORDER BY id');
        $stmt->execute(['id' => $sessionId]);
        return $stmt->fetchAll();
    }
}
