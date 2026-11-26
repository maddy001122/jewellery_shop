import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { customersApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { useToast } from '../components/Toast.jsx';

function CustomerForm({ onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: '', mobile: '', address: '', city: '', dob: '', anniversary_date: '', notes: '' });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await customersApi.create(form);
      toast('Customer added');
      onSaved();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to save', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-xl bg-surface p-5 shadow-xl">
        <h3 className="mb-4 font-semibold">Add Customer</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="text-sm font-medium">Name</label>
            <input required value={form.name} onChange={(e) => set('name', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium">Mobile</label>
            <input required value={form.mobile} onChange={(e) => set('mobile', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium">City</label>
            <input value={form.city} onChange={(e) => set('city', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" />
          </div>
          <div className="col-span-2">
            <label className="text-sm font-medium">Address</label>
            <input value={form.address} onChange={(e) => set('address', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium">Date of Birth</label>
            <input type="date" value={form.dob} onChange={(e) => set('dob', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium">Anniversary</label>
            <input type="date" value={form.anniversary_date} onChange={(e) => set('anniversary_date', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" />
          </div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Save</Button>
        </div>
      </form>
    </div>
  );
}

export default function Customers() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['customers', page, search], queryFn: () => customersApi.list({ page, search }) });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <input placeholder="Search by name or mobile…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-64 rounded-lg border border-border px-3 py-2 text-sm" />
        <Button icon={<Plus size={16} />} onClick={() => setShowForm(true)}>Add Customer</Button>
      </div>
      <Card>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-ink-soft">
              <th className="pb-2">Name</th><th className="pb-2">Mobile</th><th className="pb-2">City</th><th className="pb-2 text-right">Outstanding</th>
            </tr>
          </thead>
          <tbody>
            {data?.data?.map((c) => (
              <tr key={c.id} className="border-t border-border">
                <td className="py-2">{c.name}</td>
                <td className="py-2">{c.mobile}</td>
                <td className="py-2">{c.city || '—'}</td>
                <td className="py-2 text-right">{c.outstanding > 0 ? <Badge variant="warning">₹{Number(c.outstanding).toLocaleString('en-IN')}</Badge> : <Badge variant="success">Clear</Badge>}</td>
              </tr>
            ))}
            {!data?.data?.length && <tr><td colSpan={4} className="py-6 text-center text-ink-soft">No customers yet</td></tr>}
          </tbody>
        </table>
        <div className="mt-3 flex justify-end"><Pagination page={page} totalPages={data?.total_pages || 1} onPageChange={setPage} /></div>
      </Card>
      {showForm && <CustomerForm onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); qc.invalidateQueries({ queryKey: ['customers'] }); }} />}
    </div>
  );
}
