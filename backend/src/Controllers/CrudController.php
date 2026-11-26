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
        string $orderBy = 'id'
    ) {
        $this->model = new SimpleCrudModel($pdo, $table, $columns, $orderBy);
    }

    public function index(): void
    {
        JwtAuthMiddleware::authenticate();
        $page = (int) ($_GET['page'] ?? 1);
        $limit = (int) ($_GET['limit'] ?? 50);
        $search = $_GET['search'] ?? null;
        Response::json($this->model->paginate([], $page, $limit, $search, ['name']));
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
        $this->model->update((int) $id, $data);
        Response::json($this->model->find((int) $id));
    }

    public function destroy(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, $this->managePermission);
        $this->model->delete((int) $id);
        Response::json(['success' => true]);
    }
}
