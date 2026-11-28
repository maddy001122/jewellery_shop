<?php

require_once __DIR__ . '/../vendor/autoload.php';
require_once __DIR__ . '/../config/database.php';

use App\Services\DatabaseInstaller;

$pdo = get_pdo();
$result = DatabaseInstaller::ensureInstalled($pdo);
echo json_encode($result, JSON_PRETTY_PRINT) . PHP_EOL;
