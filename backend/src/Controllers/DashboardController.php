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
            "SELECT i.id, i.invoice_number, i.grand_total, i.old_gold_adjustment_amount, i.invoice_date,
                    COALESCE(c.name, 'Walk-in Customer') AS customer_name
             FROM invoices i
             LEFT JOIN customers c ON c.id = i.customer_id
             WHERE i.branch_id = :b AND i.status = 'completed'
             ORDER BY i.id DESC LIMIT 10"
        );
        $recentSales->execute(['b' => $branchId]);

        $heldBills = $this->pdo->prepare("SELECT COUNT(*) FROM invoices WHERE branch_id = :b AND status = 'held'");
        $heldBills->execute(['b' => $branchId]);

        $todayOldGold = $this->pdo->prepare(
            "SELECT COALESCE(SUM(valuation_amount),0) AS val, COALESCE(SUM(fine_weight),0) AS wt, COUNT(*) AS cnt
             FROM old_gold_exchanges
             WHERE branch_id = :b AND DATE(created_at) = CURDATE()"
        );
        $todayOldGold->execute(['b' => $branchId]);
        $ogToday = $todayOldGold->fetch();

        $rates = $this->pdo->query(
            "SELECT mr.current_rate_per_gram, p.karat_label, p.fineness_permille, mt.code AS metal_code, mr.mode, mr.last_api_fetched_at
             FROM metal_rates mr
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
            'held_bills_count' => (int) $heldBills->fetchColumn(),
            'today_old_gold_total' => (float) ($ogToday['val'] ?? 0),
            'today_old_gold_grams' => (float) ($ogToday['wt'] ?? 0),
            'today_old_gold_count' => (int) ($ogToday['cnt'] ?? 0),
            'recent_sales' => $recentSales->fetchAll(),
            'rates' => $rates,
        ]);
    }
}
