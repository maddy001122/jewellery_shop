<?php

namespace App\Controllers;

use App\Helpers\Paginator;
use App\Helpers\Response;
use App\Middleware\JwtAuthMiddleware;
use App\Middleware\PermissionMiddleware;
use App\Services\SupplierLedgerService;
use App\Services\WeightCalculator;
use PDO;

/** A purchase entry creates one item_pieces row per physical piece received, keeping historical cost/rate/purity & optional selling rate. */
class PurchaseController
{
    public function __construct(private PDO $pdo) {}

    public function index(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        $branchId = $_GET['branch_id'] ?? $claims['branch_id'];
        $search = trim((string) ($_GET['search'] ?? ''));
        $supplierId = $_GET['supplier_id'] ?? null;

        $where = ['p.branch_id = :b'];
        $params = ['b' => $branchId];
        if ($supplierId) {
            $where[] = 'p.supplier_id = :sup';
            $params['sup'] = $supplierId;
        }
        if ($search !== '') {
            $where[] = '(p.purchase_invoice_no LIKE :s1 OR s.name LIKE :s2 OR p.purchase_date LIKE :s3)';
            $params['s1'] = $params['s2'] = $params['s3'] = "%{$search}%";
        }
        $whereSql = 'WHERE ' . implode(' AND ', $where);
        $joins = 'FROM purchases p LEFT JOIN suppliers s ON s.id = p.supplier_id';

        Response::json(Paginator::paginate(
            $this->pdo,
            "SELECT COUNT(*) {$joins} {$whereSql}",
            "SELECT p.*, s.name AS supplier_name,
                    (SELECT COALESCE(SUM(pi.quantity), 0) FROM purchase_items pi WHERE pi.purchase_id = p.id) AS total_quantity
             {$joins} {$whereSql} ORDER BY p.id DESC",
            $params,
            10
        ));
    }

    public function show(string $id): void
    {
        JwtAuthMiddleware::authenticate();
        $stmt = $this->pdo->prepare('SELECT * FROM purchases WHERE id = :id');
        $stmt->execute(['id' => $id]);
        $purchase = $stmt->fetch();
        if (!$purchase) {
            Response::error('Not found', 404);
        }
        $items = $this->pdo->prepare('SELECT * FROM purchase_items WHERE purchase_id = :id');
        $items->execute(['id' => $id]);
        $purchase['items'] = $items->fetchAll();
        Response::json($purchase);
    }

    public function store(): void
    {
        $claims = JwtAuthMiddleware::authenticate();
        PermissionMiddleware::require($claims, 'inventory.manage');
        $data = json_decode(file_get_contents('php://input'), true) ?? [];
        $branchId = $data['branch_id'] ?? $claims['branch_id'];
        $ledger = new SupplierLedgerService($this->pdo);

        $this->pdo->beginTransaction();
        try {
            $totalAmount = 0.0;
            foreach (($data['items'] ?? []) as $line) {
                $totalAmount += (float) $line['line_total'];
            }
            $paidAmount = (float) ($data['paid_amount'] ?? 0);

            $this->pdo->prepare(
                'INSERT INTO purchases (purchase_invoice_no, branch_id, supplier_id, purchase_date, total_amount, paid_amount, due_amount, created_by)
                 VALUES (:no, :b, :s, :d, :t, :p, :due, :u)'
            )->execute([
                'no' => $data['purchase_invoice_no'],
                'b' => $branchId,
                's' => $data['supplier_id'],
                'd' => $data['purchase_date'],
                't' => $totalAmount,
                'p' => $paidAmount,
                'due' => round($totalAmount - $paidAmount, 2),
                'u' => $claims['sub'],
            ]);
            $purchaseId = (int) $this->pdo->lastInsertId();

            foreach (($data['items'] ?? []) as $line) {
                $netWeight = WeightCalculator::netWeight((float) $line['gross_weight'], (float) ($line['stone_weight'] ?? 0));
                $qty = max(1, (int) ($line['quantity'] ?? 1));
                $barcodePrefix = trim((string) ($line['barcode_prefix'] ?? ''));
                $purchaseRate = (float) ($line['rate_per_gram'] ?? 0);
                $sellingRate = isset($line['selling_rate']) && $line['selling_rate'] !== '' && $line['selling_rate'] !== null
                    ? (float) $line['selling_rate']
                    : null;
                $sellingPrice = isset($line['selling_price']) && $line['selling_price'] !== '' && $line['selling_price'] !== null
                    ? (float) $line['selling_price']
                    : null;

                $this->pdo->prepare(
                    'INSERT INTO purchase_items (purchase_id, item_id, metal_type_id, purity_id, gross_weight, stone_weight, net_weight,
                     quantity, barcode_prefix, rate_per_gram, selling_rate, selling_price, making_charges, tax_amount, other_charges, line_total)
                     VALUES (:p, :item, :metal, :purity, :gross, :stone, :net, :qty, :bp, :rate, :sr, :sp, :making, :tax, :other, :total)'
                )->execute([
                    'p' => $purchaseId,
                    'item' => $line['item_id'],
                    'metal' => $line['metal_type_id'],
                    'purity' => $line['purity_id'],
                    'gross' => $line['gross_weight'],
                    'stone' => $line['stone_weight'] ?? 0,
                    'net' => $netWeight,
                    'qty' => $qty,
                    'bp' => $barcodePrefix !== '' ? $barcodePrefix : null,
                    'rate' => $purchaseRate,
                    'sr' => $sellingRate,
                    'sp' => $sellingPrice,
                    'making' => $line['making_charges'] ?? 0,
                    'tax' => $line['tax_amount'] ?? 0,
                    'other' => $line['other_charges'] ?? 0,
                    'total' => $line['line_total'],
                ]);
                $purchaseItemId = (int) $this->pdo->lastInsertId();

                $itemCode = $this->pdo->prepare('SELECT item_code FROM items WHERE id = :id');
                $itemCode->execute(['id' => $line['item_id']]);
                $code = $itemCode->fetchColumn();

                $costPerPiece = round(((float) $line['line_total']) / $qty, 2);
                for ($i = 0; $i < $qty; $i++) {
                    $this->pdo->prepare(
                        'INSERT INTO item_pieces (item_id, branch_id, barcode, purity_id, gross_weight, stone_weight, net_weight, purchase_cost,
                         purchase_rate, selling_rate, selling_price, source_type, source_ref_table, source_ref_id, supplier_id, bucket, status)
                         VALUES (:item, :branch, :tmp, :purity, :gross, :stone, :net, :cost, :pr, :sr, :sp, \'purchased\', \'purchase_items\', :ref, :sup, \'finished_goods\', \'in_stock\')'
                    )->execute([
                        'item' => $line['item_id'],
                        'branch' => $branchId,
                        'tmp' => 'TMP-' . uniqid() . '-' . $i,
                        'purity' => $line['purity_id'],
                        'gross' => $line['gross_weight'],
                        'stone' => $line['stone_weight'] ?? 0,
                        'net' => $netWeight,
                        'cost' => $costPerPiece,
                        'pr' => $purchaseRate,
                        'sr' => $sellingRate,
                        'sp' => $sellingPrice,
                        'ref' => $purchaseItemId,
                        'sup' => $data['supplier_id'],
                    ]);
                    $pieceId = (int) $this->pdo->lastInsertId();
                    if ($barcodePrefix !== '') {
                        $barcode = $qty === 1 ? $barcodePrefix : ($barcodePrefix . '-' . ($i + 1));
                    } else {
                        $barcode = $code . '-' . str_pad((string) $pieceId, 6, '0', STR_PAD_LEFT);
                    }
                    $this->pdo->prepare('UPDATE item_pieces SET barcode = :b WHERE id = :id')->execute(['b' => $barcode, 'id' => $pieceId]);
                    $this->pdo->prepare(
                        'INSERT INTO piece_movements (piece_id, movement_type, to_status, to_bucket, reference_table, reference_id, created_by)
                         VALUES (:pid, \'purchased_in\', \'in_stock\', \'finished_goods\', \'purchases\', :ref, :actor)'
                    )->execute(['pid' => $pieceId, 'ref' => $purchaseId, 'actor' => $claims['sub']]);
                }
            }

            $ledger->record((int) $data['supplier_id'], 'purchase_due', $totalAmount, $purchaseId, null, (int) $claims['sub']);
            if ($paidAmount > 0) {
                $ledger->record((int) $data['supplier_id'], 'payment_made', $paidAmount, $purchaseId, 'Paid at purchase entry', (int) $claims['sub']);
            }

            $this->pdo->commit();
        } catch (\Throwable $e) {
            $this->pdo->rollBack();
            $msg = str_contains($e->getMessage(), 'Duplicate entry')
                ? 'Duplicate barcode detected. Please use a unique barcode prefix.'
                : $e->getMessage();
            Response::error($msg, 422);
        }

        Response::json(['id' => $purchaseId], 201);
    }
}
