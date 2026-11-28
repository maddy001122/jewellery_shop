<?php

namespace App\Controllers;

use App\Helpers\CodeGenerator;
use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Models\SimpleCrudModel;
use PDO;

/** Generic CRUD for global (non-branch-scoped) lookup tables: categories, purities, tax_codes, goldsmiths... */
class CrudController
{
    private SimpleCrudModel $model;

    public function __construct(
        private PDO $pdo,
        private string $table,
        private array $columns,
        private string $managePermission,
        private ?string $codePrefix = null,
        string $orderBy = 'id',
        private array $searchColumns = ['name']
    ) {
        $this->model = new SimpleCrudModel($pdo, $table, $columns, $orderBy);
    }

    public function index(): void
    {
        JwtAuthMiddleware::authenticate();
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $limit = max(1, min(500, (int) ($_GET['limit'] ?? 10)));
        $search = isset($_GET['search']) ? trim((string) $_GET['search']) : null;
        Response::json($this->model->paginate([], $page, $limit, $search, $this->searchColumns));
    }

    public function show(string $id): void
    {
        JwtAuthMiddleware::authenticate();
        $row = $this->model->find((int) $id);
        $row ? Response::json($row) : Response::error('Not found', 404);
    }

    public function store(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, $this->managePermission);
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        if ($this->table === 'suppliers') {
            $this->validateSupplier($data);
        }
        $id = $this->model->create($data);
        if ($this->codePrefix !== null && in_array('code', $this->columns, true) && empty($data['code'])) {
            $this->model->update($id, ['code' => CodeGenerator::fromId($this->codePrefix, $id)]);
        }
        Response::json($this->model->find($id), 201);
    }

    public function update(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, $this->managePermission);
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        if ($this->table === 'suppliers') {
            $this->validateSupplier($data);
        }
        $this->model->update((int) $id, $data);
        Response::json($this->model->find((int) $id));
    }

    public function destroy(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, $this->managePermission);
        try {
            $this->model->delete((int) $id);
            Response::json(['success' => true]);
        } catch (\PDOException $e) {
            Response::error('Cannot delete this record because it is linked to existing transactions or items.', 422);
        }
    }

    private function validateSupplier(array $data): void
    {
        if (empty(trim((string) ($data['name'] ?? '')))) {
            Response::error('Supplier name is required', 422);
        }
        $phone = trim((string) ($data['contact_number'] ?? ''));
        if ($phone !== '' && !\App\Helpers\Validator::isValidPhone($phone)) {
            Response::error('Supplier contact number must be a valid 10-digit mobile number', 422);
        }
        $gstin = trim((string) ($data['gstin'] ?? ''));
        if ($gstin !== '' && !\App\Helpers\Validator::isValidGstin(strtoupper($gstin))) {
            Response::error('Invalid GSTIN format', 422);
        }
    }
}
