import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { repairJobsApi, customersApi, goldsmithsApi, metalTypesApi, puritiesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { useToast } from '../components/Toast.jsx';

const STATUS_VARIANT = { received: 'info', with_goldsmith: 'warning', ready: 'success', delivered: 'neutral', cancelled: 'danger' };
const NEXT_STATUS = { received: ['with_goldsmith', 'ready', 'cancelled'], with_goldsmith: ['ready', 'cancelled'], ready: ['delivered', 'cancelled'] };

function JobForm({ onClose, onSaved }) {
  const toast = useToast();
  const [customerSearch, setCustomerSearch] = useState('');
  const [form, setForm] = useState({ customer_id: '', item_description: '', received_weight: '', metal_type_id: '', purity_id: '', repair_type: '', job_charges: 0, expected_delivery_date: '' });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const { data: customers } = useQuery({ queryKey: ['customers-search-repair', customerSearch], queryFn: () => customersApi.list({ search: customerSearch, limit: 8 }), enabled: customerSearch.length > 1 });
  const { data: metalTypes } = useQuery({ queryKey: ['metal-types'], queryFn: () => metalTypesApi.list() });
  const { data: purities } = useQuery({ queryKey: ['purities'], queryFn: () => puritiesApi.list({ limit: 100 }) });

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await repairJobsApi.create(form);
      toast(`Job ${res.job_no} created`);
      onSaved();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to save', 'error');
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-xl bg-surface p-5 shadow-xl">
        <h3 className="mb-4 font-semibold">New Repair Job</h3>
        <label className="text-sm font-medium">Customer</label>
        <input placeholder="Search by name or mobile…" value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" />
        {customers?.data?.length > 0 && !form.customer_id && (
          <div className="mt-1 max-h-28 overflow-y-auto rounded-lg border border-border">
            {customers.data.map((c) => (
              <button type="button" key={c.id} onClick={() => { set('customer_id', c.id); setCustomerSearch(`${c.name} (${c.mobile})`); }} className="block w-full px-3 py-1.5 text-left text-sm hover:bg-surface-alt">{c.name} — {c.mobile}</button>
            ))}
          </div>
        )}

        <div className="mt-3 grid grid-cols-2 gap-3">
          <div className="col-span-2"><label className="text-sm font-medium">Item Description</label>
            <input required value={form.item_description} onChange={(e) => set('item_description', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Received Weight (g)</label>
            <input required type="number" step="0.001" value={form.received_weight} onChange={(e) => set('received_weight', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Repair Type</label>
            <input required value={form.repair_type} onChange={(e) => set('repair_type', e.target.value)} placeholder="e.g. Clasp repair" className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Metal</label>
            <select required value={form.metal_type_id} onChange={(e) => set('metal_type_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Select</option>{metalTypes?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select></div>
          <div><label className="text-sm font-medium">Purity</label>
            <select value={form.purity_id} onChange={(e) => set('purity_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Select</option>{purities?.data?.filter((p) => String(p.metal_type_id) === String(form.metal_type_id)).map((p) => <option key={p.id} value={p.id}>{p.karat_label}</option>)}
            </select></div>
          <div><label className="text-sm font-medium">Job Charges ₹</label>
            <input type="number" step="0.01" value={form.job_charges} onChange={(e) => set('job_charges', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Expected Delivery</label>
            <input type="date" value={form.expected_delivery_date} onChange={(e) => set('expected_delivery_date', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving} disabled={!form.customer_id}>Save</Button>
        </div>
      </form>
    </div>
  );
}

export default function Repairs() {
  const [showForm, setShowForm] = useState(false);
  const [statusFilter, setStatusFilter] = useState('');
  const qc = useQueryClient();
  const toast = useToast();
  const { data: jobs } = useQuery({ queryKey: ['repair-jobs', statusFilter], queryFn: () => repairJobsApi.list(statusFilter ? { status: statusFilter } : {}) });

  const refresh = () => qc.invalidateQueries({ queryKey: ['repair-jobs'] });

  const advance = async (job, status) => {
    try {
      await repairJobsApi.updateStatus(job.id, { status, delivered_weight: status === 'delivered' ? job.received_weight : undefined });
      toast(`Job moved to ${status}`);
      refresh();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to update', 'error');
    }
  };

  const pay = async (job) => {
    try {
      await repairJobsApi.recordPayment(job.id, { payment_mode: 'cash', amount: job.job_charges });
      toast('Payment recorded');
      refresh();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to record payment', 'error');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="rounded-lg border border-border px-3 py-2 text-sm">
          <option value="">All statuses</option>
          <option value="received">Received</option>
          <option value="with_goldsmith">With Goldsmith</option>
          <option value="ready">Ready</option>
          <option value="delivered">Delivered</option>
          <option value="cancelled">Cancelled</option>
        </select>
        <Button icon={<Plus size={16} />} onClick={() => setShowForm(true)}>New Repair Job</Button>
      </div>

      <Card>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-ink-soft">
              <th className="pb-2">Job #</th><th className="pb-2">Customer</th><th className="pb-2">Item</th>
              <th className="pb-2 text-right">Wt (g)</th><th className="pb-2">Status</th><th className="pb-2">Payment</th><th className="pb-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {jobs?.map((j) => (
              <tr key={j.id} className="border-t border-border">
                <td className="py-2">{j.job_no}</td>
                <td className="py-2">{j.customer_name}</td>
                <td className="py-2">{j.item_description}</td>
                <td className="py-2 text-right">{Number(j.received_weight).toFixed(3)}</td>
                <td className="py-2"><Badge variant={STATUS_VARIANT[j.status]}>{j.status}</Badge></td>
                <td className="py-2">
                  {j.payment_status === 'paid' ? <Badge variant="success">Paid</Badge> : <Badge variant="warning">Pending</Badge>}
                </td>
                <td className="py-2 text-right space-x-1">
                  {(NEXT_STATUS[j.status] || []).map((s) => (
                    <Button key={s} size="sm" variant="secondary" onClick={() => advance(j, s)}>{s.replace('_', ' ')}</Button>
                  ))}
                  {j.payment_status === 'pending' && j.status === 'delivered' && (
                    <Button size="sm" onClick={() => pay(j)}>Mark Paid</Button>
                  )}
                </td>
              </tr>
            ))}
            {!jobs?.length && <tr><td colSpan={7} className="py-6 text-center text-ink-soft">No repair jobs yet</td></tr>}
          </tbody>
        </table>
      </Card>

      {showForm && <JobForm onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); refresh(); }} />}
    </div>
  );
}
