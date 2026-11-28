<?php

namespace App\Controllers;

use App\Helpers\CodeGenerator;
use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Models\SimpleCrudModel;
use PDO;

/** Generic CRUD for tables isolated per branch: a user without branches.switch_context is hard-locked to their own branch. */
class BranchScopedCrudController
{
    private SimpleCrudModel $model;

    public function __construct(
        private PDO $pdo,
        private string $table,
        private array $columns,
        private string $managePermission,
        string $orderBy = 'id',
        private ?string $codePrefix = null,
        private string $codeColumn = 'code',
        private array $autoDefaults = [],
        private ?\Closure $onCreated = null,
        private array $searchColumns = ['name']
    ) {
        $this->model = new SimpleCrudModel($pdo, $table, $columns, $orderBy);
    }

    private function resolveBranchId(array $claims): int
    {
        $requested = $_GET['branch_id'] ?? null;
        if ($requested !== null && PermissionMiddleware::has($claims, 'branches.switch_context')) {
            return (int) $requested;
        }
        return (int) ($claims['branch_id'] ?? 0);
    }

    public function index(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $limit = max(1, min(500, (int) ($_GET['limit'] ?? 10)));
        $search = isset($_GET['search']) ? trim((string) $_GET['search']) : null;
        Response::json($this->model->paginate(['branch_id' => $this->resolveBranchId($claims)], $page, $limit, $search, $this->searchColumns));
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
        $data['branch_id'] = $this->resolveBranchId($claims);
        $data = array_merge($this->autoDefaults, $data);

        $id = $this->model->create($data);
        if ($this->codePrefix !== null && in_array($this->codeColumn, $this->columns, true) && empty($data[$this->codeColumn])) {
            $this->model->update($id, [$this->codeColumn => CodeGenerator::fromId($this->codePrefix, $id)]);
        }
        $saved = $this->model->find($id);
        if ($this->onCreated !== null) {
            ($this->onCreated)($id, $saved, $claims);
        }
        Response::json($saved, 201);
    }

    public function update(string $id): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, $this->managePermission);
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        unset($data['branch_id']);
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
