<?php

namespace App\Helpers;

use PDO;

class Paginator
{
    public static function resolveParams(int $defaultLimit = 10, int $maxLimit = 500): array
    {
        $page = max(1, (int) ($_GET['page'] ?? 1));
        $limit = max(1, min($maxLimit, (int) ($_GET['limit'] ?? $defaultLimit)));
        return [$page, $limit, ($page - 1) * $limit];
    }

    public static function paginate(PDO $pdo, string $countSql, string $dataSql, array $params, int $defaultLimit = 10): array
    {
        [$page, $limit, $offset] = self::resolveParams($defaultLimit);

        $countStmt = $pdo->prepare($countSql);
        $countStmt->execute($params);
        $total = (int) $countStmt->fetchColumn();

        $stmt = $pdo->prepare("{$dataSql} LIMIT {$limit} OFFSET {$offset}");
        $stmt->execute($params);

        return [
            'data' => $stmt->fetchAll(),
            'total' => $total,
            'page' => $page,
            'limit' => $limit,
            'total_pages' => max(1, (int) ceil($total / $limit)),
        ];
    }
}
