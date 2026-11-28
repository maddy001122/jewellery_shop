<?php

namespace App\Controllers;

use App\Helpers\Paginator;
use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Services\AuditLogService;
use App\Services\PieceMovementService;
use PDO;

/**
 * Physical stock verification: a session is scanned open (draft), each
 * physical piece found gets a 'found' line (expected vs counted weight);
 * on submit, every in_stock piece never scanned becomes a 'missing' line.
 * Nothing touches real stock until an authorized user approves the session
 * — see approve() — which is also where every resulting stock_adjustments
 * row and piece status change is created, atomically.
 */
class StockVerificationController
{
    public function __construct(private PDO $pdo) {}

    private function branchId(array $claims): string
    {
        return $_GET['branch_id'] ?? $claims['branch_id'];
    }

    public function index(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        $status = $_GET['status'] ?? null;
        $search = trim((string) ($_GET['search'] ?? ''));

        $where = ['svs.branch_id = :b'];
        $params = ['b' => $this->branchId($claims)];
        if ($status && $status !== 'all') {
            $where[] = 'svs.status = :st';
            $params['st'] = $status;
        }
        if ($search !== '') {
            $where[] = '(svs.session_date LIKE :s1 OR svs.notes LIKE :s2 OR svs.status LIKE :s3)';
            $params['s1'] = $params['s2'] = $params['s3'] = "%{$search}%";
        }
        $whereSql = 'WHERE ' . implode(' AND ', $where);

        Response::json(Paginator::paginate(
            $this->pdo,
            "SELECT COUNT(*) FROM stock_verification_sessions svs {$whereSql}",
            "SELECT svs.*, (SELECT COUNT(*) FROM stock_verification_lines WHERE session_id = svs.id) AS line_count
             FROM stock_verification_sessions svs {$whereSql} ORDER BY svs.id DESC",
            $params,
            10
        ));
    }

    public function show(string $id): void
    {
        JwtAuthMiddleware::authenticate();
        $stmt = $this->pdo->prepare('SELECT * FROM stock_verification_sessions WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $session = $stmt->fetch();
        if (!$session) { Response::error('Not found', 404); }

        $lines = $this->pdo->prepare(
            'SELECT svl.*, ip.barcode, ip.item_id, i.name AS item_name
             FROM stock_verification_lines svl
             LEFT JOIN item_pieces ip ON ip.id = svl.piece_id
             LEFT JOIN items i ON i.id = ip.item_id
             WHERE svl.session_id = :id ORDER BY svl.id'
        );
        $lines->execute(['id' => $id]);
        $session['lines'] = $lines->fetchAll();

        $adjustments = $this->pdo->prepare('SELECT * FROM stock_adjustments WHERE verification_session_id = :id');
        $adjustments->execute(['id' => $id]);
        $session['adjustments'] = $adjustments->fetchAll();

        Response::json($session);
    }

    public function store(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'inventory.manage_verification');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $branchId = $data['branch_id'] ?? $claims['branch_id'];

        $this->pdo->prepare(
            "INSERT INTO stock_verification_sessions (branch_id, session_date, status, created_by, notes) VALUES (:b, CURDATE(), 'draft', :u, :n)"
        )->execute(['b' => $branchId, 'u' => $claims['sub'], 'n' => $data['notes'] ?? null]);
        $id = (int) $this->pdo->lastInsertId();

        $stmt = $this->pdo->prepare('SELECT * FROM stock_verification_sessions WHERE id = :id');
        $stmt->execute(['id' => $id]);
        Response::json($stmt->fetch(), 201);
    }

    /** Scan one physical piece: matches a known barcode ("found") or logs an unrecognized item ("extra"). */
    public function scan(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'inventory.manage_verification');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];

        $session = $this->requireDraftSession($id);
        $barcode = trim($data['barcode'] ?? '');
        $countedWeight = isset($data['counted_weight']) ? (float) $data['counted_weight'] : null;

        $pieceStmt = $this->pdo->prepare('SELECT * FROM item_pieces WHERE branch_id = :b AND (barcode = :bc1 OR huid = :bc2)');
        $pieceStmt->execute(['b' => $session['branch_id'], 'bc1' => $barcode, 'bc2' => $barcode]);
        $piece = $pieceStmt->fetch();

        if ($piece) {
            $dup = $this->pdo->prepare('SELECT id FROM stock_verification_lines WHERE session_id = :s AND piece_id = :p');
            $dup->execute(['s' => $id, 'p' => $piece['id']]);
            if ($dup->fetch()) {
                Response::error('This piece was already scanned in this session', 422);
            }

            $expectedWeight = (float) $piece['net_weight'];
            $variance = $countedWeight !== null ? round($countedWeight - $expectedWeight, 3) : 0;
            $this->pdo->prepare(
                'INSERT INTO stock_verification_lines (session_id, piece_id, expected_status, expected_weight, counted_result, counted_weight, variance_weight, remarks)
                 VALUES (:s, :p, :es, :ew, \'found\', :cw, :v, :r)'
            )->execute([
                's' => $id, 'p' => $piece['id'], 'es' => $piece['status'], 'ew' => $expectedWeight, 'cw' => $countedWeight, 'v' => $variance,
                'r' => $piece['status'] !== 'in_stock' ? "Found physically but system status is '{$piece['status']}'" : null,
            ]);
            Response::json(['result' => 'found', 'piece' => $piece, 'variance_weight' => $variance], 201);
        } else {
            $this->pdo->prepare(
                "INSERT INTO stock_verification_lines (session_id, piece_id, counted_result, counted_weight, variance_weight, remarks)
                 VALUES (:s, NULL, 'extra', :cw, :v, :r)"
            )->execute(['s' => $id, 'cw' => $countedWeight, 'v' => $countedWeight ?? 0, 'r' => "Unrecognized barcode: {$barcode}"]);
            Response::json(['result' => 'extra', 'barcode' => $barcode], 201);
        }
    }

    public function submit(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'inventory.manage_verification');
        $session = $this->requireDraftSession($id);

        $missing = $this->pdo->prepare(
            "SELECT ip.* FROM item_pieces ip
             WHERE ip.branch_id = :b AND ip.status = 'in_stock'
             AND ip.id NOT IN (SELECT piece_id FROM stock_verification_lines WHERE session_id = :s AND piece_id IS NOT NULL)"
        );
        $missing->execute(['b' => $session['branch_id'], 's' => $id]);

        $this->pdo->beginTransaction();
        try {
            foreach ($missing->fetchAll() as $piece) {
                $this->pdo->prepare(
                    "INSERT INTO stock_verification_lines (session_id, piece_id, expected_status, expected_weight, counted_result, counted_weight, variance_weight)
                     VALUES (:s, :p, 'in_stock', :ew, 'missing', NULL, :v)"
                )->execute(['s' => $id, 'p' => $piece['id'], 'ew' => $piece['net_weight'], 'v' => -$piece['net_weight']]);
            }
            $this->pdo->prepare("UPDATE stock_verification_sessions SET status = 'submitted' WHERE id = :id")->execute(['id' => $id]);
            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error($e->getMessage(), 422);
        }

        $this->showPayload($id);
    }

    public function approve(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'inventory.approve_adjustment');

        $stmt = $this->pdo->prepare("SELECT * FROM stock_verification_sessions WHERE id = :id AND status = 'submitted'");
        $stmt->execute(['id' => $id]);
        $session = $stmt->fetch();
        if (!$session) { Response::error('Session not found or not awaiting approval', 404); }

        $pieceService = new PieceMovementService($this->pdo);
        $lines = $this->pdo->prepare('SELECT * FROM stock_verification_lines WHERE session_id = :id');
        $lines->execute(['id' => $id]);
        $adjustmentsCreated = 0;

        $this->pdo->beginTransaction();
        try {
            foreach ($lines->fetchAll() as $line) {
                if ($line['counted_result'] === 'missing' && $line['piece_id']) {
                    $pieceService->transition((int) $line['piece_id'], 'scrapped', 'damaged', 'verification_adjust', 'stock_verification_sessions', (int) $id, (int) $claims['sub'], 'Missing at stock verification');
                    $this->insertAdjustment($session, 'missing_lost', (float) $line['variance_weight'], $line['piece_id'], null, (int) $claims['sub'], 'Missing at stock verification #' . $id);
                    $adjustmentsCreated++;
                } elseif ($line['counted_result'] === 'extra') {
                    $this->insertAdjustment($session, 'found_extra', (float) $line['variance_weight'], null, null, (int) $claims['sub'], $line['remarks'] ?? ('Unrecognized item at verification #' . $id));
                    $adjustmentsCreated++;
                } elseif ($line['counted_result'] === 'found' && abs((float) $line['variance_weight']) > 0.001) {
                    $this->insertAdjustment($session, 'manual_correction', (float) $line['variance_weight'], $line['piece_id'], null, (int) $claims['sub'], 'Weight variance found at verification #' . $id . ' — flagged for manual review, piece weight not auto-changed');
                    $adjustmentsCreated++;
                }
            }

            $this->pdo->prepare("UPDATE stock_verification_sessions SET status = 'approved', approved_by = :u, approved_at = NOW() WHERE id = :id")
                ->execute(['u' => $claims['sub'], 'id' => $id]);

            AuditLogService::record($this->pdo, (int) $claims['sub'], (int) $session['branch_id'], 'stock_verification.approve', 'stock_verification_sessions', (int) $id, ['adjustments_created' => $adjustmentsCreated]);

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error($e->getMessage(), 422);
        }

        $this->showPayload($id);
    }

    public function reject(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'inventory.approve_adjustment');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];

        $stmt = $this->pdo->prepare("SELECT * FROM stock_verification_sessions WHERE id = :id AND status = 'submitted'");
        $stmt->execute(['id' => $id]);
        $session = $stmt->fetch();
        if (!$session) { Response::error('Session not found or not awaiting approval', 404); }

        $this->pdo->prepare("UPDATE stock_verification_sessions SET status = 'rejected', approved_by = :u, approved_at = NOW(), notes = CONCAT(COALESCE(notes,''), '\n[Rejected] ', :n) WHERE id = :id")
            ->execute(['u' => $claims['sub'], 'n' => $data['notes'] ?? '', 'id' => $id]);

        AuditLogService::record($this->pdo, (int) $claims['sub'], (int) $session['branch_id'], 'stock_verification.reject', 'stock_verification_sessions', (int) $id, ['notes' => $data['notes'] ?? null]);

        $this->showPayload($id);
    }

    private function insertAdjustment(array $session, string $type, float $weightChange, ?int $pieceId, ?int $rawMetalStockId, int $actorId, string $reason): void
    {
        $this->pdo->prepare(
            "INSERT INTO stock_adjustments (branch_id, verification_session_id, piece_id, raw_metal_stock_id, adjustment_type, weight_change, reason, requested_by, approved_by, status, approved_at)
             VALUES (:b, :s, :p, :r, :t, :w, :reason, :req, :actor, 'approved', NOW())"
        )->execute([
            'b' => $session['branch_id'], 's' => $session['id'], 'p' => $pieceId, 'r' => $rawMetalStockId, 't' => $type,
            'w' => $weightChange, 'reason' => $reason, 'req' => $session['created_by'], 'actor' => $actorId,
        ]);
    }

    private function requireDraftSession(string $id): array
    {
        $stmt = $this->pdo->prepare("SELECT * FROM stock_verification_sessions WHERE id = :id AND status = 'draft'");
        $stmt->execute(['id' => $id]);
        $session = $stmt->fetch();
        if (!$session) {
            Response::error('Session not found or no longer in draft', 404);
        }
        return $session;
    }

    private function showPayload(string $id): void
    {
        $this->show($id);
    }
}
