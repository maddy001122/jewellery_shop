<?php

namespace App\Services;

/**
 * The one place net weight / wastage weight are derived. No double counting:
 * wastage is computed from net_weight only, once, and is never re-added into
 * net_weight or re-applied when the making charge method also happens to be
 * "percent_of_value" (that percentage is charged on metal value, a money
 * amount — it does not touch weight at all).
 */
class WeightCalculator
{
    public static function netWeight(float $grossWeight, float $stoneWeight, float $otherWeight = 0): float
    {
        return round($grossWeight - $stoneWeight - $otherWeight, 3);
    }

    public static function wastageWeight(float $netWeight, float $wastagePercent): float
    {
        return round($netWeight * $wastagePercent / 100, 3);
    }
}
