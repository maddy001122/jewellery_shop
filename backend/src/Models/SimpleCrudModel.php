<?php

namespace App\Models;

use PDO;

class SimpleCrudModel
{
    public function __construct(
        private PDO $pdo,
        private string $table,
        private array $columns,
        private string $orderBy = 'id'
    ) {}

    public function all(array $where = []): array
    {
        [$clause, $params] = $this->buildWhere($where);
        $stmt = $this->pdo->prepare("SELECT * FROM {$this->table} {$clause} ORDER BY {$this->orderBy}");
        $stmt->execute($params);
        return $stmt->fetchAll();
    }

    public function paginate(array $where = [], int $page = 1, int $limit = 10, ?string $search = null, array $searchColumns = []): array
    {
        [$clause, $params] = $this->buildWhere($where);

        if ($search !== null && $search !== '' && !empty($searchColumns)) {
            $searchParts = [];
            foreach ($searchColumns as $i => $col) {
                $searchParts[] = "{$col} LIKE :search{$i}";
                $params["search{$i}"] = "%{$search}%";
            }
            $clause .= ($clause === '' ? 'WHERE ' : ' AND ') . '(' . implode(' OR ', $searchParts) . ')';
        }

        $countStmt = $this->pdo->prepare("SELECT COUNT(*) FROM {$this->table} {$clause}");
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $page = max(1, $page);
        $limit = max(1, min(500, $limit));
        $offset = ($page - 1) * $limit;

        $stmt = $this->pdo->prepare("SELECT * FROM {$this->table} {$clause} ORDER BY {$this->orderBy} LIMIT {$limit} OFFSET {$offset}");
        $stmt->execute($params);

        return [
            'data' => $stmt->fetchAll(),
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'total_pages' => max(1, (int) ceil($total / $limit)),
        ];
    }

    public function find(int $id): ?array
    {
        $stmt = $this->pdo->prepare("SELECT * FROM {$this->table} WHERE id = :id");
        $stmt->execute(['id' => $id]);
        $row = $stmt->fetch();
        return $row ?: null;
    }

    public function create(array $data): int
    {
        $data = array_intersect_key($data, array_flip($this->columns));
        $cols = array_keys($data);
        $placeholders = array_map(fn($c) => ":{$c}", $cols);
        $sql = "INSERT INTO {$this->table} (" . implode(',', $cols) . ') VALUES (' . implode(',', $placeholders) . ')';
        $this->pdo->prepare($sql)->execute($data);
        return (int) $this->pdo->lastInsertId();
    }

    public function update(int $id, array $data): void
    {
        $data = array_intersect_key($data, array_flip($this->columns));
        if (empty($data)) {
            return;
        }
        $sets = implode(',', array_map(fn($c) => "{$c} = :{$c}", array_keys($data)));
        $data['__id'] = $id;
        $this->pdo->prepare("UPDATE {$this->table} SET {$sets} WHERE id = :__id")->execute($data);
    }

    public function delete(int $id): void
    {
        $this->pdo->prepare("DELETE FROM {$this->table} WHERE id = :id")->execute(['id' => $id]);
    }

    private function buildWhere(array $where): array
    {
        if (empty($where)) {
            return ['', []];
        }
        $parts = [];
        $params = [];
        foreach ($where as $col => $value) {
            $key = "w_" . preg_replace('/[^a-zA-Z0-9_]/', '_', $col);
            $parts[] = "{$col} = :{$key}";
            $params[$key] = $value;
        }
        return ['WHERE ' . implode(' AND ', $parts), $params];
    }
}
