import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { salesReturnsApi, purchaseReturnsApi, invoicesApi, suppliersApi, piecesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Tabs } from '../components/Tabs.jsx';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

function SalesReturnPanel() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [invoiceId, setInvoiceId] = useState('');
  const [selected, setSelected] = useState({}); // invoice_item_id -> checked
  const [reason, setReason] = useState('');
  const [refundAmount, setRefundAmount] = useState(0);
  const [storeCreditAmount, setStoreCreditAmount] = useState(0);
  const [saving, setSaving] = useState(false);

  const { data: recentInvoices } = useQuery({ queryKey: ['invoices-completed'], queryFn: () => invoicesApi.list({ status: 'completed', limit: 30 }) });
  const { data: invoiceDetail } = useQuery({ queryKey: ['invoice-detail', invoiceId], queryFn: () => invoicesApi.get(invoiceId), enabled: !!invoiceId });
  const { data: returns, refetch } = useQuery({ queryKey: ['sales-returns'], queryFn: () => salesReturnsApi.list({}) });

  const selectedItems = (invoiceDetail?.items || []).filter((it) => selected[it.id]);
  const selectedTotal = selectedItems.reduce((s, it) => s + Number(it.line_total), 0);

  const submit = async (untraceable = false) => {
    setSaving(true);
    try {
      const payload = untraceable
        ? { return_date: new Date().toISOString().slice(0, 10), reason, items: [], refund_amount: Number(refundAmount), store_credit_amount: Number(storeCreditAmount) }
        : {
            original_invoice_id: invoiceId, customer_id: invoiceDetail?.customer_id, return_date: new Date().toISOString().slice(0, 10), reason,
            items: selectedItems.map((it) => ({ piece_id: it.piece_id, invoice_item_id: it.id, net_weight: it.net_weight, amount: it.line_total })),
            refund_amount: Number(refundAmount) || selectedTotal, store_credit_amount: Number(storeCreditAmount),
          };
      const res = await salesReturnsApi.create(payload);
      toast(`Return ${res.return_no} created (${res.approval_status})`);
      setInvoiceId(''); setSelected({}); setReason(''); setRefundAmount(0); setStoreCreditAmount(0);
      refetch();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to create return', 'error');
    } finally { setSaving(false); }
  };

  const approve = async (id) => {
    try {
      await salesReturnsApi.approve(id);
      toast('Return approved and applied');
      qc.invalidateQueries({ queryKey: ['sales-returns'] });
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to approve', 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card title="New Sales Return (traceable)">
        <label className="text-sm font-medium">Original Invoice</label>
        <select value={invoiceId} onChange={(e) => { setInvoiceId(e.target.value); setSelected({}); }} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
          <option value="">Select a completed invoice</option>
          {recentInvoices?.data?.map((inv) => <option key={inv.id} value={inv.id}>{inv.invoice_number} — {inr(inv.grand_total)}</option>)}
        </select>

        {invoiceDetail && (
          <div className="mt-3 space-y-1">
            {invoiceDetail.items.map((it) => (
              <label key={it.id} className="flex items-center justify-between rounded-lg border border-border px-2 py-1.5 text-sm">
                <span className="flex items-center gap-2">
                  <input type="checkbox" checked={!!selected[it.id]} onChange={(e) => setSelected((s) => ({ ...s, [it.id]: e.target.checked }))} />
                  {it.description} ({Number(it.net_weight).toFixed(3)}g)
                </span>
                <span>{inr(it.line_total)}</span>
              </label>
            ))}
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div><label className="text-sm font-medium">Refund Amount</label>
            <input type="number" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} placeholder={selectedTotal ? selectedTotal.toFixed(2) : '0'} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Store Credit</label>
            <input type="number" value={storeCreditAmount} onChange={(e) => setStoreCreditAmount(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div className="col-span-2"><label className="text-sm font-medium">Reason</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
        </div>
        <Button className="mt-3" onClick={() => submit(false)} loading={saving} disabled={!invoiceId || !selectedItems.length}>Process Return</Button>

        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-ink-soft">No invoice available? Record an untraceable return</summary>
          <p className="mt-2 text-xs text-ink-soft">Goes to pending approval — no stock/ledger change until approved.</p>
          <Button size="sm" variant="secondary" className="mt-2" onClick={() => submit(true)} loading={saving} disabled={!reason}>Submit for Approval</Button>
        </details>
      </Card>

      <Card title="Return History">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">No.</th><th className="pb-2">Status</th><th className="pb-2 text-right">Refund</th><th className="pb-2 text-right">Actions</th></tr></thead>
          <tbody>
            {returns?.map((r) => (
              <tr key={r.id} className="border-t border-border">
                <td className="py-2">{r.return_no}</td>
                <td className="py-2"><Badge variant={r.approval_status === 'pending_approval' ? 'warning' : 'success'}>{r.approval_status}</Badge></td>
                <td className="py-2 text-right">{inr(r.refund_amount)}</td>
                <td className="py-2 text-right">
                  {r.approval_status === 'pending_approval' && can('returns.approve_untraceable') && (
                    <Button size="sm" onClick={() => approve(r.id)}>Approve</Button>
                  )}
                </td>
              </tr>
            ))}
            {!returns?.length && <tr><td colSpan={4} className="py-6 text-center text-ink-soft">No sales returns yet</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function PurchaseReturnPanel() {
  const toast = useToast();
  const qc = useQueryClient();
  const [supplierId, setSupplierId] = useState('');
  const [selected, setSelected] = useState({});
  const [reason, setReason] = useState('');
  const [refundAmount, setRefundAmount] = useState(0);
  const [saving, setSaving] = useState(false);

  const { data: suppliers } = useQuery({ queryKey: ['suppliers'], queryFn: () => suppliersApi.list({ limit: 100 }) });
  const { data: pieces } = useQuery({ queryKey: ['pieces-by-supplier', supplierId], queryFn: () => piecesApi.list({ supplier_id: supplierId, status: 'in_stock', limit: 100 }), enabled: !!supplierId });
  const { data: returns } = useQuery({ queryKey: ['purchase-returns'], queryFn: () => purchaseReturnsApi.list({}) });

  const selectedPieces = (pieces?.data || []).filter((p) => selected[p.id]);
  const selectedTotal = selectedPieces.reduce((s, p) => s + Number(p.purchase_cost), 0);

  const submit = async () => {
    setSaving(true);
    try {
      const res = await purchaseReturnsApi.create({
        supplier_id: supplierId, return_date: new Date().toISOString().slice(0, 10), reason,
        items: selectedPieces.map((p) => ({ piece_id: p.id, net_weight: p.net_weight, amount: p.purchase_cost })),
        refund_amount: Number(refundAmount) || selectedTotal,
      });
      toast(`Purchase return ${res.return_no} created`);
      setSelected({}); setReason(''); setRefundAmount(0);
      qc.invalidateQueries({ queryKey: ['purchase-returns'] });
      qc.invalidateQueries({ queryKey: ['pieces-by-supplier', supplierId] });
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to create return', 'error');
    } finally { setSaving(false); }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card title="New Purchase Return">
        <label className="text-sm font-medium">Supplier</label>
        <select value={supplierId} onChange={(e) => { setSupplierId(e.target.value); setSelected({}); }} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
          <option value="">Select</option>
          {suppliers?.data?.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
        </select>

        {supplierId && (
          <div className="mt-3 max-h-60 space-y-1 overflow-y-auto">
            {pieces?.data?.map((p) => (
              <label key={p.id} className="flex items-center justify-between rounded-lg border border-border px-2 py-1.5 text-sm">
                <span className="flex items-center gap-2">
                  <input type="checkbox" checked={!!selected[p.id]} onChange={(e) => setSelected((s) => ({ ...s, [p.id]: e.target.checked }))} />
                  {p.item_name} — {p.barcode} ({Number(p.net_weight).toFixed(3)}g)
                </span>
                <span>{inr(p.purchase_cost)}</span>
              </label>
            ))}
            {!pieces?.data?.length && <p className="text-sm text-ink-soft">No unsold stock from this supplier</p>}
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div><label className="text-sm font-medium">Refund Amount</label>
            <input type="number" value={refundAmount} onChange={(e) => setRefundAmount(e.target.value)} placeholder={selectedTotal ? selectedTotal.toFixed(2) : '0'} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Reason</label>
            <input value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
        </div>
        <Button className="mt-3" onClick={submit} loading={saving} disabled={!supplierId || !selectedPieces.length}>Process Return</Button>
      </Card>

      <Card title="Return History">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">No.</th><th className="pb-2">Date</th><th className="pb-2 text-right">Refund</th></tr></thead>
          <tbody>
            {returns?.map((r) => (
              <tr key={r.id} className="border-t border-border"><td className="py-2">{r.return_no}</td><td className="py-2">{r.return_date}</td><td className="py-2 text-right">{inr(r.refund_amount)}</td></tr>
            ))}
            {!returns?.length && <tr><td colSpan={3} className="py-6 text-center text-ink-soft">No purchase returns yet</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

export default function Returns() {
  const [tab, setTab] = useState('sales');
  return (
    <div className="flex flex-col gap-4">
      <Tabs tabs={[{ key: 'sales', label: 'Sales Returns' }, { key: 'purchase', label: 'Purchase Returns' }]} active={tab} onChange={setTab} />
      {tab === 'sales' ? <SalesReturnPanel /> : <PurchaseReturnPanel />}
    </div>
  );
}
