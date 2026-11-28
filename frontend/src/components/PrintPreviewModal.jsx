import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { Printer, X } from 'lucide-react';
import { Button } from './Button.jsx';
import { ThermalTemplate } from '../print/ThermalTemplate.jsx';
import { A4Template } from '../print/A4Template.jsx';

export function PrintPreviewModal({ invoice, onClose }) {
  const [format, setFormat] = useState('a4');

  const doPrint = () => {
    document.body.classList.add('has-print-modal');
    window.print();
    setTimeout(() => document.body.classList.remove('has-print-modal'), 500);
  };

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        onClose?.();
      } else if (e.key === 'F2') {
        e.preventDefault();
        doPrint();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [onClose]);

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-ink/50 p-3 sm:p-5 backdrop-blur-[2px] print:static print:block print:bg-transparent print:p-0"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose?.();
      }}
    >
      <div
        className={`flex max-h-[92vh] w-[96vw] flex-col overflow-hidden rounded-2xl border border-border bg-surface-alt shadow-elevated transition-all print:max-h-none print:w-auto print:max-w-none print:rounded-none print:border-none print:bg-transparent print:shadow-none ${
          format === 'a4' ? 'max-w-[840px]' : 'max-w-md'
        }`}
      >
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border bg-surface px-4 py-3 print:hidden">
          <div className="flex gap-1.5 rounded-xl border border-border bg-surface-alt p-1">
            <Button size="sm" variant={format === 'thermal' ? 'primary' : 'ghost'} onClick={() => setFormat('thermal')}>
              Thermal (80mm)
            </Button>
            <Button size="sm" variant={format === 'a4' ? 'primary' : 'ghost'} onClick={() => setFormat('a4')}>
              A4 GST Invoice
            </Button>
          </div>
          <div className="flex gap-2">
            <Button size="sm" icon={<Printer size={14} />} onClick={doPrint}>Print (F2)</Button>
            <Button size="sm" variant="secondary" icon={<X size={14} />} onClick={onClose}>Close</Button>
          </div>
        </div>

        <div id="print-area" className="min-w-0 flex-1 overflow-auto p-3 sm:p-4 print:overflow-visible print:p-0">
          {format === 'thermal' ? <ThermalTemplate invoice={invoice} /> : <A4Template invoice={invoice} />}
        </div>
      </div>
    </div>,
    document.body
  );
}
