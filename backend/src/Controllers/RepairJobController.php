<?php

namespace App\Controllers;

use App\Helpers\Paginator;
use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use PDO;

/**
 * Customer repair / job-work — a customer's OWN jewellery sent for repair.
 * Distinct from `manufacturing_orders` (the shop's internal karigar production):
 * no shop-owned metal changes hands here, so it never touches
 * RawMetalLedgerService/GoldsmithLedgerService — only status + weight tracking.
 */
class RepairJobController
{
    private const STATUS_FLOW = [
        'received' => ['with_goldsmith', 'ready', 'cancelled'],
        'with_goldsmith' => ['ready', 'cancelled'],
        'ready' => ['delivered', 'cancelled'],
        'delivered' => [],
        'cancelled' => [],
    ];

    public function __construct(private PDO $pdo) {}

    public function index(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        $branchId = $_GET['branch_id'] ?? $claims['branch_id'];
        $status = $_GET['status'] ?? null;
        $search = trim((string) ($_GET['search'] ?? ''));

        $where = ['rj.branch_id = :b'];
        $params = ['b' => $branchId];
        if ($status && $status !== 'all') {
            $where[] = 'rj.status = :s';
            $params['s'] = $status;
        }
        if ($search !== '') {
            $where[] = '(rj.job_no LIKE :s1 OR rj.item_description LIKE :s2 OR c.name LIKE :s3 OR c.mobile LIKE :s4 OR g.name LIKE :s5)';
            $params['s1'] = $params['s2'] = $params['s3'] = $params['s4'] = $params['s5'] = "%{$search}%";
        }
        $whereSql = 'WHERE ' . implode(' AND ', $where);
        $joins = 'FROM repair_jobs rj JOIN customers c ON c.id = rj.customer_id LEFT JOIN goldsmiths g ON g.id = rj.goldsmith_id';

        Response::json(Paginator::paginate(
            $this->pdo,
            "SELECT COUNT(*) {$joins} {$whereSql}",
            "SELECT rj.*, c.name AS customer_name, c.mobile AS customer_mobile, g.name AS goldsmith_name {$joins} {$whereSql} ORDER BY rj.id DESC",
            $params,
            10
        ));
    }

    public function show(string $id): void
    {
        JwtAuthMiddleware::authenticate();
        $stmt = $this->pdo->prepare('SELECT * FROM repair_jobs WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $job = $stmt->fetch();
        $job ? Response::json($job) : Response::error('Not found', 404);
    }

    public function store(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'repairs.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $branchId = $data['branch_id'] ?? $claims['branch_id'];

        $jobNo = 'JOB' . date('ymd') . '-' . random_int(1000, 9999);
        $this->pdo->prepare(
            'INSERT INTO repair_jobs (job_no, branch_id, customer_id, item_description, received_weight, metal_type_id, purity_id,
             repair_type, goldsmith_id, job_charges, expected_delivery_date, status, payment_status, created_by)
             VALUES (:no, :b, :cust, :desc, :w, :metal, :purity, :type, :gold, :charges, :exp, \'received\', \'pending\', :actor)'
        )->execute([
            'no' => $jobNo, 'b' => $branchId, 'cust' => $data['customer_id'], 'desc' => $data['item_description'],
            'w' => $data['received_weight'], 'metal' => $data['metal_type_id'],
            'purity' => !empty($data['purity_id']) ? $data['purity_id'] : null,
            'type' => $data['repair_type'],
            'gold' => !empty($data['goldsmith_id']) ? $data['goldsmith_id'] : null,
            'charges' => !empty($data['job_charges']) ? $data['job_charges'] : 0,
            'exp' => !empty($data['expected_delivery_date']) ? $data['expected_delivery_date'] : null,
            'actor' => $claims['sub'],
        ]);
        $id = (int) $this->pdo->lastInsertId();
        $stmt = $this->pdo->prepare('SELECT * FROM repair_jobs WHERE id = :id');
        $stmt->execute(['id' => $id]);
        Response::json($stmt->fetch(), 201);
    }

    public function updateStatus(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'repairs.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];

        $stmt = $this->pdo->prepare('SELECT * FROM repair_jobs WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $job = $stmt->fetch();
        if (!$job) { Response::error('Not found', 404); }

        $toStatus = $data['status'];
        if (!in_array($toStatus, self::STATUS_FLOW[$job['status']] ?? [], true)) {
            Response::error("Illegal status change: {$job['status']} -> {$toStatus}", 422);
        }

        $sets = ['status = :status'];
        $params = ['status' => $toStatus, 'id' => $id];
        if (!empty($data['goldsmith_id'])) { $sets[] = 'goldsmith_id = :gold'; $params['gold'] = $data['goldsmith_id']; }
        if ($toStatus === 'delivered') {
            $sets[] = 'delivered_weight = :dw';
            $sets[] = 'delivered_date = :dd';
            $params['dw'] = $data['delivered_weight'] ?? $job['received_weight'];
            $params['dd'] = $data['delivered_date'] ?? date('Y-m-d');
        }
        $this->pdo->prepare('UPDATE repair_jobs SET ' . implode(',', $sets) . ' WHERE id = :id')->execute($params);

        $stmt = $this->pdo->prepare('SELECT * FROM repair_jobs WHERE id = :id');
        $stmt->execute(['id' => $id]);
        Response::json($stmt->fetch());
    }

    public function recordPayment(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'repairs.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];

        $stmt = $this->pdo->prepare('SELECT * FROM repair_jobs WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $job = $stmt->fetch();
        if (!$job) { Response::error('Not found', 404); }
        if ($job['payment_status'] === 'paid') { Response::error('Already paid', 422); }

        $paymentMode = $data['payment_mode'] ?? 'cash';
        $amount = (float) ($data['amount'] ?? $job['job_charges']);

        $this->pdo->beginTransaction();
        try {
            $this->pdo->prepare("UPDATE repair_jobs SET payment_status = 'paid' WHERE id = :id")->execute(['id' => $id]);
            $this->pdo->prepare(
                "INSERT INTO other_income (branch_id, category, amount, payment_mode, income_date, notes, created_by)
                 VALUES (:b, 'Repair Income', :a, :pm, CURDATE(), :notes, :actor)"
            )->execute(['b' => $job['branch_id'], 'a' => $amount, 'pm' => $paymentMode, 'notes' => 'Repair job ' . $job['job_no'], 'actor' => $claims['sub']]);

            if ($paymentMode === 'cash') {
                $cs = $this->pdo->prepare("SELECT id FROM cash_sessions WHERE branch_id = :b AND session_date = CURDATE() AND status = 'open'");
                $cs->execute(['b' => $job['branch_id']]);
                $sessionId = $cs->fetchColumn();
                if ($sessionId) {
                    $this->pdo->prepare('INSERT INTO cash_session_movements (cash_session_id, movement_type, amount, reference_table, reference_id) VALUES (:s, \'cash_collection\', :a, \'repair_jobs\', :r)')
                        ->execute(['s' => $sessionId, 'a' => $amount, 'r' => $id]);
                }
            }
            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            Response::error($e->getMessage(), 422);
        }

        Response::json(['success' => true]);
    }
}
