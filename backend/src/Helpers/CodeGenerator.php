<?php

namespace App\Helpers;

class CodeGenerator
{
    public static function fromId(string $prefix, int $id): string
    {
        return $prefix . str_pad((string) $id, 5, '0', STR_PAD_LEFT);
    }

    /** Random-ish unique barcode for a serialized jewellery piece: ITEM_CODE + zero-padded piece id, generated post-insert like fromId(). */
    public static function pieceBarcode(string $itemCode, int $pieceId): string
    {
        return $itemCode . '-' . str_pad((string) $pieceId, 6, '0', STR_PAD_LEFT);
    }
}
