<?php

namespace App\Services;

/**
 * Pure, server-authoritative jewellery price breakup engine. No PDO — callers
 * resolve rate_per_gram (MetalRateService) and tax rates (tax_codes) first and
 * pass them in, so this class is trivially unit-testable and safely mirrored
 * client-side for instant UI feedback (the server re-runs this exact logic on
 * invoice completion — the client-side copy is never trusted for the stored total).
 *
 * Per line, in this fixed order (see schema.sql header for why these must
 * never be double-counted):
 *   metal_value   = net_weight * rate_per_gram
 *   wastage_value = (net_weight * wastage_percent/100) * rate_per_gram   [a CHARGE — see WeightCalculator/PieceMovementService for the separate PHYSICAL stock deduction]
 *   making_charge = per_gram: value*net_weight | percent_of_value: value%*metal_value | fixed_per_item: value
 *   line_subtotal = metal_value + wastage_value + making_charge + stone_charges + other_charges
 *   - item discount -> - proportional share of bill discount -> taxable_amount
 *   tax: exclusive -> add CGST+SGST or IGST on top; inclusive -> back it out of the already-entered price
 */
class BillingCalculationService
{
    /**
     * @param array $lines each: ['key','net_weight','rate_per_gram','wastage_percent',
     *   'making_charge_method','making_charge_value','stone_charges','other_charges',
     *   'discount_type','discount_value','cgst_rate','sgst_rate','igst_rate']
     * @param array $billOptions ['tax_mode' => 'exclusive'|'inclusive', 'is_interstate' => bool,
     *   'bill_discount_type' => 'none'|'percent'|'fixed', 'bill_discount_value' => float,
     *   'fixed_bill_making_charge' => float, 'fixed_bill_making_charge_tax' => ['cgst_rate',...] ]
     */
    public static function calculate(array $lines, array $billOptions): array
    {
        $taxMode = $billOptions['tax_mode'] ?? 'exclusive';
        $isInterstate = (bool) ($billOptions['is_interstate'] ?? false);

        $computedLines = [];
        foreach ($lines as $line) {
            $computedLines[] = self::computeLineBase($line, $isInterstate);
        }

        $fixedBillMaking = (float) ($billOptions['fixed_bill_making_charge'] ?? 0);
        if ($fixedBillMaking > 0) {
            $computedLines[] = self::computeLineBase(array_merge(
                ['key' => '__fixed_bill_making_charge', 'net_weight' => 0, 'rate_per_gram' => 0, 'wastage_percent' => 0,
                 'making_charge_method' => 'fixed_per_item', 'making_charge_value' => $fixedBillMaking,
                 'stone_charges' => 0, 'other_charges' => 0, 'discount_type' => 'none', 'discount_value' => 0],
                $billOptions['fixed_bill_making_charge_tax'] ?? []
            ), $isInterstate);
        }

        $totalBeforeBillDiscount = array_sum(array_column($computedLines, 'line_after_item_discount'));
        $billDiscountType = $billOptions['bill_discount_type'] ?? 'none';
        $billDiscountValue = (float) ($billOptions['bill_discount_value'] ?? 0);
        $billDiscountAmount = 0.0;
        if ($billDiscountType === 'percent') {
            $billDiscountAmount = round($totalBeforeBillDiscount * $billDiscountValue / 100, 2);
        } elseif ($billDiscountType === 'fixed') {
            $billDiscountAmount = min($billDiscountValue, $totalBeforeBillDiscount);
        }

        $itemDiscountTotal = 0.0;
        $subtotalMetal = 0.0;
        $subtotalWastage = 0.0;
        $subtotalMaking = 0.0;
        $subtotalStone = 0.0;
        $subtotalOther = 0.0;
        $taxableTotal = 0.0;
        $cgstTotal = 0.0;
        $sgstTotal = 0.0;
        $igstTotal = 0.0;
        $grandRaw = 0.0;
        $finalLines = [];

        foreach ($computedLines as $line) {
            $billShare = $totalBeforeBillDiscount > 0
                ? round($billDiscountAmount * ($line['line_after_item_discount'] / $totalBeforeBillDiscount), 2)
                : 0.0;
            $taxBase = max(0, $line['line_after_item_discount'] - $billShare);

            if ($taxMode === 'inclusive') {
                $rateSum = $isInterstate ? $line['igst_rate'] : ($line['cgst_rate'] + $line['sgst_rate']);
                $taxableAmount = round($taxBase / (1 + $rateSum / 100), 2);
                $taxAmount = round($taxBase - $taxableAmount, 2);
                $lineTotal = $taxBase;
            } else {
                $taxableAmount = $taxBase;
                $cgstAmt = $isInterstate ? 0 : round($taxableAmount * $line['cgst_rate'] / 100, 2);
                $sgstAmt = $isInterstate ? 0 : round($taxableAmount * $line['sgst_rate'] / 100, 2);
                $igstAmt = $isInterstate ? round($taxableAmount * $line['igst_rate'] / 100, 2) : 0;
                $taxAmount = $cgstAmt + $sgstAmt + $igstAmt;
                $lineTotal = round($taxableAmount + $taxAmount, 2);
            }

            if ($taxMode === 'inclusive') {
                $cgstAmt = $isInterstate ? 0 : round($taxAmount * ($line['cgst_rate'] / max(0.0001, $line['cgst_rate'] + $line['sgst_rate'])), 2);
                $sgstAmt = $isInterstate ? 0 : round($taxAmount - $cgstAmt, 2);
                $igstAmt = $isInterstate ? $taxAmount : 0;
            }

            $itemDiscountTotal += $line['discount_amount'];
            $subtotalMetal += $line['metal_value'];
            $subtotalWastage += $line['wastage_value'];
            $subtotalMaking += $line['making_charge_amount'];
            $subtotalStone += $line['stone_charges'];
            $subtotalOther += $line['other_charges'];
            $taxableTotal += $taxableAmount;
            $cgstTotal += $cgstAmt;
            $sgstTotal += $sgstAmt;
            $igstTotal += $igstAmt;
            $grandRaw += $lineTotal;

            $finalLines[] = array_merge($line, [
                'bill_discount_share' => $billShare,
                'taxable_amount' => $taxableAmount,
                'cgst_amount' => $cgstAmt,
                'sgst_amount' => $sgstAmt,
                'igst_amount' => $igstAmt,
                'line_total' => $lineTotal,
            ]);
        }

        $grandTotal = round($grandRaw, 0);
        $roundOff = round($grandTotal - $grandRaw, 2);

        return [
            'lines' => $finalLines,
            'subtotal_metal_value' => round($subtotalMetal, 2),
            'subtotal_wastage_value' => round($subtotalWastage, 2),
            'subtotal_making_charges' => round($subtotalMaking, 2),
            'subtotal_stone_charges' => round($subtotalStone, 2),
            'subtotal_other_charges' => round($subtotalOther, 2),
            'item_discount_total' => round($itemDiscountTotal, 2),
            'bill_discount_amount' => round($billDiscountAmount, 2),
            'taxable_amount' => round($taxableTotal, 2),
            'cgst_amount' => round($cgstTotal, 2),
            'sgst_amount' => round($sgstTotal, 2),
            'igst_amount' => round($igstTotal, 2),
            'round_off' => $roundOff,
            'grand_total' => $grandTotal,
        ];
    }

    private static function computeLineBase(array $line, bool $isInterstate): array
    {
        $netWeight = (float) ($line['net_weight'] ?? 0);
        $ratePerGram = (float) ($line['rate_per_gram'] ?? 0);
        $wastagePercent = (float) ($line['wastage_percent'] ?? 0);

        $metalValue = round($netWeight * $ratePerGram, 2);
        $wastageWeight = WeightCalculator::wastageWeight($netWeight, $wastagePercent);
        $wastageValue = round($wastageWeight * $ratePerGram, 2);

        $method = $line['making_charge_method'] ?? 'per_gram';
        $mcValue = (float) ($line['making_charge_value'] ?? 0);
        $makingChargeAmount = match ($method) {
            'per_gram' => round($mcValue * $netWeight, 2),
            'percent_of_value' => round($metalValue * $mcValue / 100, 2),
            'fixed_per_item' => round($mcValue, 2),
            default => 0.0,
        };

        $stoneCharges = round((float) ($line['stone_charges'] ?? 0), 2);
        $otherCharges = round((float) ($line['other_charges'] ?? 0), 2);
        $lineSubtotal = round($metalValue + $wastageValue + $makingChargeAmount + $stoneCharges + $otherCharges, 2);

        $discountType = $line['discount_type'] ?? 'none';
        $discountValue = (float) ($line['discount_value'] ?? 0);
        $discountAmount = match ($discountType) {
            'percent' => round($lineSubtotal * $discountValue / 100, 2),
            'fixed' => min($discountValue, $lineSubtotal),
            default => 0.0,
        };

        return [
            'key' => $line['key'] ?? null,
            'net_weight' => $netWeight,
            'rate_per_gram' => $ratePerGram,
            'wastage_percent' => $wastagePercent,
            'wastage_weight' => $wastageWeight,
            'metal_value' => $metalValue,
            'wastage_value' => $wastageValue,
            'making_charge_method' => $method,
            'making_charge_value' => $mcValue,
            'making_charge_amount' => $makingChargeAmount,
            'stone_charges' => $stoneCharges,
            'other_charges' => $otherCharges,
            'line_subtotal' => $lineSubtotal,
            'discount_type' => $discountType,
            'discount_value' => $discountValue,
            'discount_amount' => $discountAmount,
            'line_after_item_discount' => round($lineSubtotal - $discountAmount, 2),
            'cgst_rate' => (float) ($line['cgst_rate'] ?? 0),
            'sgst_rate' => (float) ($line['sgst_rate'] ?? 0),
            'igst_rate' => (float) ($line['igst_rate'] ?? 0),
        ];
    }
}
