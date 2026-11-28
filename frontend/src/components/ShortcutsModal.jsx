import { Keyboard, Receipt, ArrowRight } from 'lucide-react';
import { Modal } from './Modal.jsx';
import { Button } from './Button.jsx';

export const APP_SHORTCUTS = [
  {
    group: 'Billing Counter (POS)',
    items: [
      { keys: 'F2 / Alt+P', desc: 'Focus Product Search (or Complete & Print inside Payment modal)' },
      { keys: 'F4 / Alt+C', desc: 'Focus Customer Search' },
      { keys: 'F6 / Alt+B', desc: 'Proceed to Payment & Complete Invoice' },
      { keys: 'Alt+O', desc: 'Toggle Inline Old Gold Exchange' },
      { keys: 'Alt+H', desc: 'Hold Current Bill' },
      { keys: 'F8 / Alt+X', desc: 'Clear Current Cart' },
      { keys: 'Enter', desc: 'Select highlighted product/customer or add typed barcode' },
      { keys: '↑ / ↓', desc: 'Navigate product/customer dropdowns & move between cart rows' },
      { keys: '← / →', desc: 'Move smoothly across cart cells (Wastage, Making, Stone, Action)' },
      { keys: 'Esc', desc: 'Close active dropdown or modal' },
    ],
  },
  {
    group: 'Invoice & Print Preview',
    items: [
      { keys: 'F2', desc: 'Print active A4 / Thermal invoice' },
      { keys: 'Esc', desc: 'Close Print Preview' },
    ],
  },
  {
    group: 'Global Showroom',
    items: [
      { keys: 'F1', desc: 'Open Keyboard Shortcuts Guide' },
      { keys: 'Alt+S', desc: 'Toggle Keyboard Shortcuts Guide' },
    ],
  },
];

export function ShortcutsModal({ onClose, onGoBilling }) {
  return (
    <Modal
      title="Keyboard Shortcuts"
      subtitle="All active keyboard shortcuts used across SLJ Jewellery POS"
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <div className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-gold/30 bg-gold-light/60 px-3.5 py-2.5">
          <div className="flex items-center gap-2 text-xs font-medium text-ink">
            <Keyboard size={16} className="text-gold-dark" />
            <span>Use shortcuts directly in the Billing Counter for fast hands-free checkout.</span>
          </div>
          {onGoBilling && (
            <Button size="xs" icon={<Receipt size={13} />} onClick={onGoBilling}>
              Open Billing Screen <ArrowRight size={12} />
            </Button>
          )}
        </div>

        <div className="space-y-4">
          {APP_SHORTCUTS.map((section) => (
            <div key={section.group}>
              <h3 className="mb-2 text-xs font-bold uppercase tracking-wider text-gold-dark">{section.group}</h3>
              <div className="divide-y divide-border/60 rounded-xl border border-border bg-surface">
                {section.items.map((row) => (
                  <div key={row.keys} className="flex items-center justify-between gap-4 px-3 py-2 text-xs">
                    <span className="text-ink">{row.desc}</span>
                    <kbd className="shrink-0 rounded-lg border border-gold/30 bg-gold-light px-2.5 py-1 font-mono text-[11px] font-bold text-gold-dark">
                      {row.keys}
                    </kbd>
                  </div>
                ))}
              </div>
            </div>
          ))}
        </div>

        <div className="flex justify-end pt-1">
          <Button variant="secondary" size="sm" onClick={onClose}>Close</Button>
        </div>
      </div>
    </Modal>
  );
}
