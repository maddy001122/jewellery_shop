import { useState } from 'react';
import { Button } from './Button.jsx';
import { ThermalTemplate } from '../print/ThermalTemplate.jsx';
import { A4Template } from '../print/A4Template.jsx';

export function PrintPreviewModal({ invoice, onClose }) {
  const [format, setFormat] = useState('thermal');

  const doPrint = () => {
    document.body.classList.add('has-print-modal');
    window.print();
    setTimeout(() => document.body.classList.remove('has-print-modal'), 500);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4 print:bg-transparent print:p-0">
      <div className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-surface-alt p-4 shadow-xl print:max-h-none print:w-auto print:rounded-none print:bg-transparent print:p-0 print:shadow-none">
        <div className="mb-3 flex items-center justify-between print:hidden">
          <div className="flex gap-2">
            <Button size="sm" variant={format === 'thermal' ? 'primary' : 'secondary'} onClick={() => setFormat('thermal')}>Thermal (80mm)</Button>
            <Button size="sm" variant={format === 'a4' ? 'primary' : 'secondary'} onClick={() => setFormat('a4')}>A4</Button>
          </div>
          <div className="flex gap-2">
            <Button size="sm" onClick={doPrint}>Print</Button>
            <Button size="sm" variant="secondary" onClick={onClose}>Close</Button>
          </div>
        </div>
        <div id="print-area">
          {format === 'thermal' ? <ThermalTemplate invoice={invoice} /> : <A4Template invoice={invoice} />}
        </div>
      </div>
    </div>
  );
}
