<?php

namespace App\Controllers;

use App\Helpers\Response;
use App\Helpers\Validator;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Services\AuditLogService;
use PDO;

class SettingsController
{
    public function __construct(private PDO $pdo) {}

    public function index(): void
    {
        JwtAuthMiddleware::authenticate();
        $stmt = $this->pdo->query('SELECT setting_key, setting_value FROM settings');
        $out = [];
        foreach ($stmt->fetchAll() as $row) {
            $out[$row['setting_key']] = $row['setting_value'];
        }
        $company = $this->pdo->query('SELECT * FROM company LIMIT 1')->fetch();
        Response::json(['settings' => $out, 'company' => $company]);
    }

    public function update(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'settings.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        foreach (($data['settings'] ?? []) as $key => $value) {
            $this->pdo->prepare(
                'INSERT INTO settings (setting_key, setting_value, updated_by) VALUES (:k, :v, :u)
                 ON DUPLICATE KEY UPDATE setting_value = :v2, updated_by = :u2'
            )->execute(['k' => $key, 'v' => $value, 'u' => $claims['sub'], 'v2' => $value, 'u2' => $claims['sub']]);
        }
        if (!empty($data['company'])) {
            $allowed = ['name', 'logo_path', 'address', 'city', 'state_name', 'state_code', 'pincode', 'phone', 'email', 'gstin', 'gst_registered', 'currency_symbol', 'timezone'];
            $companyData = array_intersect_key($data['company'], array_flip($allowed));
            if (array_key_exists('phone', $companyData)) {
                $p = trim((string) ($companyData['phone'] ?? ''));
                if ($p !== '' && !Validator::isValidPhone($p)) {
                    Response::error('Shop Phone No must be a valid 10-digit number', 422);
                }
                $companyData['phone'] = $p !== '' ? $p : null;
            }
            if (array_key_exists('email', $companyData)) {
                $em = trim((string) ($companyData['email'] ?? ''));
                if ($em !== '' && !Validator::isValidEmail($em)) {
                    Response::error('Please enter a valid shop email address', 422);
                }
                $companyData['email'] = $em !== '' ? $em : null;
            }
            if (!empty($companyData)) {
                $sets = implode(',', array_map(fn($c) => "{$c} = :{$c}", array_keys($companyData)));
                $this->pdo->prepare("UPDATE company SET {$sets} WHERE id = 1")->execute($companyData);
            }
        }
        AuditLogService::record($this->pdo, (int) $claims['sub'], $claims['branch_id'] ?? null, 'settings.update', null, null, ['settings_changed' => array_keys($data['settings'] ?? []), 'company_changed' => array_keys($data['company'] ?? [])]);
        $this->index();
    }
}
