import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { itemsApi, categoriesApi, metalTypesApi, puritiesApi, taxCodesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const MAKING_METHODS = [
  { value: 'per_gram', label: 'Per gram' },
  { value: 'percent_of_value', label: '% of metal value' },
  { value: 'fixed_per_item', label: 'Fixed per item' },
];

function ItemForm({ onClose, onSaved, categories, metalTypes, purities, taxCodes }) {
  const toast = useToast();
  const [form, setForm] = useState({
    name: '', category_id: '', metal_type_id: '', default_purity_id: '',
    making_charge_method: 'per_gram', making_charge_value: 0, wastage_percent: 0, tax_code_id: '', is_active: 1,
  });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const purityOptions = purities?.filter((p) => String(p.metal_type_id) === String(form.metal_type_id)) || [];

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await itemsApi.create(form);
      toast('Item created');
      onSaved();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to save item', 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <form onSubmit={submit} className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-surface p-5 shadow-xl">
        <h3 className="mb-4 font-semibold text-ink">Add Item</h3>
        <div className="grid grid-cols-2 gap-3">
          <div className="col-span-2">
            <label className="text-sm font-medium text-ink">Name</label>
            <input required value={form.name} onChange={(e) => set('name', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium text-ink">Category</label>
            <select required value={form.category_id} onChange={(e) => set('category_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Select</option>
              {categories?.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-sm font-medium text-ink">Metal Type</label>
            <select required value={form.metal_type_id} onChange={(e) => set('metal_type_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Select</option>
              {metalTypes?.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-sm font-medium text-ink">Default Purity</label>
            <select value={form.default_purity_id} onChange={(e) => set('default_purity_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Select</option>
              {purityOptions.map((p) => <option key={p.id} value={p.id}>{p.karat_label}</option>)}
            </select>
          </div>
          <div>
            <label className="text-sm font-medium text-ink">Tax Code</label>
            <select value={form.tax_code_id} onChange={(e) => set('tax_code_id', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              <option value="">Default</option>
              {taxCodes?.map((tc) => <option key={tc.id} value={tc.id}>{tc.name}</option>)}
            </select>
          </div>
          <div>
            <label className="text-sm font-medium text-ink">Making Charge Method</label>
            <select value={form.making_charge_method} onChange={(e) => set('making_charge_method', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm">
              {MAKING_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div>
            <label className="text-sm font-medium text-ink">Making Charge Value</label>
            <input type="number" step="0.01" value={form.making_charge_value} onChange={(e) => set('making_charge_value', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" />
          </div>
          <div>
            <label className="text-sm font-medium text-ink">Wastage %</label>
            <input type="number" step="0.001" value={form.wastage_percent} onChange={(e) => set('wastage_percent', e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" />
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

export default function Items() {
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const qc = useQueryClient();

  const { data } = useQuery({ queryKey: ['items', page, search], queryFn: () => itemsApi.list({ page, search }) });
  const { data: categories } = useQuery({ queryKey: ['categories'], queryFn: () => categoriesApi.list({ limit: 100 }) });
  const { data: metalTypes } = useQuery({ queryKey: ['metal-types'], queryFn: () => metalTypesApi.list() });
  const { data: purities } = useQuery({ queryKey: ['purities'], queryFn: () => puritiesApi.list({ limit: 100 }) });
  const { data: taxCodes } = useQuery({ queryKey: ['tax-codes'], queryFn: () => taxCodesApi.list() });

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between">
        <input
          placeholder="Search items…"
          value={search}
          onChange={(e) => { setSearch(e.target.value); setPage(1); }}
          className="w-64 rounded-lg border border-border px-3 py-2 text-sm"
        />
        {can('catalog.manage_items') && (
          <Button icon={<Plus size={16} />} onClick={() => setShowForm(true)}>Add Item</Button>
        )}
      </div>

      <Card>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-ink-soft">
              <th className="pb-2">Code</th>
              <th className="pb-2">Name</th>
              <th className="pb-2">Category</th>
              <th className="pb-2">Metal</th>
              <th className="pb-2 text-right">Pieces in stock</th>
              <th className="pb-2 text-right">Net weight (g)</th>
            </tr>
          </thead>
          <tbody>
            {data?.data?.map((item) => (
              <tr key={item.id} className="border-t border-border">
                <td className="py-2">{item.item_code}</td>
                <td className="py-2">{item.name}</td>
                <td className="py-2">{item.category_name}</td>
                <td className="py-2"><Badge variant="gold">{item.metal_type_name}</Badge></td>
                <td className="py-2 text-right">{item.pieces_in_stock}</td>
                <td className="py-2 text-right">{Number(item.net_weight_in_stock).toFixed(3)}</td>
              </tr>
            ))}
            {!data?.data?.length && <tr><td colSpan={6} className="py-6 text-center text-ink-soft">No items yet</td></tr>}
          </tbody>
        </table>
        <div className="mt-3 flex justify-end">
          <Pagination page={page} totalPages={data?.total_pages || 1} onPageChange={setPage} />
        </div>
      </Card>

      {showForm && (
        <ItemForm
          categories={categories?.data}
          metalTypes={metalTypes}
          purities={purities?.data}
          taxCodes={taxCodes}
          onClose={() => setShowForm(false)}
          onSaved={() => { setShowForm(false); qc.invalidateQueries({ queryKey: ['items'] }); }}
        />
      )}
    </div>
  );
}
