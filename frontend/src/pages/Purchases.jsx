import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Trash2, ShoppingBag, Search } from 'lucide-react';
import { purchasesApi, suppliersApi, itemsApi, puritiesApi, metalTypesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Modal } from '../components/Modal.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { getErrorMessage, inr, toArray } from '../utils/format.js';

const emptyLine = () => ({
  item_id: '',
  metal_type_id: '',
  purity_id: '',
  quantity: 1,
  barcode_prefix: '',
  gross_weight: '',
  stone_weight: 0,
  rate_per_gram: '',
  selling_rate: '',
  selling_price: '',
  making_charges: 0,
  tax_amount: 0,
  other_charges: 0,
});

function PurchaseForm({ suppliers, items, purities, metalTypes, onClose, onSaved }) {
  const toast = useToast();
  const [supplierId, setSupplierId] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [paidAmount, setPaidAmount] = useState(0);
  const [lines, setLines] = useState([emptyLine()]);
  const [saving, setSaving] = useState(false);

  const updateLine = (idx, patch) => setLines((ls) => ls.map((l, i) => (i === idx ? { ...l, ...patch } : l)));

  const onSelectItem = (idx, itemId) => {
    const it = toArray(items).find((x) => String(x.id) === String(itemId));
    updateLine(idx, {
      item_id: itemId,
      metal_type_id: it?.metal_type_id ? String(it.metal_type_id) : '',
      purity_id: it?.default_purity_id ? String(it.default_purity_id) : '',
    });
  };

  const lineTotal = (l) => {
    const net = Math.max(0, (Number(l.gross_weight) || 0) - (Number(l.stone_weight) || 0));
    const metalValue = net * (Number(l.rate_per_gram) || 0) * (Number(l.quantity) || 1);
    return metalValue + Number(l.making_charges || 0) + Number(l.tax_amount || 0) + Number(l.other_charges || 0);
  };
  const grandTotal = lines.reduce((s, l) => s + lineTotal(l), 0);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await purchasesApi.create({
        purchase_invoice_no: invoiceNo,
        supplier_id: supplierId,
        purchase_date: date,
        paid_amount: Number(paidAmount) || 0,
        items: lines.map((l) => ({
          ...l,
          selling_rate: l.selling_rate === '' ? null : l.selling_rate,
          selling_price: l.selling_price === '' ? null : l.selling_price,
          line_total: lineTotal(l),
        })),
      });
      toast('Purchase recorded — inventory stock & barcodes added');
      onSaved();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to save purchase'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="New Purchase Entry" subtitle="Adds quantity, barcode prefix, purchase rate & selling rate into serialized stock" onClose={onClose} maxWidth="max-w-5xl">
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="form-label">Supplier *</label>
            <select required value={supplierId} onChange={(e) => setSupplierId(e.target.value)} className="form-input">
              <option value="">Select supplier</option>
              {toArray(suppliers).map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label">Supplier Invoice No. *</label>
            <input required value={invoiceNo} onChange={(e) => setInvoiceNo(e.target.value)} className="form-input font-mono" placeholder="e.g. SUP-2026-01" />
          </div>
          <div>
            <label className="form-label">Purchase Date</label>
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="form-input" />
          </div>
        </div>

        <div className="space-y-3">
          {lines.map((l, idx) => {
            const netPerPiece = Math.max(0, (Number(l.gross_weight) || 0) - (Number(l.stone_weight) || 0));
            return (
              <div key={idx} className="rounded-2xl border border-border bg-surface-alt/50 p-3.5">
                <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-6">
                  <div className="col-span-2">
                    <label className="form-label">Item *</label>
                    <select required value={l.item_id} onChange={(e) => onSelectItem(idx, e.target.value)} className="form-input py-1.5 text-xs">
                      <option value="">Select item</option>
                      {toArray(items).map((i) => <option key={i.id} value={i.id}>{i.name} ({i.item_code})</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="form-label">Metal *</label>
                    <select
                      required
                      value={l.metal_type_id}
                      onChange={(e) => updateLine(idx, { metal_type_id: e.target.value, purity_id: '' })}
                      className="form-input py-1.5 text-xs"
                    >
                      <option value="">Metal</option>
                      {toArray(metalTypes).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="form-label">Purity *</label>
                    <select required value={l.purity_id} onChange={(e) => updateLine(idx, { purity_id: e.target.value })} className="form-input py-1.5 text-xs">
                      <option value="">Purity</option>
                      {toArray(purities)
                        .filter((p) => String(p.metal_type_id) === String(l.metal_type_id))
                        .map((p) => <option key={p.id} value={p.id}>{p.karat_label}</option>)}
                    </select>
                  </div>
                  <div>
                    <label className="form-label">Quantity *</label>
                    <input required type="number" min="1" max="200" value={l.quantity} onChange={(e) => updateLine(idx, { quantity: e.target.value })} className="form-input py-1.5 text-xs font-mono" />
                  </div>
                  <div>
                    <label className="form-label">Barcode / Prefix</label>
                    <input value={l.barcode_prefix} onChange={(e) => updateLine(idx, { barcode_prefix: e.target.value })} placeholder="Auto if blank" className="form-input py-1.5 text-xs font-mono" />
                  </div>
                  <div>
                    <label className="form-label">Gross Wt/pc (g) *</label>
                    <input required type="number" step="0.001" min="0.001" value={l.gross_weight} onChange={(e) => updateLine(idx, { gross_weight: e.target.value })} className="form-input py-1.5 text-xs font-mono" />
                  </div>
                  <div>
                    <label className="form-label">Stone Wt (g)</label>
                    <input type="number" step="0.001" min="0" value={l.stone_weight} onChange={(e) => updateLine(idx, { stone_weight: e.target.value })} className="form-input py-1.5 text-xs font-mono" />
                  </div>
                  <div>
                    <label className="form-label">Purchase Rate/g *</label>
                    <input required type="number" step="0.01" min="0" value={l.rate_per_gram} onChange={(e) => updateLine(idx, { rate_per_gram: e.target.value })} className="form-input py-1.5 text-xs font-mono" />
                  </div>
                  <div>
                    <label className="form-label">Selling Rate/g</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      placeholder="Live rate"
                      value={l.selling_rate}
                      onChange={(e) => {
                        const sr = e.target.value;
                        updateLine(idx, {
                          selling_rate: sr,
                          selling_price: sr !== '' && netPerPiece > 0 ? (netPerPiece * Number(sr)).toFixed(2) : l.selling_price,
                        });
                      }}
                      className="form-input py-1.5 text-xs font-mono"
                    />
                  </div>
                  <div>
                    <label className="form-label">Making Charges ₹</label>
                    <input type="number" step="0.01" min="0" value={l.making_charges} onChange={(e) => updateLine(idx, { making_charges: e.target.value })} className="form-input py-1.5 text-xs font-mono" />
                  </div>
                  <div className="flex flex-col justify-between">
                    <label className="form-label">Line Total</label>
                    <div className="flex items-center justify-between py-1 text-xs font-mono font-bold text-ink">
                      <span>{inr(lineTotal(l))}</span>
                      {lines.length > 1 && (
                        <button type="button" onClick={() => setLines((ls) => ls.filter((_, i) => i !== idx))} className="text-danger hover:opacity-75">
                          <Trash2 size={14} />
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>

        <Button type="button" size="sm" variant="secondary" onClick={() => setLines((ls) => [...ls, emptyLine()])}>
          + Add Line
        </Button>

        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-surface-alt/70 px-4 py-3">
          <div className="flex items-center gap-2 text-sm">
            <span className="font-medium text-ink-soft">Paid Amount ₹</span>
            <input type="number" step="0.01" min="0" value={paidAmount} onChange={(e) => setPaidAmount(e.target.value)} className="form-input w-32 text-right font-mono" />
          </div>
          <div className="text-base font-bold text-ink">
            Grand Total: <span className="font-mono text-gold-dark">{inr(grandTotal)}</span>
          </div>
        </div>

        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Save Purchase</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Purchases() {
  const [showForm, setShowForm] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const qc = useQueryClient();
  const purchasesQ = useQuery({
    queryKey: ['purchases', page, search],
    queryFn: () => purchasesApi.list({ page, limit: 10, search: search || undefined }),
  });
  const suppliersQ = useQuery({ queryKey: ['suppliers'], queryFn: () => suppliersApi.list({ limit: 100 }) });
  const itemsQ = useQuery({ queryKey: ['items-all'], queryFn: () => itemsApi.list({ limit: 200 }) });
  const puritiesQ = useQuery({ queryKey: ['purities'], queryFn: () => puritiesApi.list({ limit: 100 }) });
  const metalTypesQ = useQuery({ queryKey: ['metal-types'], queryFn: () => metalTypesApi.list() });

  const purchases = toArray(purchasesQ.data);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={ShoppingBag}
        title="Supplier Purchases"
        subtitle="Record supplier invoices with quantity, barcode prefix, purchase rate & selling rate"
        actions={<Button icon={<Plus size={16} />} onClick={() => setShowForm(true)}>New Purchase</Button>}
      />

      {purchasesQ.isError && <ErrorBanner error={purchasesQ.error} onRetry={purchasesQ.refetch} />}

      <Card>
        <div className="mb-4 max-w-sm relative">
          <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input
            placeholder="Search invoice # or supplier…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="form-input pl-9"
          />
        </div>
        {purchasesQ.isLoading ? (
          <LoadingBlock label="Loading purchases…" />
        ) : purchases.length === 0 ? (
          <EmptyState icon={ShoppingBag} title="No purchases recorded" description="Record a supplier invoice to add pieces to your showroom stock." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Supplier</th>
                  <th>Date</th>
                  <th className="text-right">Qty</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Paid</th>
                  <th className="text-right">Due</th>
                </tr>
              </thead>
              <tbody>
                {purchases.map((p) => (
                  <tr key={p.id}>
                    <td className="font-mono text-xs font-semibold text-ink">{p.purchase_invoice_no}</td>
                    <td className="text-sm font-medium">{p.supplier_name || `Supplier #${p.supplier_id}`}</td>
                    <td className="text-xs text-ink-soft">{p.purchase_date}</td>
                    <td className="text-right font-mono text-xs">{p.total_quantity ?? '—'}</td>
                    <td className="text-right font-mono font-semibold">{inr(p.total_amount)}</td>
                    <td className="text-right font-mono text-xs text-success">{inr(p.paid_amount)}</td>
                    <td className="text-right">
                      {Number(p.due_amount) > 0 ? (
                        <Badge variant="warning">{inr(p.due_amount)}</Badge>
                      ) : (
                        <Badge variant="success">Settled</Badge>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4">
          <Pagination page={page} totalPages={purchasesQ.data?.total_pages || 1} total={purchasesQ.data?.total} limit={10} onPageChange={setPage} />
        </div>
      </Card>

      {showForm && (
        <PurchaseForm
          suppliers={toArray(suppliersQ.data)}
          items={toArray(itemsQ.data)}
          purities={toArray(puritiesQ.data)}
          metalTypes={toArray(metalTypesQ.data)}
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false);
            qc.invalidateQueries({ queryKey: ['purchases'] });
            qc.invalidateQueries({ queryKey: ['pieces'] });
            qc.invalidateQueries({ queryKey: ['items'] });
            qc.invalidateQueries({ queryKey: ['pos-in-stock'] });
          }}
        />
      )}
    </div>
  );
}
