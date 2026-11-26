import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { suppliersApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { useToast } from '../components/Toast.jsx';

function SupplierForm({ onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: '', contact_number: '', address: '', gstin: '', opening_balance: 0, payment_terms: '' });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await suppliersApi.create(form);
      toast('Supplier added');
      onSaved();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to save', 'error');
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-xl bg-surface p-5 shadow-xl">
        <h3 className="mb-4 font-semibold">Add Supplier</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><label className="text-sm font-medium">Name</label>
            <input required value={form.name} onChange={(e) => set('name', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Contact</label>
            <input value={form.contact_number} onChange={(e) => set('contact_number', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">GSTIN</label>
            <input value={form.gstin} onChange={(e) => set('gstin', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div className="col-span-2"><label className="text-sm font-medium">Address</label>
            <input value={form.address} onChange={(e) => set('address', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Opening Balance</label>
            <input type="number" value={form.opening_balance} onChange={(e) => set('opening_balance', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Payment Terms</label>
            <input value={form.payment_terms} onChange={(e) => set('payment_terms', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Save</Button>
        </div>
      </form>
    </div>
  );
}

export default function Suppliers() {
  const [showForm, setShowForm] = useState(false);
  const qc = useQueryClient();
  const { data } = useQuery({ queryKey: ['suppliers'], queryFn: () => suppliersApi.list({ limit: 100 }) });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end"><Button icon={<Plus size={16} />} onClick={() => setShowForm(true)}>Add Supplier</Button></div>
      <Card>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">Name</th><th className="pb-2">Contact</th><th className="pb-2">GSTIN</th></tr></thead>
          <tbody>
            {data?.data?.map((s) => (
              <tr key={s.id} className="border-t border-border"><td className="py-2">{s.name}</td><td className="py-2">{s.contact_number || '—'}</td><td className="py-2">{s.gstin || '—'}</td></tr>
            ))}
            {!data?.data?.length && <tr><td colSpan={3} className="py-6 text-center text-ink-soft">No suppliers yet</td></tr>}
          </tbody>
        </table>
      </Card>
      {showForm && <SupplierForm onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); qc.invalidateQueries({ queryKey: ['suppliers'] }); }} />}
    </div>
  );
}
