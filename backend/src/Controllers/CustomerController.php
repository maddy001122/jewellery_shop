<?php

namespace App\Controllers;

use App\Helpers\Response;
use App\Helpers\Validator;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Models\SimpleCrudModel;
use PDO;

class CustomerController
{
    private SimpleCrudModel $model;
    private array $columns = ['name', 'mobile', 'alt_mobile', 'address', 'city', 'state_code', 'gstin', 'dob', 'anniversary_date', 'notes', 'is_active'];

    public function __construct(private PDO $pdo)
    {
        $this->model = new SimpleCrudModel($pdo, 'customers', $this->columns, 'id DESC');
    }

    public function index(): void
    {
        JwtAuthMiddleware::authenticate();
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $limit = max(1, min(500, (int) ($_GET['limit'] ?? 10)));
        $search = isset($_GET['search']) ? trim((string) $_GET['search']) : null;
        $result = $this->model->paginate([], $page, $limit, $search, ['name', 'mobile', 'city']);
        if (!empty($result['data'])) {
            $ids = array_column($result['data'], 'id');
            $placeholders = implode(',', array_fill(0, count($ids), '?'));
            $stmt = $this->pdo->prepare(
                "SELECT cl.customer_id, cl.balance_after FROM customer_ledger cl
                 INNER JOIN (SELECT customer_id, MAX(id) AS max_id FROM customer_ledger WHERE customer_id IN ({$placeholders}) GROUP BY customer_id) latest
                 ON latest.max_id = cl.id"
            );
            $stmt->execute($ids);
            $balances = array_column($stmt->fetchAll(), 'balance_after', 'customer_id');
            foreach ($result['data'] as &$row) {
                $row['outstanding'] = (float) ($balances[$row['id']] ?? 0);
            }
        }
        Response::json($result);
    }

    public function show(string $id): void
    {
        JwtAuthMiddleware::authenticate();
        $customer = $this->model->find((int) $id);
        if (!$customer) {
            Response::error('Not found', 404);
        }
        $stmt = $this->pdo->prepare('SELECT balance_after FROM customer_ledger WHERE customer_id = :id ORDER BY id DESC LIMIT 1');
        $stmt->execute(['id' => $id]);
        $customer['outstanding'] = (float) ($stmt->fetchColumn() ?: 0);
        Response::json($customer);
    }

    public function store(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'customers.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        foreach (['alt_mobile', 'address', 'city', 'state_code', 'gstin', 'dob', 'anniversary_date', 'notes'] as $nullable) {
            if (array_key_exists($nullable, $data) && $data[$nullable] === '') {
                $data[$nullable] = null;
            }
        }
        $this->validate($data, null);
        $id = $this->model->create($data);
        Response::json($this->model->find($id), 201);
    }

    public function update(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'customers.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        foreach (['alt_mobile', 'address', 'city', 'state_code', 'gstin', 'dob', 'anniversary_date', 'notes'] as $nullable) {
            if (array_key_exists($nullable, $data) && $data[$nullable] === '') {
                $data[$nullable] = null;
            }
        }
        $this->validate($data, (int) $id);
        $this->model->update((int) $id, $data);
        Response::json($this->model->find((int) $id));
    }

    public function destroy(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'customers.manage');
        try {
            $this->model->delete((int) $id);
            Response::json(['success' => true]);
        } catch (\PDOException $e) {
            Response::error('Cannot delete customer with linked invoices, repairs, or old gold exchanges.', 422);
        }
    }

    private function validate(array $data, ?int $excludeId): void
    {
        $err = Validator::requireFields($data, ['name', 'mobile']);
        if ($err) {
            Response::error($err, 422);
        }
        if (!Validator::isValidPhone($data['mobile'])) {
            Response::error('Invalid mobile number', 422);
        }
        if (!empty($data['gstin']) && !Validator::isValidGstin($data['gstin'])) {
            Response::error('Invalid GSTIN', 422);
        }
        $sql = 'SELECT id FROM customers WHERE mobile = :m' . ($excludeId ? ' AND id != :id' : '');
        $stmt = $this->pdo->prepare($sql);
        $params = ['m' => $data['mobile']];
        if ($excludeId) { $params['id'] = $excludeId; }
        $stmt->execute($params);
        if ($stmt->fetch()) {
            Response::error('A customer with this mobile number already exists', 409);
        }
    }
}
