import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { piecesApi, itemsApi, puritiesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { useToast } from '../components/Toast.jsx';

const STATUS_VARIANT = { in_stock: 'success', sold: 'neutral', reserved: 'warning', in_repair: 'info', scrapped: 'danger' };

function PieceForm({ items, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({ item_id: '', purity_id: '', gross_weight: '', stone_weight: 0, other_weight: 0, stone_charges: 0, purchase_cost: 0, huid: '' });
  const [saving, setSaving] = useState(false);
  const { data: purities } = useQuery({ queryKey: ['purities'], queryFn: () => puritiesApi.list({ limit: 100 }) });
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await piecesApi.create({ ...form, source_type: 'purchased' });
      toast('Piece added to stock');
      onSaved();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to save', 'error');
    } finally { setSaving(false); }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <form onSubmit={submit} className="w-full max-w-md rounded-xl bg-surface p-5 shadow-xl">
        <h3 className="mb-4 font-semibold">Add Physical Piece</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2"><label className="text-sm font-medium">Item / Style</label>
            <select required value={form.item_id} onChange={(e) => set('item_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Select</option>
              {items?.map((i) => <option key={i.id} value={i.id}>{i.name} ({i.item_code})</option>)}
            </select>
          </div>
          <div><label className="text-sm font-medium">Purity</label>
            <select required value={form.purity_id} onChange={(e) => set('purity_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Select</option>
              {purities?.data?.map((p) => <option key={p.id} value={p.id}>{p.karat_label}</option>)}
            </select>
          </div>
          <div><label className="text-sm font-medium">HUID</label>
            <input value={form.huid} onChange={(e) => set('huid', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Gross Weight (g)</label>
            <input required type="number" step="0.001" value={form.gross_weight} onChange={(e) => set('gross_weight', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Stone Weight (g)</label>
            <input type="number" step="0.001" value={form.stone_weight} onChange={(e) => set('stone_weight', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Stone Charges ₹</label>
            <input type="number" step="0.01" value={form.stone_charges} onChange={(e) => set('stone_charges', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          <div><label className="text-sm font-medium">Purchase Cost ₹</label>
            <input type="number" step="0.01" value={form.purchase_cost} onChange={(e) => set('purchase_cost', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Save</Button>
        </div>
      </form>
    </div>
  );
}

export default function Inventory() {
  const [page, setPage] = useState(1);
  const [status, setStatus] = useState('in_stock');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const qc = useQueryClient();
  const toast = useToast();

  const { data } = useQuery({ queryKey: ['pieces', page, status, search], queryFn: () => piecesApi.list({ page, status, search }) });
  const { data: itemsList } = useQuery({ queryKey: ['items-all'], queryFn: () => itemsApi.list({ limit: 200 }) });

  const markDamaged = async (pieceId) => {
    try {
      await piecesApi.transition(pieceId, { to_status: 'scrapped', to_bucket: 'damaged', movement_type: 'damaged_out', remarks: 'Marked damaged from Inventory screen' });
      toast('Piece marked damaged');
      qc.invalidateQueries({ queryKey: ['pieces'] });
    } catch (e) {
      toast(e.response?.data?.error || 'Failed', 'error');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="rounded-lg border border-border px-3 py-2 text-sm">
            <option value="in_stock">In Stock</option>
            <option value="sold">Sold</option>
            <option value="reserved">Reserved (held bills)</option>
            <option value="in_repair">In Repair</option>
            <option value="scrapped">Scrapped / Damaged</option>
          </select>
          <input placeholder="Search barcode / HUID…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="w-56 rounded-lg border border-border px-3 py-2 text-sm" />
        </div>
        <Button icon={<Plus size={16} />} onClick={() => setShowForm(true)}>Add Piece</Button>
      </div>

      <Card>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-ink-soft">
              <th className="pb-2">Barcode</th><th className="pb-2">Item</th><th className="pb-2">Purity</th>
              <th className="pb-2 text-right">Net Wt (g)</th><th className="pb-2">Status</th><th className="pb-2 text-right">Actions</th>
            </tr>
          </thead>
          <tbody>
            {data?.data?.map((p) => (
              <tr key={p.id} className="border-t border-border">
                <td className="py-2 font-mono text-xs">{p.barcode}</td>
                <td className="py-2">{p.item_name}</td>
                <td className="py-2">{p.karat_label}</td>
                <td className="py-2 text-right">{Number(p.net_weight).toFixed(3)}</td>
                <td className="py-2"><Badge variant={STATUS_VARIANT[p.status] || 'neutral'}>{p.status}</Badge></td>
                <td className="py-2 text-right">
                  {p.status === 'in_stock' && <Button size="sm" variant="danger" onClick={() => markDamaged(p.id)}>Mark Damaged</Button>}
                </td>
              </tr>
            ))}
            {!data?.data?.length && <tr><td colSpan={6} className="py-6 text-center text-ink-soft">No pieces found</td></tr>}
          </tbody>
        </table>
        <div className="mt-3 flex justify-end"><Pagination page={page} totalPages={data?.total_pages || 1} onPageChange={setPage} /></div>
      </Card>

      {showForm && (
        <PieceForm items={itemsList?.data} onClose={() => setShowForm(false)} onSaved={() => { setShowForm(false); qc.invalidateQueries({ queryKey: ['pieces'] }); }} />
      )}
    </div>
  );
}
