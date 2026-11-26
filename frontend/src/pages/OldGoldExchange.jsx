import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { oldGoldApi, customersApi, metalTypesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { useToast } from '../components/Toast.jsx';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function OldGoldExchange() {
  const toast = useToast();
  const qc = useQueryClient();
  const [customerSearch, setCustomerSearch] = useState('');
  const [form, setForm] = useState({ customer_id: '', metal_type_id: '', gross_weight: '', stone_weight: 0, touch_percent: '', melting_deduction_percent: '' });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const { data: customers } = useQuery({ queryKey: ['customers-search-oge', customerSearch], queryFn: () => customersApi.list({ search: customerSearch, limit: 8 }), enabled: customerSearch.length > 1 });
  const { data: metalTypes } = useQuery({ queryKey: ['metal-types'], queryFn: () => metalTypesApi.list() });
  const { data: exchanges } = useQuery({ queryKey: ['old-gold-list'], queryFn: () => oldGoldApi.list({}) });

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = { ...form };
      if (payload.melting_deduction_percent === '') delete payload.melting_deduction_percent;
      const res = await oldGoldApi.create(payload);
      toast(`Exchange ${res.exchange_no} created — valuation ${inr(res.valuation_amount)}`);
      setForm({ customer_id: '', metal_type_id: '', gross_weight: '', stone_weight: 0, touch_percent: '', melting_deduction_percent: '' });
      setCustomerSearch('');
      qc.invalidateQueries({ queryKey: ['old-gold-list'] });
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to create exchange', 'error');
    } finally { setSaving(false); }
  };

  return (
    <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
      <Card title="New Old Gold Exchange">
        <form onSubmit={submit} className="flex flex-col gap-3">
          <div>
            <label className="text-sm font-medium">Customer</label>
            <input placeholder="Search by name or mobile…" value={customerSearch} onChange={(e) => setCustomerSearch(e.target.value)}
              className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" />
            {customers?.data?.length > 0 && !form.customer_id && (
              <div className="mt-1 max-h-32 overflow-y-auto rounded-lg border border-border">
                {customers.data.map((c) => (
                  <button type="button" key={c.id} onClick={() => { set('customer_id', c.id); setCustomerSearch(`${c.name} (${c.mobile})`); }}
                    className="block w-full px-3 py-1.5 text-left text-sm hover:bg-surface-alt">{c.name} — {c.mobile}</button>
                ))}
              </div>
            )}
          </div>
          <div>
            <label className="text-sm font-medium">Metal Type</label>
            <select required value={form.metal_type_id} onChange={(e) => set('metal_type_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Select</option>
              {metalTypes?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-sm font-medium">Gross Weight (g)</label>
              <input required type="number" step="0.001" value={form.gross_weight} onChange={(e) => set('gross_weight', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
            <div><label className="text-sm font-medium">Stone Weight (g)</label>
              <input type="number" step="0.001" value={form.stone_weight} onChange={(e) => set('stone_weight', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
            <div><label className="text-sm font-medium">Touch / Purity %</label>
              <input required type="number" step="0.01" placeholder="e.g. 91.6" value={form.touch_percent} onChange={(e) => set('touch_percent', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
            <div><label className="text-sm font-medium">Melting Deduction %</label>
              <input type="number" step="0.01" placeholder="shop default" value={form.melting_deduction_percent} onChange={(e) => set('melting_deduction_percent', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          </div>
          <p className="text-xs text-ink-soft">
            Valuation = net weight × touch% × (1 − melting deduction%), priced at the pure (24K/999) rate — purity is applied exactly once, never against a karat-specific rate.
          </p>
          <Button type="submit" loading={saving} disabled={!form.customer_id}>Create Exchange</Button>
        </form>
      </Card>

      <Card title="Exchange History">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">No.</th><th className="pb-2 text-right">Fine Wt (g)</th><th className="pb-2 text-right">Valuation</th><th className="pb-2">Status</th></tr></thead>
          <tbody>
            {exchanges?.map((e) => (
              <tr key={e.id} className="border-t border-border">
                <td className="py-2">{e.exchange_no}</td>
                <td className="py-2 text-right">{Number(e.fine_weight).toFixed(3)}</td>
                <td className="py-2 text-right">{inr(e.valuation_amount)}</td>
                <td className="py-2"><Badge variant={e.status === 'pending' ? 'warning' : 'success'}>{e.status}</Badge></td>
              </tr>
            ))}
            {!exchanges?.length && <tr><td colSpan={4} className="py-6 text-center text-ink-soft">No exchanges yet</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
