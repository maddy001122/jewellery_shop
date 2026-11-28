import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RotateCcw, Search } from 'lucide-react';
import { salesReturnsApi, purchaseReturnsApi, invoicesApi, suppliersApi, piecesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Tabs } from '../components/Tabs.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getErrorMessage, inr, toArray } from '../utils/format.js';

function SalesReturnPanel() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [invoiceId, setInvoiceId] = useState('');
  const [selected, setSelected] = useState({});
  const [reason, setReason] = useState('');
  const [refundAmount, setRefundAmount] = useState('');
  const [storeCreditAmount, setStoreCreditAmount] = useState(0);
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  const recentInvoicesQ = useQuery({ queryKey: ['invoices-completed'], queryFn: () => invoicesApi.list({ status: 'completed', limit: 100 }) });
  const invoiceDetailQ = useQuery({ queryKey: ['invoice-detail', invoiceId], queryFn: () => invoicesApi.get(invoiceId), enabled: !!invoiceId });
  const returnsQ = useQuery({
    queryKey: ['sales-returns', page, search],
    queryFn: () => salesReturnsApi.list({ page, limit: 10, search: search || undefined }),
  });

  const recentInvoices = toArray(recentInvoicesQ.data);
  const invoiceDetail = invoiceDetailQ.data;
  const returns = toArray(returnsQ.data);

  const selectedItems = toArray(invoiceDetail?.items).filter((it) => selected[it.id]);
  const selectedTotal = selectedItems.reduce((s, it) => s + Number(it.line_total), 0);

  const submit = async (untraceable = false) => {
    setSaving(true);
    try {
      const payload = untraceable
        ? {
            return_date: new Date().toISOString().slice(0, 10),
            reason,
            items: [],
            refund_amount: Number(refundAmount) || 0,
            store_credit_amount: Number(storeCreditAmount) || 0,
          }
        : {
            original_invoice_id: invoiceId,
            customer_id: invoiceDetail?.customer_id,
            return_date: new Date().toISOString().slice(0, 10),
            reason,
            items: selectedItems.map((it) => ({
              piece_id: it.piece_id,
              invoice_item_id: it.id,
              net_weight: it.net_weight,
              amount: it.line_total,
            })),
            refund_amount: Number(refundAmount) || selectedTotal,
            store_credit_amount: Number(storeCreditAmount) || 0,
          };
      const res = await salesReturnsApi.create(payload);
      toast(`Return ${res.return_no} created (${res.approval_status})`);
      setInvoiceId('');
      setSelected({});
      setReason('');
      setRefundAmount('');
      setStoreCreditAmount(0);
      returnsQ.refetch();
      qc.invalidateQueries({ queryKey: ['pieces'] });
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to create return'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const approve = async (id) => {
    try {
      await salesReturnsApi.approve(id);
      toast('Return approved and applied');
      qc.invalidateQueries({ queryKey: ['sales-returns'] });
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to approve return'), 'error');
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card title="New Sales Return (Traceable)">
        <div className="space-y-3.5">
          <div>
            <label className="form-label">Original Invoice</label>
            <select
              value={invoiceId}
              onChange={(e) => {
                setInvoiceId(e.target.value);
                setSelected({});
              }}
              className="form-input"
            >
              <option value="">Select a completed invoice</option>
              {recentInvoices.map((inv) => (
                <option key={inv.id} value={inv.id}>
                  {inv.invoice_number} — {inr(inv.grand_total)}
                </option>
              ))}
            </select>
          </div>

          {invoiceDetail && (
            <div className="space-y-1.5">
              {toArray(invoiceDetail.items).map((it) => (
                <label
                  key={it.id}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface-alt/50 px-3 py-2 text-xs"
                >
                  <span className="flex items-center gap-2 font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={!!selected[it.id]}
                      onChange={(e) => setSelected((s) => ({ ...s, [it.id]: e.target.checked }))}
                    />
                    {it.description} ({Number(it.net_weight).toFixed(3)}g)
                  </span>
                  <span className="font-mono font-semibold">{inr(it.line_total)}</span>
                </label>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">Refund Amount ₹</label>
              <input
                type="number"
                step="0.01"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                placeholder={selectedTotal ? selectedTotal.toFixed(2) : '0.00'}
                className="form-input font-mono"
              />
            </div>
            <div>
              <label className="form-label">Store Credit ₹</label>
              <input
                type="number"
                step="0.01"
                value={storeCreditAmount}
                onChange={(e) => setStoreCreditAmount(e.target.value)}
                className="form-input font-mono"
              />
            </div>
            <div className="col-span-2">
              <label className="form-label">Reason</label>
              <input value={reason} onChange={(e) => setReason(e.target.value)} className="form-input" placeholder="e.g. Size exchange or defect" />
            </div>
          </div>

          <Button onClick={() => submit(false)} loading={saving} disabled={!invoiceId || !selectedItems.length}>
            Process Traceable Return
          </Button>

          <details className="rounded-xl border border-border/80 bg-surface-alt/50 p-3 text-xs">
            <summary className="cursor-pointer font-medium text-ink">No invoice available? Record an untraceable return</summary>
            <p className="mt-2 text-ink-soft">Requires manager approval before any stock or ledger change is posted.</p>
            <Button size="sm" variant="secondary" className="mt-2.5" onClick={() => submit(true)} loading={saving} disabled={!reason.trim()}>
              Submit for Approval
            </Button>
          </details>
        </div>
      </Card>

      <Card title="Sales Return History">
        <div className="mb-3 relative">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input
            placeholder="Search return #, invoice #, customer…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="form-input pl-8 py-1.5 text-xs"
          />
        </div>
        {returnsQ.isError && <ErrorBanner error={returnsQ.error} onRetry={returnsQ.refetch} />}
        {returnsQ.isLoading ? (
          <LoadingBlock label="Loading sales returns…" />
        ) : returns.length === 0 ? (
          <EmptyState icon={RotateCcw} title="No sales returns yet" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Return #</th>
                  <th>Date</th>
                  <th>Status</th>
                  <th className="text-right">Refund</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {returns.map((r) => (
                  <tr key={r.id}>
                    <td className="font-mono text-xs font-semibold">{r.return_no}</td>
                    <td className="text-xs text-ink-soft">{r.return_date}</td>
                    <td>
                      <Badge variant={r.approval_status === 'pending_approval' ? 'warning' : 'success'}>
                        {String(r.approval_status || '').replace(/_/g, ' ')}
                      </Badge>
                    </td>
                    <td className="text-right font-mono font-semibold">{inr(r.refund_amount)}</td>
                    <td className="text-right">
                      {r.approval_status === 'pending_approval' && can('returns.approve_untraceable') && (
                        <Button size="xs" onClick={() => approve(r.id)}>Approve</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4">
          <Pagination page={page} totalPages={returnsQ.data?.total_pages || 1} total={returnsQ.data?.total} limit={10} onPageChange={setPage} />
        </div>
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
  const [refundAmount, setRefundAmount] = useState('');
  const [saving, setSaving] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');

  const suppliersQ = useQuery({ queryKey: ['suppliers'], queryFn: () => suppliersApi.list({ limit: 100 }) });
  const piecesQ = useQuery({
    queryKey: ['pieces-by-supplier', supplierId],
    queryFn: () => piecesApi.list({ supplier_id: supplierId, status: 'in_stock', limit: 100 }),
    enabled: !!supplierId,
  });
  const returnsQ = useQuery({
    queryKey: ['purchase-returns', page, search],
    queryFn: () => purchaseReturnsApi.list({ page, limit: 10, search: search || undefined }),
  });

  const suppliers = toArray(suppliersQ.data);
  const pieces = toArray(piecesQ.data);
  const returns = toArray(returnsQ.data);

  const selectedPieces = pieces.filter((p) => selected[p.id]);
  const selectedTotal = selectedPieces.reduce((s, p) => s + Number(p.purchase_cost), 0);

  const submit = async () => {
    setSaving(true);
    try {
      const res = await purchaseReturnsApi.create({
        supplier_id: supplierId,
        return_date: new Date().toISOString().slice(0, 10),
        reason,
        items: selectedPieces.map((p) => ({ piece_id: p.id, net_weight: p.net_weight, amount: p.purchase_cost })),
        refund_amount: Number(refundAmount) || selectedTotal,
      });
      toast(`Purchase return ${res.return_no} created`);
      setSelected({});
      setReason('');
      setRefundAmount('');
      qc.invalidateQueries({ queryKey: ['purchase-returns'] });
      qc.invalidateQueries({ queryKey: ['pieces-by-supplier', supplierId] });
      qc.invalidateQueries({ queryKey: ['pieces'] });
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to create purchase return'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
      <Card title="New Purchase Return">
        <div className="space-y-3.5">
          <div>
            <label className="form-label">Supplier *</label>
            <select
              value={supplierId}
              onChange={(e) => {
                setSupplierId(e.target.value);
                setSelected({});
              }}
              className="form-input"
            >
              <option value="">Select supplier</option>
              {suppliers.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
            </select>
          </div>

          {supplierId && (
            <div className="max-h-60 space-y-1.5 overflow-y-auto">
              {pieces.map((p) => (
                <label
                  key={p.id}
                  className="flex cursor-pointer items-center justify-between rounded-xl border border-border bg-surface-alt/50 px-3 py-2 text-xs"
                >
                  <span className="flex items-center gap-2 font-medium text-ink">
                    <input
                      type="checkbox"
                      checked={!!selected[p.id]}
                      onChange={(e) => setSelected((s) => ({ ...s, [p.id]: e.target.checked }))}
                    />
                    {p.item_name} — <span className="font-mono">{p.barcode}</span> ({Number(p.net_weight).toFixed(3)}g)
                  </span>
                  <span className="font-mono font-semibold">{inr(p.purchase_cost)}</span>
                </label>
              ))}
              {!pieces.length && <p className="text-xs text-ink-soft">No unsold stock from this supplier</p>}
            </div>
          )}

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="form-label">Refund Amount ₹</label>
              <input
                type="number"
                step="0.01"
                value={refundAmount}
                onChange={(e) => setRefundAmount(e.target.value)}
                placeholder={selectedTotal ? selectedTotal.toFixed(2) : '0.00'}
                className="form-input font-mono"
              />
            </div>
            <div>
              <label className="form-label">Reason</label>
              <input value={reason} onChange={(e) => setReason(e.target.value)} className="form-input" />
            </div>
          </div>

          <Button onClick={submit} loading={saving} disabled={!supplierId || !selectedPieces.length}>
            Process Purchase Return
          </Button>
        </div>
      </Card>

      <Card title="Purchase Return History">
        <div className="mb-3 relative">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input
            placeholder="Search return #, supplier, reason…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="form-input pl-8 py-1.5 text-xs"
          />
        </div>
        {returnsQ.isError && <ErrorBanner error={returnsQ.error} onRetry={returnsQ.refetch} />}
        {returnsQ.isLoading ? (
          <LoadingBlock label="Loading purchase returns…" />
        ) : returns.length === 0 ? (
          <EmptyState icon={RotateCcw} title="No purchase returns yet" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Return #</th>
                  <th>Supplier</th>
                  <th>Date</th>
                  <th className="text-right">Refund</th>
                </tr>
              </thead>
              <tbody>
                {returns.map((r) => (
                  <tr key={r.id}>
                    <td className="font-mono text-xs font-semibold">{r.return_no}</td>
                    <td className="text-xs text-ink">{r.supplier_name || '—'}</td>
                    <td className="text-xs text-ink-soft">{r.return_date}</td>
                    <td className="text-right font-mono font-semibold">{inr(r.refund_amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4">
          <Pagination page={page} totalPages={returnsQ.data?.total_pages || 1} total={returnsQ.data?.total} limit={10} onPageChange={setPage} />
        </div>
      </Card>
    </div>
  );
}

export default function Returns() {
  const [tab, setTab] = useState('sales');
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={RotateCcw}
        title="Sales & Purchase Returns"
        subtitle="Handle customer returns, untraceable return approvals & supplier stock returns"
      />
      <Tabs
        tabs={[
          { key: 'sales', label: 'Sales Returns' },
          { key: 'purchase', label: 'Purchase Returns' },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === 'sales' ? <SalesReturnPanel /> : <PurchaseReturnPanel />}
    </div>
  );
}
