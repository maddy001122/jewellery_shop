<?php

namespace App\Helpers;

class Validator
{
    public static function isValidPhone(?string $v): bool
    {
        if ($v === null || $v === '') return true;
        return (bool) preg_match('/^[0-9]{10}$/', $v);
    }

    public static function isValidPincode(?string $v): bool
    {
        if ($v === null || $v === '') return true;
        return (bool) preg_match('/^[0-9]{6}$/', $v);
    }

    public static function isValidGstin(?string $v): bool
    {
        if ($v === null || $v === '') return true;
        return (bool) preg_match('/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/', $v);
    }

    public static function requireFields(array $data, array $fields): ?string
    {
        foreach ($fields as $field) {
            if (!array_key_exists($field, $data) || $data[$field] === null || $data[$field] === '') {
                return "Field '{$field}' is required";
            }
        }
        return null;
    }

    public static function isPositiveDecimal(mixed $v): bool
    {
        return is_numeric($v) && (float) $v >= 0;
    }
}
