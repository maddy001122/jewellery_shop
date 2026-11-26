<?php

namespace App\Controllers;

use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use PDO;

class DashboardController
{
    public function __construct(private PDO $pdo) {}

    public function summary(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        $branchId = $_GET['branch_id'] ?? $claims['branch_id'];

        $todaySales = $this->pdo->prepare(
            "SELECT COALESCE(SUM(grand_total),0) AS total, COUNT(*) AS cnt FROM invoices
             WHERE branch_id = :b AND status = 'completed' AND DATE(invoice_date) = CURDATE()"
        );
        $todaySales->execute(['b' => $branchId]);
        $sales = $todaySales->fetch();

        $todayCollection = $this->pdo->prepare(
            "SELECT COALESCE(SUM(ip.amount),0) FROM invoice_payments ip JOIN invoices i ON i.id = ip.invoice_id
             WHERE i.branch_id = :b AND DATE(ip.created_at) = CURDATE()"
        );
        $todayCollection->execute(['b' => $branchId]);

        $goldStock = $this->pdo->prepare(
            "SELECT COALESCE(SUM(ip.net_weight),0) FROM item_pieces ip JOIN items i ON i.id = ip.item_id JOIN metal_types mt ON mt.id = i.metal_type_id
             WHERE ip.branch_id = :b AND ip.status = 'in_stock' AND mt.code = 'gold'"
        );
        $goldStock->execute(['b' => $branchId]);

        $silverStock = $this->pdo->prepare(
            "SELECT COALESCE(SUM(ip.net_weight),0) FROM item_pieces ip JOIN items i ON i.id = ip.item_id JOIN metal_types mt ON mt.id = i.metal_type_id
             WHERE ip.branch_id = :b AND ip.status = 'in_stock' AND mt.code = 'silver'"
        );
        $silverStock->execute(['b' => $branchId]);

        $customerOutstanding = $this->pdo->query(
            "SELECT COALESCE(SUM(balance_after),0) FROM customer_ledger cl
             WHERE cl.id IN (SELECT MAX(id) FROM customer_ledger GROUP BY customer_id)"
        )->fetchColumn();

        $supplierOutstanding = $this->pdo->query(
            "SELECT COALESCE(SUM(balance_after),0) FROM supplier_ledger sl
             WHERE sl.id IN (SELECT MAX(id) FROM supplier_ledger GROUP BY supplier_id)"
        )->fetchColumn();

        $todayExpenses = $this->pdo->prepare("SELECT COALESCE(SUM(amount),0) FROM expenses WHERE branch_id = :b AND expense_date = CURDATE()");
        $todayExpenses->execute(['b' => $branchId]);

        $totalPieces = $this->pdo->prepare("SELECT COUNT(*) FROM item_pieces WHERE branch_id = :b AND status = 'in_stock'");
        $totalPieces->execute(['b' => $branchId]);

        $recentSales = $this->pdo->prepare(
            "SELECT id, invoice_number, grand_total, invoice_date FROM invoices WHERE branch_id = :b AND status = 'completed' ORDER BY id DESC LIMIT 10"
        );
        $recentSales->execute(['b' => $branchId]);

        $rates = $this->pdo->query(
            "SELECT mr.current_rate_per_gram, p.karat_label, mt.code AS metal_code FROM metal_rates mr
             JOIN purities p ON p.id = mr.purity_id JOIN metal_types mt ON mt.id = mr.metal_type_id
             WHERE p.karat_label IN ('24K','22K','18K','999 Silver')"
        )->fetchAll();

        Response::json([
            'today_sales_total' => (float) $sales['total'],
            'today_sales_count' => (int) $sales['cnt'],
            'today_collection' => (float) $todayCollection->fetchColumn(),
            'gold_stock_grams' => (float) $goldStock->fetchColumn(),
            'silver_stock_grams' => (float) $silverStock->fetchColumn(),
            'customer_outstanding' => (float) $customerOutstanding,
            'supplier_outstanding' => (float) $supplierOutstanding,
            'today_expenses' => (float) $todayExpenses->fetchColumn(),
            'total_pieces_in_stock' => (int) $totalPieces->fetchColumn(),
            'recent_sales' => $recentSales->fetchAll(),
            'rates' => $rates,
        ]);
    }
}
