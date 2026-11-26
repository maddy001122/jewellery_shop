import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2 } from 'lucide-react';
import { purchasesApi, suppliersApi, itemsApi, puritiesApi, metalTypesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { useToast } from '../components/Toast.jsx';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const emptyLine = () => ({ item_id: '', metal_type_id: '', purity_id: '', gross_weight: '', stone_weight: 0, quantity: 1, rate_per_gram: '', making_charges: 0, tax_amount: 0, other_charges: 0 });

function PurchaseForm({ suppliers, items, purities, metalTypes, onClose, onSaved }) {
  const toast = useToast();
  const [supplierId, setSupplierId] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paidAmount, setPaidAmount] = useState(0);
  const [lines, setLines] = useState([emptyLine()]);
  const [saving, setSaving] = useState(false);

  const updateLine = (idx, patch) => setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  const lineTotal = (l) => {
    const net = (Number(l.gross_weight) || 0) - (Number(l.stone_weight) || 0);
    const metalValue = net * (Number(l.rate_per_gram) || 0) * (Number(l.quantity) || 1);
    return metalValue + Number(l.making_charges || 0) + Number(l.tax_amount || 0) + Number(l.other_charges || 0);
  };
  const grandTotal = lines.reduce((s, l) => s + lineTotal(l), 0);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await purchasesApi.create({
        purchase_invoice_no: invoiceNo, supplier_id: supplierId, purchase_date: date, paid_amount: paidAmount,
        items: lines.map((l) => ({ ...l, line_total: lineTotal(l) })),
      });
      toast('Purchase recorded — pieces added to stock');
      onSaved();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to save purchase', 'error');
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <form onSubmit={submit} className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-xl bg-surface p-5 shadow-xl">
        <h3 className="mb-4 font-semibold">New Purchase Entry</h3>
        <div className="grid grid-cols-3 gap-3">
          <div><label className="text-sm font-medium">Supplier</label>
            <select required value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Select</option>{suppliers?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select></div>
          <div><label className="text-sm font-medium">Invoice No.</label>
            <input required value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
        </div>

        <div className="mt-4 space-y-3">
          {lines.map((l, idx) => (
            <div key={idx} className="grid grid-cols-9 gap-2 rounded-lg border border-border p-2">
              <select value={l.item_id} onChange={(e) => updateLine(idx, { item_id: e.target.value })} className="col-span-2 rounded border border-border px-1 py-1 text-xs">
                <option value="">Item</option>{items?.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
              </select>
              <select value={l.metal_type_id} onChange={(e) => updateLine(idx, { metal_type_id: e.target.value })} className="rounded border border-border px-1 py-1 text-xs">
                <option value="">Metal</option>{metalTypes?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
              </select>
              <select value={l.purity_id} onChange={(e) => updateLine(idx, { purity_id: e.target.value })} className="rounded border border-border px-1 py-1 text-xs">
                <option value="">Purity</option>{purities?.filter((p) => String(p.metal_type_id) === String(l.metal_type_id)).map((p) => <option key={p.id} value={p.id}>{p.karat_label}</option>)}
              </select>
              <input placeholder="Gross g" type="number" step="0.001" value={l.gross_weight} onChange={(e) => updateLine(idx, { gross_weight: e.target.value })} className="rounded border border-border px-1 py-1 text-xs" />
              <input placeholder="Qty" type="number" value={l.quantity} onChange={(e) => updateLine(idx, { quantity: e.target.value })} className="rounded border border-border px-1 py-1 text-xs" />
              <input placeholder="Rate/g" type="number" step="0.01" value={l.rate_per_gram} onChange={(e) => updateLine(idx, { rate_per_gram: e.target.value })} className="rounded border border-border px-1 py-1 text-xs" />
              <input placeholder="Making" type="number" step="0.01" value={l.making_charges} onChange={(e) => updateLine(idx, { making_charges: e.target.value })} className="rounded border border-border px-1 py-1 text-xs" />
              <div className="flex items-center justify-between text-xs font-medium">
                {inr(lineTotal(l))}
                {lines.length > 1 && <button type="button" onClick={() => setLines((ls) => ls.filter((_, i) => i !== idx))} className="text-danger"><Trash2 size={14} /></button>}
              </div>
            </div>
          ))}
        </div>
        <Button type="button" size="sm" variant="secondary" className="mt-2" onClick={() => setLines((ls) => [...ls, emptyLine()])}>+ Add Line</Button>

        <div className="mt-4 flex items-center justify-between">
          <div className="text-sm">Paid Amount: <input type="number" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className="ml-2 w-28 rounded border border-border px-2 py-1 text-sm" /></div>
          <div className="text-lg font-semibold">Total: {inr(grandTotal)}</div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Save Purchase</Button>
        </div>
      </form>
    </div>
  );
}

export default function Purchases() {
  const [showForm, setShowForm] = useState(false);
  const qc = useQueryClient();
  const { data: purchases } = useQuery({ queryKey: ['purchases'], queryFn: () => purchasesApi.list({}) });
  const { data: suppliers } = useQuery({ queryKey: ['suppliers'], queryFn: () => suppliersApi.list({ limit: 100 }) });
  const { data: items } = useQuery({ queryKey: ['items-all'], queryFn: () => itemsApi.list({ limit: 200 }) });
  const { data: purities } = useQuery({ queryKey: ['purities'], queryFn: () => puritiesApi.list({ limit: 100 }) });
  const { data: metalTypes } = useQuery({ queryKey: ['metal-types'], queryFn: () => metalTypesApi.list() });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end"><Button icon={<Plus size={16} />} onClick={() => setShowForm(true)}>New Purchase</Button></div>
      <Card>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">Invoice #</th><th className="pb-2">Date</th><th className="pb-2 text-right">Total</th><th className="pb-2 text-right">Due</th></tr></thead>
          <tbody>
            {purchases?.map((p) => (
              <tr key={p.id} className="border-t border-border">
                <td className="py-2">{p.purchase_invoice_no}</td><td className="py-2">{p.purchase_date}</td>
                <td className="py-2 text-right">{inr(p.total_amount)}</td><td className="py-2 text-right">{inr(p.due_amount)}</td>
              </tr>
            ))}
            {!purchases?.length && <tr><td colSpan={4} className="py-6 text-center text-ink-soft">No purchases yet</td></tr>}
          </tbody>
        </table>
      </Card>
      {showForm && (
        <PurchaseForm suppliers={suppliers?.data} items={items?.data} purities={purities?.data} metalTypes={metalTypes}
          onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); qc.invalidateQueries({ queryKey: ['purchases'] }); qc.invalidateQueries({ queryKey: ['pieces'] }); }} />
      )}
    </div>
  );
}
