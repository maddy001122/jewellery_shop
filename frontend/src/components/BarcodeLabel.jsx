import { useEffect, useRef } from 'react';
import JsBarcode from 'jsbarcode';
import { inr } from '../utils/format.js';

/** Estimate the making-charge amount shown on a label — same formula as BillingCalculationService, display-only. */
function estimateMakingCharge(piece) {
  const method = piece.making_charge_method;
  const value = Number(piece.making_charge_value || 0);
  const netWeight = Number(piece.net_weight || 0);
  if (method === 'per_gram') return value * netWeight;
  if (method === 'percent_of_value') {
    const rate = Number(piece.selling_rate || piece.live_rate_per_gram || 0);
    return (netWeight * rate * value) / 100;
  }
  if (method === 'fixed_per_item') return value;
  return 0;
}

function estimatePrice(piece) {
  if (Number(piece.selling_price) > 0) return Number(piece.selling_price);
  const rate = Number(piece.selling_rate || piece.live_rate_per_gram || 0);
  const netWeight = Number(piece.net_weight || 0);
  return netWeight * rate + estimateMakingCharge(piece) + Number(piece.stone_charges || 0);
}

/**
 * One physical jewellery tag — sized in real mm so the print `@page` size and this element
 * agree exactly. Field visibility is fully configurable (`fields`); barcode text itself comes
 * from JsBarcode's own `displayValue`, not a separate text field.
 */
export function BarcodeLabel({ piece, shopName, fields, widthMm = 50, heightMm = 25 }) {
  const svgRef = useRef(null);

  useEffect(() => {
    if (svgRef.current && piece?.barcode) {
      try {
        JsBarcode(svgRef.current, piece.barcode, {
          format: 'CODE128',
          width: 1,
          height: Math.max(8, heightMm * 1.6),
          displayValue: true,
          fontSize: Math.max(5, heightMm * 0.6),
          margin: 0,
        });
      } catch (e) {
        // eslint-disable-next-line no-console
        console.error('Barcode render failed for', piece.barcode, e);
      }
    }
  }, [piece?.barcode, heightMm]);

  const fs = {
    shop: Math.max(1.6, heightMm * 0.11),
    name: Math.max(1.8, heightMm * 0.13),
    meta: Math.max(1.5, heightMm * 0.1),
  };

  return (
    <div
      className="barcode-label-sticker"
      style={{ width: `${widthMm}mm`, height: `${heightMm}mm`, padding: `${heightMm * 0.06}mm ${widthMm * 0.04}mm` }}
    >
      {fields.shop_name && shopName && (
        <div className="bl-line" style={{ fontSize: `${fs.shop}mm`, fontWeight: 800, textTransform: 'uppercase' }}>
          {shopName}
        </div>
      )}
      {fields.product_name && (
        <div className="bl-line" style={{ fontSize: `${fs.name}mm`, fontWeight: 700 }}>
          {piece.item_name}
        </div>
      )}
      {fields.product_code && (
        <div className="bl-line" style={{ fontSize: `${fs.meta}mm` }}>
          {piece.item_code}
          {piece.huid ? ` · ${piece.huid}` : ''}
        </div>
      )}

      <div className="bl-barcode-wrap">
        <svg ref={svgRef} style={{ maxWidth: `${widthMm * 0.92}mm`, maxHeight: `${heightMm * 0.45}mm` }} />
      </div>

      <div className="bl-line bl-meta-row" style={{ fontSize: `${fs.meta}mm` }}>
        {fields.purity && <span>{piece.karat_label}</span>}
        {fields.gross_weight && <span>G {Number(piece.gross_weight).toFixed(3)}g</span>}
        {fields.net_weight && <span>N {Number(piece.net_weight).toFixed(3)}g</span>}
      </div>

      {(fields.making_charges || fields.selling_price) && (
        <div className="bl-line bl-price-row" style={{ fontSize: `${fs.name}mm`, fontWeight: 800 }}>
          {fields.making_charges && <span>MC {inr(estimateMakingCharge(piece))}</span>}
          {fields.selling_price && <span>{inr(estimatePrice(piece))}</span>}
        </div>
      )}
    </div>
  );
}
