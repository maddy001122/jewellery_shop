import { useEffect, useMemo, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Trash2, Search } from 'lucide-react';
import { piecesApi, customersApi, invoicesApi, oldGoldApi, taxCodesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { useToast } from '../components/Toast.jsx';
import { PrintPreviewModal } from '../components/PrintPreviewModal.jsx';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const PAYMENT_METHODS = ['cash', 'upi', 'card', 'bank_transfer', 'credit'];

export default function POS() {
  const toast = useToast();
  const [barcode, setBarcode] = useState('');
  const [lines, setLines] = useState([]); // { piece, wastage_percent, making_charge_method, making_charge_value, stone_charges, other_charges, discount_type, discount_value }
  const [customerSearch, setCustomerSearch] = useState('');
  const [customerId, setCustomerId] = useState(null);
  const [taxMode, setTaxMode] = useState('exclusive');
  const [isInterstate, setIsInterstate] = useState(false);
  const [billDiscountType, setBillDiscountType] = useState('none');
  const [billDiscountValue, setBillDiscountValue] = useState(0);
  const [payments, setPayments] = useState([{ payment_method: 'cash', amount: 0, reference_no: '' }]);
  const [splitMode, setSplitMode] = useState(false);
  const [oldGoldExchangeId, setOldGoldExchangeId] = useState(null);
  const [calc, setCalc] = useState(null);
  const [completedInvoice, setCompletedInvoice] = useState(null);
  const [completing, setCompleting] = useState(false);

  const { data: customers } = useQuery({
    queryKey: ['customers-search', customerSearch],
    queryFn: () => customersApi.list({ search: customerSearch, limit: 8 }),
    enabled: customerSearch.length > 1,
  });
  const { data: pendingExchanges } = useQuery({
    queryKey: ['old-gold-pending', customerId],
    queryFn: () => oldGoldApi.list({ status: 'pending' }),
    enabled: !!customerId,
  });
  const { data: taxCodes } = useQuery({ queryKey: ['tax-codes'], queryFn: () => taxCodesApi.list() });

  const buildPayload = () => ({
    tax_mode: taxMode,
    is_interstate: isInterstate,
    bill_discount_type: billDiscountType,
    bill_discount_value: Number(billDiscountValue) || 0,
    lines: lines.map((l) => ({
      piece_id: l.piece.id, item_id: l.piece.item_id, description: `${l.piece.item_name} (${l.piece.barcode})`,
      metal_type_id: l.piece.metal_type_id || l.metal_type_id, purity_id: l.piece.purity_id,
      gross_weight: l.piece.gross_weight, stone_weight: l.piece.stone_weight, net_weight: l.piece.net_weight,
      wastage_percent: l.wastage_percent, making_charge_method: l.making_charge_method, making_charge_value: l.making_charge_value,
      stone_charges: l.stone_charges, other_charges: l.other_charges, discount_type: l.discount_type, discount_value: l.discount_value,
      tax_code_id: l.piece.tax_code_id,
    })),
  });

  useEffect(() => {
    if (!lines.length) { setCalc(null); return; }
    const timer = setTimeout(() => {
      invoicesApi.calculate(buildPayload()).then(setCalc).catch(() => setCalc(null));
    }, 250);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, taxMode, isInterstate, billDiscountType, billDiscountValue]);

  const addByBarcode = async () => {
    if (!barcode.trim()) return;
    try {
      const piece = await piecesApi.getByBarcode(barcode.trim());
      if (piece.status !== 'in_stock') {
        toast(`This piece is not available to sell (status: ${piece.status})`, 'error');
        return;
      }
      if (lines.some((l) => l.piece.id === piece.id)) {
        toast('This piece is already in the cart', 'warning');
        return;
      }
      setLines((prev) => [...prev, {
        piece,
        wastage_percent: Number(piece.wastage_percent) || 0,
        making_charge_method: piece.making_charge_method || 'per_gram',
        making_charge_value: Number(piece.making_charge_value) || 0,
        stone_charges: Number(piece.stone_charges) || 0,
        other_charges: 0,
        discount_type: 'none',
        discount_value: 0,
      }]);
      setBarcode('');
    } catch (e) {
      toast(e.response?.data?.error || 'Piece not found', 'error');
    }
  };

  const updateLine = (idx, patch) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  const removeLine = (idx) => setLines((prev) => prev.filter((_, i) => i !== idx));

  const paidTotal = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const grandTotal = calc?.grand_total || 0;
  const balanceDue = Math.max(0, grandTotal - paidTotal);

  const complete = async () => {
    if (!lines.length) return;
    setCompleting(true);
    try {
      const selectedExchange = pendingExchanges?.find((e) => e.id === oldGoldExchangeId);
      const payload = {
        ...buildPayload(),
        branch_id: undefined,
        customer_id: customerId,
        payments: payments.filter((p) => Number(p.amount) > 0),
        old_gold_exchange_id: oldGoldExchangeId || undefined,
        old_gold_adjustment_amount: selectedExchange ? Number(selectedExchange.valuation_amount) : 0,
      };
      const invoice = await invoicesApi.complete(payload);
      toast(`Invoice ${invoice.invoice_number} completed`);
      setCompletedInvoice(invoice);
      setLines([]); setCalc(null); setCustomerId(null); setOldGoldExchangeId(null);
      setPayments([{ payment_method: 'cash', amount: 0, reference_no: '' }]);
    } catch (e) {
      toast(e.response?.data?.error || 'Failed to complete invoice', 'error');
    } finally {
      setCompleting(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div className="flex flex-col gap-4 lg:col-span-2">
        <Card>
          <div className="flex gap-2">
            <input
              autoFocus
              value={barcode}
              onChange={(e) => setBarcode(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && addByBarcode()}
              placeholder="Scan barcode or type it, then Enter"
              className="flex-1 rounded-lg border border-border px-3 py-2 text-sm"
            />
            <Button onClick={addByBarcode} icon={<Search size={16} />}>Add</Button>
          </div>
        </Card>

        <Card title="Cart">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="text-left text-ink-soft">
                  <th className="pb-2">Item</th>
                  <th className="pb-2 text-right">Net Wt (g)</th>
                  <th className="pb-2 text-right">Wastage %</th>
                  <th className="pb-2 text-right">Making</th>
                  <th className="pb-2 text-right">Stone ₹</th>
                  <th className="pb-2 text-right">Line Total</th>
                  <th></th>
                </tr>
              </thead>
              <tbody>
                {lines.map((l, idx) => {
                  const calcLine = calc?.lines?.[idx];
                  return (
                    <tr key={l.piece.id} className="border-t border-border">
                      <td className="py-2">
                        <div className="font-medium">{l.piece.item_name}</div>
                        <div className="text-xs text-ink-soft">{l.piece.barcode} · {l.piece.karat_label}</div>
                      </td>
                      <td className="py-2 text-right">{Number(l.piece.net_weight).toFixed(3)}</td>
                      <td className="py-2 text-right">
                        <input type="number" step="0.001" value={l.wastage_percent}
                          onChange={(e) => updateLine(idx, { wastage_percent: e.target.value })}
                          className="w-16 rounded border border-border px-1 py-0.5 text-right text-sm" />
                      </td>
                      <td className="py-2 text-right">
                        <input type="number" step="0.01" value={l.making_charge_value}
                          onChange={(e) => updateLine(idx, { making_charge_value: e.target.value })}
                          className="w-20 rounded border border-border px-1 py-0.5 text-right text-sm" />
                      </td>
                      <td className="py-2 text-right">
                        <input type="number" step="0.01" value={l.stone_charges}
                          onChange={(e) => updateLine(idx, { stone_charges: e.target.value })}
                          className="w-20 rounded border border-border px-1 py-0.5 text-right text-sm" />
                      </td>
                      <td className="py-2 text-right font-medium">{calcLine ? inr(calcLine.line_total) : '—'}</td>
                      <td className="py-2 text-right">
                        <button onClick={() => removeLine(idx)} className="text-danger"><Trash2 size={16} /></button>
                      </td>
                    </tr>
                  );
                })}
                {!lines.length && <tr><td colSpan={7} className="py-8 text-center text-ink-soft">Cart is empty — scan an item barcode to begin</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </div>

      <div className="flex flex-col gap-4">
        <Card title="Customer">
          <input
            placeholder="Search by name or mobile…"
            value={customerSearch}
            onChange={(e) => setCustomerSearch(e.target.value)}
            className="w-full rounded-lg border border-border px-3 py-2 text-sm"
          />
          {customers?.data?.length > 0 && !customerId && (
            <div className="mt-1 max-h-40 overflow-y-auto rounded-lg border border-border">
              {customers.data.map((c) => (
                <button key={c.id} onClick={() => { setCustomerId(c.id); setCustomerSearch(`${c.name} (${c.mobile})`); }}
                  className="block w-full px-3 py-1.5 text-left text-sm hover:bg-surface-alt">
                  {c.name} — {c.mobile}
                </button>
              ))}
            </div>
          )}
          {pendingExchanges?.length > 0 && (
            <div className="mt-3">
              <label className="text-xs font-medium text-ink-soft">Adjust old gold exchange</label>
              <select value={oldGoldExchangeId || ''} onChange={(e) => setOldGoldExchangeId(e.target.value ? Number(e.target.value) : null)}
                className="mt-1 w-full rounded-lg border border-border px-2 py-1.5 text-sm">
                <option value="">None</option>
                {pendingExchanges.map((e) => (
                  <option key={e.id} value={e.id}>{e.exchange_no} — {inr(e.valuation_amount)}</option>
                ))}
              </select>
            </div>
          )}
        </Card>

        <Card title="Bill Options">
          <div className="grid grid-cols-2 gap-2 text-sm">
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={taxMode === 'inclusive'} onChange={(e) => setTaxMode(e.target.checked ? 'inclusive' : 'exclusive')} />
              Tax inclusive
            </label>
            <label className="flex items-center gap-2">
              <input type="checkbox" checked={isInterstate} onChange={(e) => setIsInterstate(e.target.checked)} />
              Interstate (IGST)
            </label>
          </div>
          <div className="mt-2 flex gap-2">
            <select value={billDiscountType} onChange={(e) => setBillDiscountType(e.target.value)} className="rounded-lg border border-border px-2 py-1.5 text-sm">
              <option value="none">No bill discount</option>
              <option value="percent">% discount</option>
              <option value="fixed">Fixed discount</option>
            </select>
            {billDiscountType !== 'none' && (
              <input type="number" value={billDiscountValue} onChange={(e) => setBillDiscountValue(e.target.value)}
                className="w-24 rounded-lg border border-border px-2 py-1.5 text-sm" />
            )}
          </div>
        </Card>

        <Card title="Bill Summary">
          {calc ? (
            <div className="space-y-1 text-sm">
              <Row label="Metal value" value={inr(calc.subtotal_metal_value)} />
              <Row label="Wastage value" value={inr(calc.subtotal_wastage_value)} />
              <Row label="Making charges" value={inr(calc.subtotal_making_charges)} />
              <Row label="Stone charges" value={inr(calc.subtotal_stone_charges)} />
              <Row label="Bill discount" value={`- ${inr(calc.bill_discount_amount)}`} />
              <Row label="Taxable amount" value={inr(calc.taxable_amount)} />
              <Row label="CGST" value={inr(calc.cgst_amount)} />
              <Row label="SGST" value={inr(calc.sgst_amount)} />
              <Row label="IGST" value={inr(calc.igst_amount)} />
              <Row label="Round off" value={inr(calc.round_off)} />
              <div className="mt-2 flex justify-between border-t border-border pt-2 text-base font-semibold">
                <span>Grand Total</span><span>{inr(calc.grand_total)}</span>
              </div>
            </div>
          ) : <p className="text-sm text-ink-soft">Add items to see the breakup</p>}
        </Card>

        <Card title="Payment">
          <label className="mb-2 flex items-center gap-2 text-sm">
            <input type="checkbox" checked={splitMode} onChange={(e) => {
              setSplitMode(e.target.checked);
              if (!e.target.checked) setPayments([{ payment_method: 'cash', amount: grandTotal, reference_no: '' }]);
            }} />
            Split payment
          </label>
          {payments.map((p, idx) => (
            <div key={idx} className="mb-2 flex gap-2">
              <select value={p.payment_method} onChange={(e) => setPayments((ps) => ps.map((x, i) => i === idx ? { ...x, payment_method: e.target.value } : x))}
                className="rounded-lg border border-border px-2 py-1.5 text-sm">
                {PAYMENT_METHODS.map((m) => <option key={m} value={m}>{m}</option>)}
              </select>
              <input type="number" value={p.amount} onChange={(e) => setPayments((ps) => ps.map((x, i) => i === idx ? { ...x, amount: e.target.value } : x))}
                className="flex-1 rounded-lg border border-border px-2 py-1.5 text-sm" />
              {splitMode && idx > 0 && (
                <button onClick={() => setPayments((ps) => ps.filter((_, i) => i !== idx))} className="text-danger"><Trash2 size={16} /></button>
              )}
            </div>
          ))}
          {splitMode && (
            <Button size="sm" variant="secondary" onClick={() => setPayments((ps) => [...ps, { payment_method: 'upi', amount: 0, reference_no: '' }])}>
              + Add payment line
            </Button>
          )}
          <div className="mt-2 flex justify-between text-sm">
            <span>Balance due</span>
            <Badge variant={balanceDue > 0 ? 'warning' : 'success'}>{inr(balanceDue)}</Badge>
          </div>
          {!customerId && balanceDue > 0 && (
            <p className="mt-1 text-xs text-danger">A customer must be selected to carry a due balance on credit.</p>
          )}
          <Button className="mt-3 w-full" size="lg" loading={completing} disabled={!lines.length || (balanceDue > 0 && !customerId)} onClick={complete}>
            Complete & Print
          </Button>
        </Card>
      </div>

      {completedInvoice && <PrintPreviewModal invoice={completedInvoice} onClose={() => setCompletedInvoice(null)} />}
    </div>
  );
}

function Row({ label, value }) {
  return (
    <div className="flex justify-between text-ink-soft">
      <span>{label}</span><span className="text-ink">{value}</span>
    </div>
  );
}
