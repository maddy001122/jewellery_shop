import { useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { Button } from './Button.jsx';
import { BarcodeLabel } from './BarcodeLabel.jsx';

/**
 * Print-only CSS sizes the physical page to exactly `labelConfig.perRow` labels across —
 * for a single-label thermal printer leave `perRow` at 1 (page size == one label, the
 * printer's natural feed unit); for a multi-up sheet on a regular printer raise it.
 * Mirrors the reference Adam POS's `@page` + `page-break-after` trick, generalized.
 *
 * Rendered via a portal straight into document.body (like the existing PrintPreviewModal) —
 * `body.has-print-modal #root { display:none }` (index.css) hides the whole app during
 * print, so the print content must live outside #root or it would vanish along with it.
 */
export function BarcodePrintModal({ selections, labelConfig, onClose, onPrinted }) {
  const flattened = useMemo(() => {
    const out = [];
    selections.forEach((sel) => {
      for (let i = 0; i < sel.qty; i++) out.push(sel.piece);
    });
    return out;
  }, [selections]);

  const perRow = Math.max(1, Number(labelConfig.perRow || 1));
  const rows = useMemo(() => {
    const chunks = [];
    for (let i = 0; i < flattened.length; i += perRow) {
      chunks.push(flattened.slice(i, i + perRow));
    }
    return chunks;
  }, [flattened, perRow]);

  const doPrint = () => {
    document.body.classList.add('has-print-modal');
    window.print();
    setTimeout(() => document.body.classList.remove('has-print-modal'), 500);
    // Marks printed the moment Print/F2 is triggered, not after the OS dialog resolves —
    // 'afterprint' isn't reliable enough across embedded/kiosk print contexts to gate on.
    onPrinted?.(flattened.map((p) => p.id));
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'F2') {
        e.preventDefault();
        doPrint();
      }
      if (e.key === 'Escape') onClose?.();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const pageWidthMm = labelConfig.widthMm * perRow;

  return createPortal(
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-4 print:static print:block print:bg-transparent print:p-0">
      <style>{`
        .barcode-label-sticker {
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: flex-start;
          overflow: hidden;
          background: #fff;
          color: #000;
          font-family: Arial, Helvetica, sans-serif;
          text-align: center;
        }
        .barcode-label-sticker .bl-line { line-height: 1.15; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 100%; }
        .barcode-label-sticker .bl-barcode-wrap { display: flex; align-items: center; justify-content: center; width: 100%; overflow: hidden; }
        .barcode-label-sticker .bl-meta-row, .barcode-label-sticker .bl-price-row { display: flex; gap: 2mm; justify-content: center; flex-wrap: nowrap; }

        .barcode-print-sheet { display: none; }
        @media print {
          @page { size: ${pageWidthMm}mm ${labelConfig.heightMm}mm; margin: 0; }
          html, body { margin: 0 !important; padding: 0 !important; background: #fff !important; }
          .barcode-print-screen-only { display: none !important; }
          .barcode-print-sheet { display: block !important; }
          .bc-row {
            width: ${pageWidthMm}mm; height: ${labelConfig.heightMm}mm;
            display: flex; flex-direction: row; align-items: center; justify-content: flex-start;
            page-break-inside: avoid; break-inside: avoid;
          }
          .bc-row:not(:last-child) { page-break-after: always; break-after: page; }
        }
      `}</style>

      {/* Screen view */}
      <div className="barcode-print-screen-only flex max-h-[90vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-border bg-surface shadow-elevated">
        <div className="flex items-center justify-between border-b border-border px-5 py-4">
          <div>
            <h3 className="font-display text-lg font-semibold text-ink">Print Barcode Labels</h3>
            <p className="mt-0.5 text-xs text-ink-soft">
              {flattened.length} label(s) · {labelConfig.widthMm}×{labelConfig.heightMm}mm · press <kbd className="rounded border border-border bg-surface-alt px-1 font-mono">F2</kbd> or click Print
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Button icon={<Printer size={15} />} onClick={doPrint} disabled={!flattened.length}>Print (F2)</Button>
            <button type="button" onClick={onClose} className="rounded-lg p-1.5 text-ink-soft hover:bg-surface-alt hover:text-ink" aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </div>
        <div className="flex flex-wrap gap-3 overflow-y-auto bg-surface-alt p-5">
          {flattened.map((piece, idx) => (
            <div key={`${piece.id}-${idx}`} className="rounded-md border border-border shadow-sm">
              <BarcodeLabel piece={piece} shopName={labelConfig.shopName} fields={labelConfig.fields} widthMm={labelConfig.widthMm} heightMm={labelConfig.heightMm} />
            </div>
          ))}
          {!flattened.length && <p className="text-sm text-ink-soft">No labels selected.</p>}
        </div>
      </div>

      {/* Print-only view */}
      <div className="barcode-print-sheet">
        {rows.map((row, rowIdx) => (
          <div key={rowIdx} className="bc-row">
            {row.map((piece, colIdx) => (
              <BarcodeLabel
                key={`${piece.id}-${rowIdx}-${colIdx}`}
                piece={piece}
                shopName={labelConfig.shopName}
                fields={labelConfig.fields}
                widthMm={labelConfig.widthMm}
                heightMm={labelConfig.heightMm}
              />
            ))}
          </div>
        ))}
      </div>
    </div>,
    document.body
  );
}
