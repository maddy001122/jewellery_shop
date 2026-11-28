import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { FileText, Search, Plus, Eye, Printer, Edit2, Ban, Trash2, X } from 'lucide-react';
import { invoicesApi, customersApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Modal } from '../components/Modal.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { PrintPreviewModal } from '../components/PrintPreviewModal.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getErrorMessage, inr, toArray } from '../utils/format.js';

const STATUS_VARIANT = {
  completed: 'success',
  held: 'warning',
  cancelled: 'danger',
};

function ViewInvoiceModal({ invoice, onClose, onPrint }) {
  if (!invoice) return null;
  return (
    <Modal
      title={`Invoice ${invoice.invoice_number || `HOLD-${invoice.id}`}`}
      subtitle={`${invoice.invoice_date || invoice.created_at} · ${invoice.customer_name || 'Walk-in Customer'}`}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3 rounded-xl border border-border bg-surface-alt/60 p-3 text-xs sm:grid-cols-4">
          <div>
            <span className="text-ink-soft">Status</span>
            <div className="mt-1"><Badge variant={STATUS_VARIANT[invoice.status] || 'neutral'}>{invoice.status}</Badge></div>
          </div>
          <div>
            <span className="text-ink-soft">Grand Total</span>
            <div className="mt-1 font-mono font-bold text-ink">{inr(invoice.grand_total)}</div>
          </div>
          <div>
            <span className="text-ink-soft">Paid</span>
            <div className="mt-1 font-mono font-semibold text-success">{inr(invoice.paid_amount)}</div>
          </div>
          <div>
            <span className="text-ink-soft">Due</span>
            <div className="mt-1 font-mono font-semibold text-warning">{inr(invoice.due_amount)}</div>
          </div>
        </div>

        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Item</th>
                <th>Purity</th>
                <th className="text-right">Net Wt</th>
                <th className="text-right">Rate/g</th>
                <th className="text-right">Making</th>
                <th className="text-right">Total</th>
              </tr>
            </thead>
            <tbody>
              {toArray(invoice.items).map((it, i) => (
                <tr key={it.id || i}>
                  <td className="font-medium">{it.description}</td>
                  <td><Badge variant="gold">{it.karat_label || it.purity_id}</Badge></td>
                  <td className="text-right font-mono text-xs">{Number(it.net_weight).toFixed(3)}g</td>
                  <td className="text-right font-mono text-xs">{inr(it.rate_per_gram_used)}</td>
                  <td className="text-right font-mono text-xs">{inr(it.making_charge_amount)}</td>
                  <td className="text-right font-mono font-semibold">{inr(it.line_total)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <Button icon={<Printer size={14} />} onClick={() => onPrint(invoice)}>Print Preview</Button>
        </div>
      </div>
    </Modal>
  );
}

function UpdateInvoiceModal({ invoice, onClose, onSaved }) {
  const toast = useToast();
  const [customerId, setCustomerId] = useState(invoice.customer_id ? String(invoice.customer_id) : '');
  const [payAmount, setPayAmount] = useState('');
  const [payMethod, setPayMethod] = useState('cash');
  const [payRef, setPayRef] = useState('');
  const [saving, setSaving] = useState(false);

  const customersQ = useQuery({
    queryKey: ['customers-all-inv'],
    queryFn: () => customersApi.list({ limit: 100 }),
  });
  const customers = toArray(customersQ.data);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await invoicesApi.update(invoice.id, {
        customer_id: customerId || null,
        additional_payment_amount: Number(payAmount) || 0,
        additional_payment_method: payMethod,
        additional_payment_ref: payRef || null,
      });
      toast('Invoice updated');
      onSaved();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to update invoice'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={`Update Invoice ${invoice.invoice_number}`}
      subtitle={`Current Due: ${inr(invoice.due_amount)}`}
      onClose={onClose}
      maxWidth="max-w-md"
    >
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="form-label">Customer</label>
          <select value={customerId} onChange={(e) => setCustomerId(e.target.value)} className="form-input">
            <option value="">Walk-in Customer</option>
            {customers.map((c) => (
              <option key={c.id} value={c.id}>{c.name} ({c.mobile})</option>
            ))}
          </select>
        </div>

        {invoice.status === 'completed' && Number(invoice.due_amount) > 0 && (
          <div className="space-y-3 rounded-xl border border-border bg-surface-alt/60 p-3.5">
            <div className="text-xs font-bold uppercase tracking-wider text-gold-dark">Record Due Payment</div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="form-label">Amount ₹</label>
                <input
                  type="number"
                  step="0.01"
                  max={invoice.due_amount}
                  placeholder={invoice.due_amount}
                  value={payAmount}
                  onChange={(e) => setPayAmount(e.target.value)}
                  className="form-input font-mono"
                />
              </div>
              <div>
                <label className="form-label">Method</label>
                <select value={payMethod} onChange={(e) => setPayMethod(e.target.value)} className="form-input">
                  <option value="cash">Cash</option>
                  <option value="upi">UPI</option>
                  <option value="card">Card</option>
                  <option value="bank_transfer">Bank Transfer</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="form-label">Reference #</label>
                <input value={payRef} onChange={(e) => setPayRef(e.target.value)} placeholder="Optional UPI / Txn ID" className="form-input" />
              </div>
            </div>
          </div>
        )}

        <div className="flex justify-end gap-2 pt-1">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Save Changes</Button>
        </div>
      </form>
    </Modal>
  );
}

function CancelInvoiceModal({ invoice, onClose, onCancelled }) {
  const toast = useToast();
  const [reason, setReason] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await invoicesApi.cancel(invoice.id, reason || 'Cancelled from Invoices page');
      toast(`Invoice ${invoice.invoice_number} cancelled`);
      onCancelled();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to cancel invoice'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Cancel Invoice ${invoice.invoice_number}?`} subtitle="Sold pieces return to stock & credit dues reverse" onClose={onClose} maxWidth="max-w-sm">
      <form onSubmit={submit} className="space-y-4">
        <div>
          <label className="form-label">Cancellation Reason *</label>
          <input
            required
            autoFocus
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="e.g. Customer changed item"
            className="form-input"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Back</Button>
          <Button type="submit" variant="danger" loading={saving}>Confirm Cancel</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Invoices() {
  const { can } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const qc = useQueryClient();

  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [viewInvoice, setViewInvoice] = useState(null);
  const [printInvoice, setPrintInvoice] = useState(null);
  const [editInvoice, setEditInvoice] = useState(null);
  const [cancelInvoice, setCancelInvoice] = useState(null);
  const [deleteInvoice, setDeleteInvoice] = useState(null);
  const [deleting, setDeleting] = useState(false);

  const invoicesQ = useQuery({
    queryKey: ['invoices-list', page, status, search],
    queryFn: () => invoicesApi.list({ page, status, search: search || undefined, limit: 10 }),
  });

  const rows = toArray(invoicesQ.data);

  const loadFullAnd = async (id, setter) => {
    try {
      const full = await invoicesApi.get(id);
      setter(full);
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to load invoice details'), 'error');
    }
  };

  const handleEdit = (inv) => {
    if (inv.status === 'held') {
      navigate(`/pos?resume=${inv.id}`);
    } else {
      setEditInvoice(inv);
    }
  };

  const confirmDelete = async () => {
    if (!deleteInvoice) return;
    setDeleting(true);
    try {
      await invoicesApi.remove(deleteInvoice.id);
      toast(`Invoice ${deleteInvoice.invoice_number || `HOLD-${deleteInvoice.id}`} deleted`);
      setDeleteInvoice(null);
      qc.invalidateQueries({ queryKey: ['invoices-list'] });
      qc.invalidateQueries({ queryKey: ['pos-in-stock'] });
      qc.invalidateQueries({ queryKey: ['pieces'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to delete invoice'), 'error');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={FileText}
        title="Invoices & Bills"
        subtitle="View, print, update, cancel or delete completed, held & cancelled bills"
        actions={
          <Link to="/pos">
            <Button icon={<Plus size={16} />}>New Bill</Button>
          </Link>
        }
      />

      {invoicesQ.isError && <ErrorBanner error={invoicesQ.error} onRetry={invoicesQ.refetch} />}

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { value: 'all', label: 'All' },
              { value: 'completed', label: 'Completed' },
              { value: 'held', label: 'Held' },
              { value: 'cancelled', label: 'Cancelled' },
            ].map((opt) => (
              <Button
                key={opt.value}
                size="sm"
                variant={status === opt.value ? 'primary' : 'secondary'}
                onClick={() => { setStatus(opt.value); setPage(1); }}
              >
                {opt.label}
              </Button>
            ))}
          </div>

          <div className="relative w-full sm:w-72">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input
              placeholder="Search invoice #, customer, mobile, status…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="form-input pl-9 pr-8"
            />
            {search && (
              <button
                type="button"
                onClick={() => { setSearch(''); setPage(1); }}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink"
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            )}
          </div>
        </div>

        {invoicesQ.isLoading ? (
          <LoadingBlock label="Loading invoices…" />
        ) : rows.length === 0 ? (
          <EmptyState icon={FileText} title="No invoices found" description="Create a sale in POS Billing to see invoices here." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Invoice #</th>
                  <th>Date</th>
                  <th>Customer</th>
                  <th className="text-center">Items</th>
                  <th className="text-right">Total</th>
                  <th className="text-right">Paid</th>
                  <th className="text-right">Due</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((inv) => (
                  <tr key={inv.id}>
                    <td className="font-mono text-xs font-semibold text-ink">
                      {inv.invoice_number || `HOLD-${inv.id}`}
                    </td>
                    <td className="whitespace-nowrap text-xs text-ink-soft">
                      {inv.invoice_date || inv.created_at}
                    </td>
                    <td>
                      <div className="text-sm font-medium text-ink">{inv.customer_name || 'Walk-in Customer'}</div>
                      {inv.customer_mobile && <div className="font-mono text-[11px] text-ink-soft">{inv.customer_mobile}</div>}
                    </td>
                    <td className="text-center font-mono text-xs">{inv.item_count ?? '—'}</td>
                    <td className="text-right font-mono font-bold text-ink">{inr(inv.grand_total)}</td>
                    <td className="text-right font-mono text-xs text-success">{inr(inv.paid_amount)}</td>
                    <td className="text-right font-mono text-xs">
                      {Number(inv.due_amount) > 0 ? (
                        <Badge variant="warning">{inr(inv.due_amount)}</Badge>
                      ) : (
                        <span className="text-ink-soft">₹0</span>
                      )}
                    </td>
                    <td>
                      <Badge variant={STATUS_VARIANT[inv.status] || 'neutral'}>{inv.status}</Badge>
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <button
                          type="button"
                          onClick={() => loadFullAnd(inv.id, setViewInvoice)}
                          title="View Invoice"
                          aria-label="View Invoice"
                          className="rounded-lg p-1.5 text-ink-soft transition-colors hover:bg-surface-alt hover:text-info"
                        >
                          <Eye size={15} />
                        </button>
                        <button
                          type="button"
                          onClick={() => loadFullAnd(inv.id, setPrintInvoice)}
                          title="Print Invoice"
                          aria-label="Print Invoice"
                          className="rounded-lg p-1.5 text-ink-soft transition-colors hover:bg-surface-alt hover:text-gold-dark"
                        >
                          <Printer size={15} />
                        </button>
                        {inv.status !== 'cancelled' && (
                          <button
                            type="button"
                            onClick={() => handleEdit(inv)}
                            title={inv.status === 'held' ? 'Resume & Edit in POS' : 'Update Customer / Payment'}
                            aria-label="Update Invoice"
                            className="rounded-lg p-1.5 text-ink-soft transition-colors hover:bg-surface-alt hover:text-ink"
                          >
                            <Edit2 size={15} />
                          </button>
                        )}
                        {inv.status === 'completed' && can('billing.cancel_invoice') && (
                          <button
                            type="button"
                            onClick={() => setCancelInvoice(inv)}
                            title="Cancel Invoice"
                            aria-label="Cancel Invoice"
                            className="rounded-lg p-1.5 text-ink-soft transition-colors hover:bg-warning/15 hover:text-warning"
                          >
                            <Ban size={15} />
                          </button>
                        )}
                        {(inv.status === 'held' || can('billing.cancel_invoice')) && (
                          <button
                            type="button"
                            onClick={() => setDeleteInvoice(inv)}
                            title="Delete Invoice"
                            aria-label="Delete Invoice"
                            className="rounded-lg p-1.5 text-ink-soft transition-colors hover:bg-danger/15 hover:text-danger"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4">
          <Pagination page={page} totalPages={invoicesQ.data?.total_pages || 1} total={invoicesQ.data?.total} limit={10} onPageChange={setPage} />
        </div>
      </Card>

      {viewInvoice && (
        <ViewInvoiceModal
          invoice={viewInvoice}
          onClose={() => setViewInvoice(null)}
          onPrint={(inv) => {
            setViewInvoice(null);
            setPrintInvoice(inv);
          }}
        />
      )}

      {printInvoice && <PrintPreviewModal invoice={printInvoice} onClose={() => setPrintInvoice(null)} />}

      {editInvoice && (
        <UpdateInvoiceModal
          invoice={editInvoice}
          onClose={() => setEditInvoice(null)}
          onSaved={() => {
            setEditInvoice(null);
            qc.invalidateQueries({ queryKey: ['invoices-list'] });
            qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
          }}
        />
      )}

      {cancelInvoice && (
        <CancelInvoiceModal
          invoice={cancelInvoice}
          onClose={() => setCancelInvoice(null)}
          onCancelled={() => {
            setCancelInvoice(null);
            qc.invalidateQueries({ queryKey: ['invoices-list'] });
            qc.invalidateQueries({ queryKey: ['pieces'] });
            qc.invalidateQueries({ queryKey: ['pos-in-stock'] });
            qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
          }}
        />
      )}

      <ConfirmDialog
        open={!!deleteInvoice}
        title="Delete Invoice?"
        message={`Permanently delete ${deleteInvoice?.invoice_number || `HOLD-${deleteInvoice?.id}`}? Any sold/reserved pieces will return to stock.`}
        confirmLabel="Delete"
        loading={deleting}
        onCancel={() => setDeleteInvoice(null)}
        onConfirm={confirmDelete}
      />
    </div>
  );
}
