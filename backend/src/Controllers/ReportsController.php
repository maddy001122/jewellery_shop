<?php

namespace App\Controllers;

use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use PDO;

/** Every report here is computed from live transaction tables — nothing hardcoded. */
class ReportsController
{
    public function __construct(private PDO $pdo) {}

    private function dateRange(): array
    {
        return [
            $_GET['date_from'] ?? date('Y-m-01'),
            $_GET['date_to'] ?? date('Y-m-d'),
        ];
    }

    private function branchId(array $claims): string
    {
        return $_GET['branch_id'] ?? $claims['branch_id'];
    }

    private function guard(): array
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'reports.view');
        return $claims;
    }

    public function salesSummary(): void
    {
        $claims = $this->guard();
        [$from, $to] = $this->dateRange();
        $branchId = $this->branchId($claims);

        $stmt = $this->pdo->prepare(
            "SELECT COUNT(*) AS invoice_count, COALESCE(SUM(grand_total),0) AS total_sales,
                    COALESCE(SUM(subtotal_metal_value),0) AS total_metal_value,
                    COALESCE(SUM(subtotal_wastage_value),0) AS total_wastage,
                    COALESCE(SUM(subtotal_making_charges),0) AS total_making,
                    COALESCE(SUM(item_discount_total + bill_discount_amount),0) AS total_discount,
                    COALESCE(SUM(cgst_amount + sgst_amount + igst_amount),0) AS total_gst
             FROM invoices WHERE branch_id = :b AND status = 'completed' AND DATE(invoice_date) BETWEEN :from AND :to"
        );
        $stmt->execute(['b' => $branchId, 'from' => $from, 'to' => $to]);
        $totals = $stmt->fetch();

        $byMethod = $this->pdo->prepare(
            "SELECT ip.payment_method, COALESCE(SUM(ip.amount),0) AS total
             FROM invoice_payments ip JOIN invoices i ON i.id = ip.invoice_id
             WHERE i.branch_id = :b AND i.status = 'completed' AND DATE(i.invoice_date) BETWEEN :from AND :to
             GROUP BY ip.payment_method"
        );
        $byMethod->execute(['b' => $branchId, 'from' => $from, 'to' => $to]);

        Response::json(['totals' => $totals, 'by_payment_method' => $byMethod->fetchAll(), 'date_from' => $from, 'date_to' => $to]);
    }

    public function itemWiseSales(): void
    {
        $claims = $this->guard();
        [$from, $to] = $this->dateRange();
        $stmt = $this->pdo->prepare(
            "SELECT i.name AS item_name, i.item_code, COUNT(*) AS qty_sold, COALESCE(SUM(ii.net_weight),0) AS total_net_weight,
                    COALESCE(SUM(ii.line_total),0) AS total_sales
             FROM invoice_items ii
             JOIN invoices inv ON inv.id = ii.invoice_id
             LEFT JOIN items i ON i.id = ii.item_id
             WHERE inv.branch_id = :b AND inv.status = 'completed' AND DATE(inv.invoice_date) BETWEEN :from AND :to
             GROUP BY ii.item_id, i.name, i.item_code ORDER BY total_sales DESC"
        );
        $stmt->execute(['b' => $this->branchId($claims), 'from' => $from, 'to' => $to]);
        Response::json($stmt->fetchAll());
    }

    public function metalWiseSales(): void
    {
        $claims = $this->guard();
        [$from, $to] = $this->dateRange();
        $stmt = $this->pdo->prepare(
            "SELECT mt.name AS metal_name, COUNT(*) AS line_count, COALESCE(SUM(ii.net_weight),0) AS total_net_weight,
                    COALESCE(SUM(ii.line_total),0) AS total_sales
             FROM invoice_items ii
             JOIN invoices inv ON inv.id = ii.invoice_id
             JOIN metal_types mt ON mt.id = ii.metal_type_id
             WHERE inv.branch_id = :b AND inv.status = 'completed' AND DATE(inv.invoice_date) BETWEEN :from AND :to
             GROUP BY mt.id, mt.name ORDER BY total_sales DESC"
        );
        $stmt->execute(['b' => $this->branchId($claims), 'from' => $from, 'to' => $to]);
        Response::json($stmt->fetchAll());
    }

    public function purityWiseSales(): void
    {
        $claims = $this->guard();
        [$from, $to] = $this->dateRange();
        $stmt = $this->pdo->prepare(
            "SELECT p.karat_label, mt.name AS metal_name, COUNT(*) AS line_count, COALESCE(SUM(ii.net_weight),0) AS total_net_weight,
                    COALESCE(SUM(ii.line_total),0) AS total_sales
             FROM invoice_items ii
             JOIN invoices inv ON inv.id = ii.invoice_id
             JOIN purities p ON p.id = ii.purity_id
             JOIN metal_types mt ON mt.id = p.metal_type_id
             WHERE inv.branch_id = :b AND inv.status = 'completed' AND DATE(inv.invoice_date) BETWEEN :from AND :to
             GROUP BY p.id, p.karat_label, mt.name ORDER BY total_sales DESC"
        );
        $stmt->execute(['b' => $this->branchId($claims), 'from' => $from, 'to' => $to]);
        Response::json($stmt->fetchAll());
    }

    public function stockValuation(): void
    {
        $claims = $this->guard();
        $stmt = $this->pdo->prepare(
            "SELECT c.name AS category_name, mt.name AS metal_name, COUNT(*) AS pieces, COALESCE(SUM(ip.net_weight),0) AS total_net_weight,
                    COALESCE(SUM(ip.purchase_cost),0) AS total_valuation
             FROM item_pieces ip
             JOIN items i ON i.id = ip.item_id
             JOIN categories c ON c.id = i.category_id
             JOIN metal_types mt ON mt.id = i.metal_type_id
             WHERE ip.branch_id = :b AND ip.status = 'in_stock'
             GROUP BY c.id, c.name, mt.id, mt.name ORDER BY total_valuation DESC"
        );
        $stmt->execute(['b' => $this->branchId($claims)]);
        Response::json($stmt->fetchAll());
    }

    public function lowStock(): void
    {
        $claims = $this->guard();
        $threshold = (int) ($_GET['threshold'] ?? 2);
        $stmt = $this->pdo->prepare(
            "SELECT i.id, i.name, i.item_code, COUNT(ip.id) AS pieces_in_stock
             FROM items i LEFT JOIN item_pieces ip ON ip.item_id = i.id AND ip.status = 'in_stock' AND ip.branch_id = :b
             WHERE i.is_active = 1
             GROUP BY i.id, i.name, i.item_code
             HAVING pieces_in_stock <= :threshold
             ORDER BY pieces_in_stock ASC"
        );
        $stmt->execute(['b' => $this->branchId($claims), 'threshold' => $threshold]);
        Response::json($stmt->fetchAll());
    }

    public function customerOutstanding(): void
    {
        $this->guard();
        $stmt = $this->pdo->query(
            "SELECT c.id, c.name, c.mobile, cl.balance_after AS outstanding
             FROM customers c
             JOIN customer_ledger cl ON cl.id = (SELECT MAX(id) FROM customer_ledger WHERE customer_id = c.id)
             WHERE cl.balance_after > 0 ORDER BY cl.balance_after DESC"
        );
        Response::json($stmt->fetchAll());
    }

    public function supplierOutstanding(): void
    {
        $this->guard();
        $stmt = $this->pdo->query(
            "SELECT s.id, s.name, sl.balance_after AS payable
             FROM suppliers s
             JOIN supplier_ledger sl ON sl.id = (SELECT MAX(id) FROM supplier_ledger WHERE supplier_id = s.id)
             WHERE sl.balance_after > 0 ORDER BY sl.balance_after DESC"
        );
        Response::json($stmt->fetchAll());
    }

    public function expenseReport(): void
    {
        $claims = $this->guard();
        [$from, $to] = $this->dateRange();
        $stmt = $this->pdo->prepare(
            "SELECT ec.name AS category, COALESCE(SUM(e.amount),0) AS total
             FROM expenses e JOIN expense_categories ec ON ec.id = e.category_id
             WHERE e.branch_id = :b AND e.expense_date BETWEEN :from AND :to
             GROUP BY ec.id, ec.name ORDER BY total DESC"
        );
        $stmt->execute(['b' => $this->branchId($claims), 'from' => $from, 'to' => $to]);
        Response::json($stmt->fetchAll());
    }

    public function incomeReport(): void
    {
        $claims = $this->guard();
        [$from, $to] = $this->dateRange();
        $stmt = $this->pdo->prepare(
            "SELECT category, COALESCE(SUM(amount),0) AS total
             FROM other_income WHERE branch_id = :b AND income_date BETWEEN :from AND :to
             GROUP BY category ORDER BY total DESC"
        );
        $stmt->execute(['b' => $this->branchId($claims), 'from' => $from, 'to' => $to]);
        Response::json($stmt->fetchAll());
    }

    public function profitLoss(): void
    {
        $claims = $this->guard();
        [$from, $to] = $this->dateRange();
        $branchId = $this->branchId($claims);

        $sales = $this->pdo->prepare(
            "SELECT COALESCE(SUM(grand_total),0) FROM invoices WHERE branch_id = :b AND status = 'completed' AND DATE(invoice_date) BETWEEN :from AND :to"
        );
        $sales->execute(['b' => $branchId, 'from' => $from, 'to' => $to]);

        $cogs = $this->pdo->prepare(
            "SELECT COALESCE(SUM(ip.purchase_cost),0) FROM invoice_items ii
             JOIN invoices inv ON inv.id = ii.invoice_id
             JOIN item_pieces ip ON ip.id = ii.piece_id
             WHERE inv.branch_id = :b AND inv.status = 'completed' AND DATE(inv.invoice_date) BETWEEN :from AND :to"
        );
        $cogs->execute(['b' => $branchId, 'from' => $from, 'to' => $to]);

        $expenses = $this->pdo->prepare("SELECT COALESCE(SUM(amount),0) FROM expenses WHERE branch_id = :b AND expense_date BETWEEN :from AND :to");
        $expenses->execute(['b' => $branchId, 'from' => $from, 'to' => $to]);

        $otherIncome = $this->pdo->prepare("SELECT COALESCE(SUM(amount),0) FROM other_income WHERE branch_id = :b AND income_date BETWEEN :from AND :to");
        $otherIncome->execute(['b' => $branchId, 'from' => $from, 'to' => $to]);

        $salesTotal = (float) $sales->fetchColumn();
        $cogsTotal = (float) $cogs->fetchColumn();
        $expensesTotal = (float) $expenses->fetchColumn();
        $otherIncomeTotal = (float) $otherIncome->fetchColumn();
        $grossProfit = $salesTotal - $cogsTotal;
        $netProfit = $grossProfit + $otherIncomeTotal - $expensesTotal;

        Response::json([
            'date_from' => $from, 'date_to' => $to, 'sales' => $salesTotal, 'cost_of_goods_sold' => $cogsTotal,
            'gross_profit' => $grossProfit, 'other_income' => $otherIncomeTotal, 'expenses' => $expensesTotal, 'net_profit' => $netProfit,
        ]);
    }

    public function metalMovement(): void
    {
        $claims = $this->guard();
        [$from, $to] = $this->dateRange();
        $branchId = $this->branchId($claims);

        $purchased = $this->pdo->prepare(
            "SELECT mt.name AS metal_name, COALESCE(SUM(pi.net_weight * pi.quantity),0) AS weight
             FROM purchase_items pi JOIN purchases p ON p.id = pi.purchase_id JOIN metal_types mt ON mt.id = pi.metal_type_id
             WHERE p.branch_id = :b AND p.purchase_date BETWEEN :from AND :to
             GROUP BY mt.id, mt.name"
        );
        $purchased->execute(['b' => $branchId, 'from' => $from, 'to' => $to]);

        $sold = $this->pdo->prepare(
            "SELECT mt.name AS metal_name, COALESCE(SUM(ii.net_weight),0) AS weight
             FROM invoice_items ii JOIN invoices inv ON inv.id = ii.invoice_id JOIN metal_types mt ON mt.id = ii.metal_type_id
             WHERE inv.branch_id = :b AND inv.status = 'completed' AND DATE(inv.invoice_date) BETWEEN :from AND :to
             GROUP BY mt.id, mt.name"
        );
        $sold->execute(['b' => $branchId, 'from' => $from, 'to' => $to]);

        Response::json(['purchased' => $purchased->fetchAll(), 'sold' => $sold->fetchAll()]);
    }

    public function oldGoldExchangeReport(): void
    {
        $claims = $this->guard();
        [$from, $to] = $this->dateRange();
        $stmt = $this->pdo->prepare(
            "SELECT oge.*, c.name AS customer_name FROM old_gold_exchanges oge JOIN customers c ON c.id = oge.customer_id
             WHERE oge.branch_id = :b AND DATE(oge.created_at) BETWEEN :from AND :to ORDER BY oge.id DESC"
        );
        $stmt->execute(['b' => $this->branchId($claims), 'from' => $from, 'to' => $to]);
        $rows = $stmt->fetchAll();
        Response::json(['rows' => $rows, 'total_fine_weight' => array_sum(array_column($rows, 'fine_weight')), 'total_valuation' => array_sum(array_column($rows, 'valuation_amount'))]);
    }

    public function dayClosingReport(): void
    {
        $claims = $this->guard();
        [$from, $to] = $this->dateRange();
        $stmt = $this->pdo->prepare(
            "SELECT * FROM cash_sessions WHERE branch_id = :b AND session_date BETWEEN :from AND :to ORDER BY session_date DESC"
        );
        $stmt->execute(['b' => $this->branchId($claims), 'from' => $from, 'to' => $to]);
        Response::json($stmt->fetchAll());
    }
}
