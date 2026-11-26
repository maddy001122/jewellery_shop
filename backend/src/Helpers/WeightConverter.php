<?php

namespace App\Helpers;

/**
 * Canonical storage/calculation unit is always grams (DECIMAL(15,3)).
 * Only used at the UI edges to accept/display mg, kg, carat, or Pavan.
 */
class WeightConverter
{
    private const FACTORS_TO_GRAM = [
        'mg' => 0.001,
        'g' => 1.0,
        'kg' => 1000.0,
        'ct' => 0.2,
        'pavan' => 8.0,
    ];

    public static function toGrams(float $value, string $fromUnit): float
    {
        $unit = strtolower($fromUnit);
        if (!isset(self::FACTORS_TO_GRAM[$unit])) {
            throw new \InvalidArgumentException("Unknown weight unit: {$fromUnit}");
        }
        return round($value * self::FACTORS_TO_GRAM[$unit], 3);
    }

    public static function fromGrams(float $grams, string $toUnit): float
    {
        $unit = strtolower($toUnit);
        if (!isset(self::FACTORS_TO_GRAM[$unit])) {
            throw new \InvalidArgumentException("Unknown weight unit: {$toUnit}");
        }
        return round($grams / self::FACTORS_TO_GRAM[$unit], 3);
    }
}
