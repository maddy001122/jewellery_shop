import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Wrench, X, Search } from 'lucide-react';
import { repairJobsApi, customersApi, metalTypesApi, puritiesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Modal } from '../components/Modal.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { cleanPayload, getErrorMessage, inr, toArray } from '../utils/format.js';

const STATUS_VARIANT = { received: 'info', with_goldsmith: 'warning', ready: 'success', delivered: 'neutral', cancelled: 'danger' };
const NEXT_STATUS = {
  received: ['with_goldsmith', 'ready', 'cancelled'],
  with_goldsmith: ['ready', 'cancelled'],
  ready: ['delivered', 'cancelled'],
};

function JobForm({ onClose, onSaved }) {
  const toast = useToast();
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [form, setForm] = useState({
    item_description: '',
    received_weight: '',
    metal_type_id: '',
    purity_id: '',
    repair_type: '',
    job_charges: 0,
    expected_delivery_date: '',
  });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const customersQ = useQuery({
    queryKey: ['customers-search-repair', customerSearch],
    queryFn: () => customersApi.list({ search: customerSearch, limit: 8 }),
    enabled: customerSearch.trim().length > 1 && !selectedCustomer,
  });
  const metalTypesQ = useQuery({ queryKey: ['metal-types'], queryFn: () => metalTypesApi.list() });
  const puritiesQ = useQuery({ queryKey: ['purities'], queryFn: () => puritiesApi.list({ limit: 100 }) });

  const submit = async (e) => {
    e.preventDefault();
    if (!selectedCustomer?.id) return;
    setSaving(true);
    try {
      const res = await repairJobsApi.create(cleanPayload({ ...form, customer_id: selectedCustomer.id }));
      toast(`Job ${res.job_no} created`);
      onSaved();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to create repair job'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="New Customer Repair Job" onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={submit} className="space-y-3.5">
        <div>
          <label className="form-label">Customer *</label>
          {selectedCustomer ? (
            <div className="flex items-center justify-between rounded-xl border border-gold/35 bg-gold-light/40 px-3 py-2">
              <span className="text-sm font-semibold text-ink">{selectedCustomer.name} ({selectedCustomer.mobile})</span>
              <button
                type="button"
                onClick={() => {
                  setSelectedCustomer(null);
                  setCustomerSearch('');
                }}
                className="text-ink-soft hover:text-danger"
              >
                <X size={15} />
              </button>
            </div>
          ) : (
            <>
              <input
                placeholder="Search by name or mobile…"
                value={customerSearch}
                onChange={(e) => setCustomerSearch(e.target.value)}
                className="form-input"
              />
              {toArray(customersQ.data).length > 0 && (
                <div className="mt-1 max-h-28 overflow-y-auto rounded-xl border border-border bg-surface shadow-sm">
                  {toArray(customersQ.data).map((c) => (
                    <button
                      type="button"
                      key={c.id}
                      onClick={() => {
                        setSelectedCustomer(c);
                        setCustomerSearch(`${c.name} (${c.mobile})`);
                      }}
                      className="flex w-full items-center justify-between px-3 py-1.5 text-left text-xs hover:bg-surface-alt"
                    >
                      <span className="font-medium">{c.name}</span>
                      <span className="font-mono text-ink-soft">{c.mobile}</span>
                    </button>
                  ))}
                </div>
              )}
            </>
          )}
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="form-label">Item Description *</label>
            <input required value={form.item_description} onChange={(e) => set('item_description', e.target.value)} className="form-input" placeholder="e.g. Gold chain clasp" />
          </div>
          <div>
            <label className="form-label">Received Weight (g) *</label>
            <input required type="number" step="0.001" min="0.001" value={form.received_weight} onChange={(e) => set('received_weight', e.target.value)} className="form-input font-mono" />
          </div>
          <div>
            <label className="form-label">Repair Type *</label>
            <input required value={form.repair_type} onChange={(e) => set('repair_type', e.target.value)} placeholder="e.g. Soldering" className="form-input" />
          </div>
          <div>
            <label className="form-label">Metal *</label>
            <select
              required
              value={form.metal_type_id}
              onChange={(e) => {
                set('metal_type_id', e.target.value);
                set('purity_id', '');
              }}
              className="form-input"
            >
              <option value="">Select</option>
              {toArray(metalTypesQ.data).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label">Purity</label>
            <select value={form.purity_id} onChange={(e) => set('purity_id', e.target.value)} className="form-input">
              <option value="">Select</option>
              {toArray(puritiesQ.data)
                .filter((p) => String(p.metal_type_id) === String(form.metal_type_id))
                .map((p) => <option key={p.id} value={p.id}>{p.karat_label}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label">Job Charges ₹</label>
            <input type="number" step="0.01" min="0" value={form.job_charges} onChange={(e) => set('job_charges', e.target.value)} className="form-input font-mono" />
          </div>
          <div>
            <label className="form-label">Expected Delivery</label>
            <input type="date" value={form.expected_delivery_date} onChange={(e) => set('expected_delivery_date', e.target.value)} className="form-input" />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving} disabled={!selectedCustomer?.id}>Save Job</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Repairs() {
  const [showForm, setShowForm] = useState(false);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const qc = useQueryClient();
  const toast = useToast();

  const jobsQ = useQuery({
    queryKey: ['repair-jobs', page, search, statusFilter],
    queryFn: () =>
      repairJobsApi.list({
        page,
        limit: 10,
        search: search || undefined,
        status: statusFilter || undefined,
      }),
  });

  const jobs = toArray(jobsQ.data);
  const jobHasAction = (j) =>
    (NEXT_STATUS[j.status]?.length > 0) || (j.payment_status === 'pending' && j.status === 'delivered');
  const hasAnyAction = jobs.some(jobHasAction);
  const refresh = () => qc.invalidateQueries({ queryKey: ['repair-jobs'] });

  const advance = async (job, status) => {
    try {
      await repairJobsApi.updateStatus(job.id, {
        status,
        delivered_weight: status === 'delivered' ? job.received_weight : undefined,
      });
      toast(`Job moved to ${status.replace('_', ' ')}`);
      refresh();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to update job status'), 'error');
    }
  };

  const pay = async (job) => {
    try {
      await repairJobsApi.recordPayment(job.id, { payment_mode: 'cash', amount: job.job_charges });
      toast('Payment recorded');
      refresh();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to record payment'), 'error');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={Wrench}
        title="Customer Repair Jobs"
        subtitle="Track customer jewellery repairs, weights, workshop status & service charges"
        actions={<Button icon={<Plus size={16} />} onClick={() => setShowForm(true)}>New Repair Job</Button>}
      />

      {jobsQ.isError && <ErrorBanner error={jobsQ.error} onRetry={jobsQ.refetch} />}

      <Card>
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { value: '', label: 'All' },
              { value: 'received', label: 'Received' },
              { value: 'with_goldsmith', label: 'With Goldsmith' },
              { value: 'ready', label: 'Ready' },
              { value: 'delivered', label: 'Delivered' },
              { value: 'cancelled', label: 'Cancelled' },
            ].map((opt) => (
              <Button
                key={opt.value}
                size="sm"
                variant={statusFilter === opt.value ? 'primary' : 'secondary'}
                onClick={() => { setStatusFilter(opt.value); setPage(1); }}
              >
                {opt.label}
              </Button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input
              placeholder="Search job #, customer, item…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="form-input pl-9"
            />
          </div>
        </div>

        {jobsQ.isLoading ? (
          <LoadingBlock label="Loading repair jobs…" />
        ) : jobs.length === 0 ? (
          <EmptyState icon={Wrench} title="No repair jobs found" description="Create a new repair ticket when a customer brings jewellery for repair." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Job #</th>
                  <th>Customer</th>
                  <th>Item</th>
                  <th className="text-right">Wt (g)</th>
                  <th className="text-right">Charges</th>
                  <th>Status</th>
                  <th>Payment</th>
                  {hasAnyAction && <th className="text-right">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {jobs.map((j) => (
                  <tr key={j.id}>
                    <td className="font-mono text-xs font-semibold text-ink">{j.job_no}</td>
                    <td>
                      <div className="text-sm font-medium">{j.customer_name}</div>
                      {j.customer_mobile && <div className="font-mono text-[11px] text-ink-soft">{j.customer_mobile}</div>}
                    </td>
                    <td className="text-xs">{j.item_description}</td>
                    <td className="text-right font-mono text-xs">{Number(j.received_weight).toFixed(3)}</td>
                    <td className="text-right font-mono text-xs font-semibold">{inr(j.job_charges)}</td>
                    <td><Badge variant={STATUS_VARIANT[j.status] || 'neutral'}>{String(j.status).replace('_', ' ')}</Badge></td>
                    <td>
                      {j.payment_status === 'paid' ? <Badge variant="success">Paid</Badge> : <Badge variant="warning">Pending</Badge>}
                    </td>
                    {hasAnyAction && (
                      <td className="text-right space-x-1">
                        {(NEXT_STATUS[j.status] || []).map((s) => (
                          <Button key={s} size="xs" variant="secondary" onClick={() => advance(j, s)}>
                            {s.replace('_', ' ')}
                          </Button>
                        ))}
                        {j.payment_status === 'pending' && j.status === 'delivered' && (
                          <Button size="xs" onClick={() => pay(j)}>Mark Paid</Button>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4">
          <Pagination page={page} totalPages={jobsQ.data?.total_pages || 1} total={jobsQ.data?.total} limit={10} onPageChange={setPage} />
        </div>
      </Card>

      {showForm && (
        <JobForm
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false);
            refresh();
          }}
        />
      )}
    </div>
  );
}
