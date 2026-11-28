<?php

namespace App\Services;

use PDO;

/**
 * Old gold exchange valuation. Purity is applied EXACTLY ONCE:
 *   fine_weight = net_weight * (touch_percent/100) * (1 - melting_deduction_percent/100)
 *   valuation   = fine_weight * pure_24k_rate_per_gram
 */
class OldGoldExchangeService
{
    public function __construct(private PDO $pdo, private MetalRateService $rates, private RawMetalLedgerService $rawMetal) {}

    public function createExchange(array $input, int $actorId): array
    {
        $grossWeight = (float) $input['gross_weight'];
        $stoneWeight = (float) ($input['stone_weight'] ?? 0);
        $netWeight = WeightCalculator::netWeight($grossWeight, $stoneWeight);
        $touchPercent = (float) $input['touch_percent'];
        $meltingDeductionPercent = (float) ($input['melting_deduction_percent'] ?? SettingsService::getFloat($this->pdo, 'old_gold_melting_deduction_default_percent', 2));

        $fineWeight = round($netWeight * ($touchPercent / 100) * (1 - $meltingDeductionPercent / 100), 3);

        $metalTypeId = (int) $input['metal_type_id'];
        $pure24kPurityId = $this->findPurePurityId($metalTypeId);
        $ratePerGram = $this->rates->getCurrentRate($pure24kPurityId);
        $valuationAmount = round($fineWeight * $ratePerGram, 2);
        $customerId = !empty($input['customer_id']) ? (int) $input['customer_id'] : null;
        $itemDescription = !empty($input['item_description']) ? trim((string) $input['item_description']) : null;

        $ownTx = !$this->pdo->inTransaction();
        if ($ownTx) {
            $this->pdo->beginTransaction();
        }
        try {
            $exchangeNo = 'OGE' . date('ymd') . '-' . random_int(1000, 9999);
            $this->pdo->prepare(
                'INSERT INTO old_gold_exchanges
                 (exchange_no, branch_id, customer_id, metal_type_id, item_description, gross_weight, stone_weight, net_weight,
                  touch_percent, melting_deduction_percent, fine_weight, rate_basis, rate_per_gram_used, valuation_amount, created_by)
                 VALUES (:no, :branch, :cust, :metal, :desc, :gross, :stone, :net, :touch, :melt, :fine, \'pure_24k\', :rate, :val, :actor)'
            )->execute([
                'no' => $exchangeNo,
                'branch' => $input['branch_id'],
                'cust' => $customerId,
                'metal' => $metalTypeId,
                'desc' => $itemDescription,
                'gross' => $grossWeight,
                'stone' => $stoneWeight,
                'net' => $netWeight,
                'touch' => $touchPercent,
                'melt' => $meltingDeductionPercent,
                'fine' => $fineWeight,
                'rate' => $ratePerGram,
                'val' => $valuationAmount,
                'actor' => $actorId,
            ]);
            $exchangeId = (int) $this->pdo->lastInsertId();

            $this->rawMetal->applyMovement(
                (int) $input['branch_id'], $metalTypeId, null, 'old_gold_unverified', $netWeight,
                'old_gold_received', 'old_gold_exchanges', $exchangeId, $actorId
            );

            if ($ownTx) {
                $this->pdo->commit();
            }
        } catch (\Throwable $e) {
            if ($ownTx && $this->pdo->inTransaction()) {
                $this->pdo->rollBack();
            }
            throw $e;
        }

        $stmt = $this->pdo->prepare('SELECT oge.*, mt.name AS metal_name FROM old_gold_exchanges oge LEFT JOIN metal_types mt ON mt.id = oge.metal_type_id WHERE oge.id = :id');
        $stmt->execute(['id' => $exchangeId]);
        return $stmt->fetch();
    }

    private function findPurePurityId(int $metalTypeId): int
    {
        $stmt = $this->pdo->prepare('SELECT id FROM purities WHERE metal_type_id = :m ORDER BY fineness_permille DESC LIMIT 1');
        $stmt->execute(['m' => $metalTypeId]);
        $id = $stmt->fetchColumn();
        if (!$id) {
            throw new \RuntimeException('No purity configured for this metal type');
        }
        return (int) $id;
    }
}
