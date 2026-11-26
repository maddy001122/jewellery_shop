import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { manufacturingApi, goldsmithsApi, itemsApi, puritiesApi, metalTypesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { useToast } from '../components/Toast.jsx';

function IssueForm({ goldsmiths, items, purities, metalTypes, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ goldsmith_id: '', item_id: '', metal_type_id: '', purity_id: '', weight_issued: '', expected_completion_date: '' });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await manufacturingApi.issue(form);
      toast('Raw gold issued to goldsmith');
      onSaved();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to issue', 'error');
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-xl bg-surface p-5 shadow-xl">
        <h3 className="mb-4 font-semibold">Issue Raw Gold to Goldsmith</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><label className="text-sm font-medium">Goldsmith</label>
            <select required value={form.goldsmith_id} onChange={(e) => set('goldsmith_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Select</option>{goldsmiths?.map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
            </select></div>
          <div className="col-span-2"><label className="text-sm font-medium">Target Item / Style (optional)</label>
            <select value={form.item_id} onChange={(e) => set('item_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Bespoke / none</option>{items?.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select></div>
          <div><label className="text-sm font-medium">Metal</label>
            <select required value={form.metal_type_id} onChange={(e) => set('metal_type_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Select</option>{metalTypes?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select></div>
          <div><label className="text-sm font-medium">Purity</label>
            <select required value={form.purity_id} onChange={(e) => set('purity_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Select</option>{purities?.filter((p) => String(p.metal_type_id) === String(form.metal_type_id)).map((p) => <option key={p.id} value={p.id}>{p.karat_label}</option>)}
            </select></div>
          <div className="col-span-2"><label className="text-sm font-medium">Weight Issued (g)</label>
            <input required type="number" step="0.001" value={form.weight_issued} onChange={(e) => set('weight_issued', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Issue</Button>
        </div>
      </form>
    </div>
  );
}

function ReceiveForm({ order, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ weight_received: '', stone_weight_added: 0, labour_charges: 0, other_charges: 0, pieces_count: 1 });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await manufacturingApi.receive(order.id, form);
      toast(`Received — wastage: ${res.wastage_weight}g`);
      onSaved();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to receive', 'error');
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-xl bg-surface p-5 shadow-xl">
        <h3 className="mb-1 font-semibold">Receive Finished Pieces</h3>
        <p className="mb-4 text-xs text-ink-soft">Order {order.order_no} — issued {Number(order.weight_issued).toFixed(3)}g</p>
        <div className="grid grid-cols-2 gap-3">
          <div><label className="text-sm font-medium">Weight Received (g)</label>
            <input required type="number" step="0.001" value={form.weight_received} onChange={(e) => set('weight_received', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Stone Weight Added (g)</label>
            <input type="number" step="0.001" value={form.stone_weight_added} onChange={(e) => set('stone_weight_added', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Labour Charges ₹</label>
            <input type="number" step="0.01" value={form.labour_charges} onChange={(e) => set('labour_charges', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Pieces Created</label>
            <input type="number" min="1" value={form.pieces_count} onChange={(e) => set('pieces_count', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
        </div>
        <p className="mt-3 text-xs text-ink-soft">Wastage = weight issued − weight received − stone added (real physical loss, separate from any billing wastage charge).</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Receive</Button>
        </div>
      </form>
    </div>
  );
}

export default function Manufacturing() {
  const [showIssue, setShowIssue] = useState(false);
  const [receiveOrder, setReceiveOrder] = useState(null);
  const qc = useQueryClient();
  const { data: orders } = useQuery({ queryKey: ['manufacturing-orders'], queryFn: () => manufacturingApi.list({}) });
  const { data: goldsmiths } = useQuery({ queryKey: ['goldsmiths'], queryFn: () => goldsmithsApi.list({ limit: 100 }) });
  const { data: items } = useQuery({ queryKey: ['items-all'], queryFn: () => itemsApi.list({ limit: 200 }) });
  const { data: purities } = useQuery({ queryKey: ['purities'], queryFn: () => puritiesApi.list({ limit: 100 }) });
  const { data: metalTypes } = useQuery({ queryKey: ['metal-types'], queryFn: () => metalTypesApi.list() });

  const refresh = () => { qc.invalidateQueries({ queryKey: ['manufacturing-orders'] }); qc.invalidateQueries({ queryKey: ['pieces'] }); };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end"><Button icon={<Plus size={16} />} onClick={() => setShowIssue(true)}>Issue Raw Gold</Button></div>
      <Card title="Manufacturing Orders">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">Order #</th><th className="pb-2">Goldsmith</th><th className="pb-2 text-right">Issued (g)</th><th className="pb-2">Status</th><th className="pb-2 text-right">Actions</th></tr></thead>
          <tbody>
            {orders?.map((o) => (
              <tr key={o.id} className="border-t border-border">
                <td className="py-2">{o.order_no}</td><td className="py-2">{o.goldsmith_name}</td>
                <td className="py-2 text-right">{Number(o.weight_issued).toFixed(3)}</td>
                <td className="py-2"><Badge variant={o.status === 'completed' ? 'success' : 'warning'}>{o.status}</Badge></td>
                <td className="py-2 text-right">
                  {o.status !== 'completed' && <Button size="sm" variant="secondary" onClick={() => setReceiveOrder(o)}>Receive</Button>}
                </td>
              </tr>
            ))}
            {!orders?.length && <tr><td colSpan={5} className="py-6 text-center text-ink-soft">No manufacturing orders yet</td></tr>}
          </tbody>
        </table>
      </Card>
      {showIssue && (
        <IssueForm goldsmiths={goldsmiths?.data} items={items?.data} purities={purities?.data} metalTypes={metalTypes}
          onClose={() => setShowIssue(false)} onSaved={() => { setShowIssue(false); refresh(); }} />
      )}
      {receiveOrder && <ReceiveForm order={receiveOrder} onClose={() => setReceiveOrder(null)} onSaved={() => { setReceiveOrder(null); refresh(); }} />}
    </div>
  );
}
