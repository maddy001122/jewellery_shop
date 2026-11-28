import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Tags, Search, Edit2, PackagePlus, FolderPlus, Trash2, X } from 'lucide-react';
import { itemsApi, categoriesApi, metalTypesApi, puritiesApi, taxCodesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { Modal } from '../components/Modal.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { QuickAddStockModal } from '../components/QuickAddStockModal.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { cleanPayload, getErrorMessage, toArray } from '../utils/format.js';

const MAKING_METHODS = [
  { value: 'per_gram', label: 'Per gram' },
  { value: 'percent_of_value', label: '% of metal value' },
  { value: 'fixed_per_item', label: 'Fixed per item' },
];

function CategoryManagerModal({ categories, metalTypes, onClose, onChanged }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [metalTypeId, setMetalTypeId] = useState(metalTypes[0]?.id ? String(metalTypes[0].id) : '');
  const [editing, setEditing] = useState(null);
  const [saving, setSaving] = useState(false);

  const saveCategory = async (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      const payload = { name: name.trim(), metal_type_id: metalTypeId || metalTypes[0]?.id || 1, is_active: 1 };
      if (editing) {
        await categoriesApi.update(editing.id, payload);
        toast('Category updated');
      } else {
        await categoriesApi.create(payload);
        toast('Category created');
      }
      setName('');
      setEditing(null);
      onChanged();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to save category'), 'error');
    } finally {
      setSaving(false);
    }
  };

  const removeCategory = async (cat) => {
    try {
      await categoriesApi.remove(cat.id);
      toast(`Category "${cat.name}" deleted`);
      onChanged();
    } catch (err) {
      toast(getErrorMessage(err, 'Cannot delete category linked to items'), 'error');
    }
  };

  return (
    <Modal
      title="Jewellery Categories"
      subtitle="Add, edit, or delete product categories right from Catalog"
      onClose={onClose}
      maxWidth="max-w-lg"
    >
      <div className="space-y-4">
        <form onSubmit={saveCategory} className="grid grid-cols-1 gap-2.5 sm:grid-cols-12">
          <input
            required
            placeholder="Category name (e.g. Haram, Ring)..."
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="form-input sm:col-span-6"
          />
          <select
            value={metalTypeId}
            onChange={(e) => setMetalTypeId(e.target.value)}
            className="form-input sm:col-span-3"
          >
            {metalTypes.map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
          <div className="flex gap-1.5 sm:col-span-3">
            <Button type="submit" size="sm" className="w-full" loading={saving}>
              {editing ? 'Update' : 'Add'}
            </Button>
            {editing && (
              <Button type="button" size="sm" variant="secondary" onClick={() => { setEditing(null); setName(''); }}>
                <X size={14} />
              </Button>
            )}
          </div>
        </form>

        <div className="max-h-72 overflow-y-auto rounded-xl border border-border">
          <table className="data-table">
            <thead className="sticky top-0 bg-surface-alt">
              <tr>
                <th>Category</th>
                <th>Metal</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {categories.map((c) => {
                const mt = metalTypes.find((m) => Number(m.id) === Number(c.metal_type_id));
                return (
                  <tr key={c.id}>
                    <td className="font-medium text-ink">{c.name}</td>
                    <td className="text-xs text-ink-soft">{mt?.name || '—'}</td>
                    <td className="text-right">
                      <div className="inline-flex gap-1">
                        <Button
                          size="xs"
                          variant="ghost"
                          icon={<Edit2 size={12} />}
                          onClick={() => {
                            setEditing(c);
                            setName(c.name);
                            setMetalTypeId(String(c.metal_type_id || ''));
                          }}
                        />
                        <Button
                          size="xs"
                          variant="ghost"
                          className="text-danger hover:bg-danger/10"
                          icon={<Trash2 size={12} />}
                          onClick={() => removeCategory(c)}
                        />
                      </div>
                    </td>
                  </tr>
                );
              })}
              {categories.length === 0 && (
                <tr><td colSpan={3} className="py-6 text-center text-xs text-ink-soft">No categories yet</td></tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex justify-end">
          <Button size="sm" variant="secondary" onClick={onClose}>Done</Button>
        </div>
      </div>
    </Modal>
  );
}

function ItemForm({ initial, onClose, onSaved, onOpenCategories, categories, metalTypes, purities, taxCodes }) {
  const toast = useToast();
  const isEdit = !!initial?.id;
  const [form, setForm] = useState({
    name: initial?.name || '',
    category_id: initial?.category_id || '',
    metal_type_id: initial?.metal_type_id || '',
    default_purity_id: initial?.default_purity_id || '',
    making_charge_method: initial?.making_charge_method || 'per_gram',
    making_charge_value: initial?.making_charge_value ?? 0,
    wastage_percent: initial?.wastage_percent ?? 0,
    tax_code_id: initial?.tax_code_id || '',
    is_active: initial?.is_active ?? 1,
  });

  const [addOpening, setAddOpening] = useState(!isEdit);
  const [opening, setOpening] = useState({
    opening_qty: 1,
    opening_purity_id: '',
    opening_barcode: '',
    opening_huid: '',
    opening_gross_weight: '',
    opening_stone_weight: 0,
    opening_purchase_rate: '',
    opening_purchase_cost: '',
    opening_selling_rate: '',
    opening_selling_price: '',
    opening_stone_charges: 0,
  });

  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));
  const setOp = (k, v) => setOpening((o) => ({ ...o, [k]: v }));

  const purityOptions = toArray(purities).filter((p) => String(p.metal_type_id) === String(form.metal_type_id));
  const netOpeningWt = Math.max(0, (Number(opening.opening_gross_weight) || 0) - (Number(opening.opening_stone_weight) || 0));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = cleanPayload(form);
      if (!isEdit && addOpening && Number(opening.opening_qty) > 0 && Number(opening.opening_gross_weight) > 0) {
        Object.assign(payload, cleanPayload({
          ...opening,
          opening_purity_id: opening.opening_purity_id || form.default_purity_id || '',
        }));
      }
      if (isEdit) {
        await itemsApi.update(initial.id, payload);
        toast('Item updated');
      } else {
        const res = await itemsApi.create(payload);
        toast(res.pieces_created > 0 ? `Item created with ${res.pieces_created} opening stock piece(s)` : 'Item created');
      }
      onSaved();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to save item'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      title={isEdit ? `Edit ${initial.name}` : 'Add Catalog Item'}
      subtitle="Define style metadata, billing charges & optional opening stock"
      onClose={onClose}
      maxWidth="max-w-2xl"
    >
      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
          <div className="sm:col-span-2">
            <label className="form-label">Item / Style Name *</label>
            <input required value={form.name} onChange={(e) => set('name', e.target.value)} className="form-input" placeholder="e.g. Temple Lakshmi Necklace" />
          </div>
          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="form-label mb-0">Category *</label>
              {onOpenCategories && (
                <button
                  type="button"
                  onClick={onOpenCategories}
                  className="text-[11px] font-semibold text-gold-dark hover:underline"
                >
                  + Manage Categories
                </button>
              )}
            </div>
            <select required value={form.category_id} onChange={(e) => set('category_id', e.target.value)} className="form-input">
              <option value="">Select category</option>
              {toArray(categories).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label">Metal Type *</label>
            <select
              required
              value={form.metal_type_id}
              onChange={(e) => {
                set('metal_type_id', e.target.value);
                set('default_purity_id', '');
                setOp('opening_purity_id', '');
              }}
              className="form-input"
            >
              <option value="">Select metal</option>
              {toArray(metalTypes).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label">Default Purity</label>
            <select value={form.default_purity_id} onChange={(e) => set('default_purity_id', e.target.value)} className="form-input">
              <option value="">Select purity</option>
              {purityOptions.map((p) => <option key={p.id} value={p.id}>{p.karat_label}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label">Tax Code</label>
            <select value={form.tax_code_id} onChange={(e) => set('tax_code_id', e.target.value)} className="form-input">
              <option value="">Shop Default</option>
              {toArray(taxCodes).map((tc) => <option key={tc.id} value={tc.id}>{tc.name}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label">Making Charge Method</label>
            <select value={form.making_charge_method} onChange={(e) => set('making_charge_method', e.target.value)} className="form-input">
              {MAKING_METHODS.map((m) => <option key={m.value} value={m.value}>{m.label}</option>)}
            </select>
          </div>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="form-label">Making Value</label>
              <input type="number" step="0.01" value={form.making_charge_value} onChange={(e) => set('making_charge_value', e.target.value)} className="form-input font-mono" />
            </div>
            <div>
              <label className="form-label">Wastage %</label>
              <input type="number" step="0.001" value={form.wastage_percent} onChange={(e) => set('wastage_percent', e.target.value)} className="form-input font-mono" />
            </div>
          </div>
        </div>

        {!isEdit && (
          <div className="rounded-2xl border border-gold/30 bg-surface-alt/60 p-4">
            <label className="flex cursor-pointer items-center justify-between">
              <span className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-gold-dark">
                <PackagePlus size={15} /> Opening Stock (Optional)
              </span>
              <input type="checkbox" checked={addOpening} onChange={(e) => setAddOpening(e.target.checked)} />
            </label>

            {addOpening && (
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
                <div>
                  <label className="form-label">Quantity</label>
                  <input type="number" min="1" max="200" value={opening.opening_qty} onChange={(e) => setOp('opening_qty', e.target.value)} className="form-input font-mono" />
                </div>
                <div>
                  <label className="form-label">Purity</label>
                  <select value={opening.opening_purity_id || form.default_purity_id} onChange={(e) => setOp('opening_purity_id', e.target.value)} className="form-input">
                    <option value="">Default / First</option>
                    {purityOptions.map((p) => <option key={p.id} value={p.id}>{p.karat_label}</option>)}
                  </select>
                </div>
                <div>
                  <label className="form-label">Barcode / Prefix</label>
                  <input value={opening.opening_barcode} onChange={(e) => setOp('opening_barcode', e.target.value)} placeholder="Auto if blank" className="form-input font-mono" />
                </div>
                <div>
                  <label className="form-label">Gross Weight (g) *</label>
                  <input
                    required={addOpening && Number(opening.opening_qty) > 0}
                    type="number"
                    step="0.001"
                    min="0.001"
                    value={opening.opening_gross_weight}
                    onChange={(e) => setOp('opening_gross_weight', e.target.value)}
                    className="form-input font-mono"
                  />
                </div>
                <div>
                  <label className="form-label">Stone Weight (g)</label>
                  <input type="number" step="0.001" min="0" value={opening.opening_stone_weight} onChange={(e) => setOp('opening_stone_weight', e.target.value)} className="form-input font-mono" />
                </div>
                <div>
                  <label className="form-label">HUID</label>
                  <input value={opening.opening_huid} onChange={(e) => setOp('opening_huid', e.target.value)} placeholder="Single pc only" className="form-input font-mono" />
                </div>
                <div>
                  <label className="form-label">Purchase Rate (₹/g)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    value={opening.opening_purchase_rate}
                    onChange={(e) => {
                      const pr = e.target.value;
                      setOpening((o) => ({
                        ...o,
                        opening_purchase_rate: pr,
                        opening_purchase_cost: pr !== '' && netOpeningWt > 0 ? (netOpeningWt * Number(pr)).toFixed(2) : o.opening_purchase_cost,
                      }));
                    }}
                    className="form-input font-mono"
                  />
                </div>
                <div>
                  <label className="form-label">Purchase Cost (₹/pc)</label>
                  <input type="number" step="0.01" min="0" value={opening.opening_purchase_cost} onChange={(e) => setOp('opening_purchase_cost', e.target.value)} className="form-input font-mono" />
                </div>
                <div>
                  <label className="form-label">Selling Rate (₹/g)</label>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Live rate if blank"
                    value={opening.opening_selling_rate}
                    onChange={(e) => {
                      const sr = e.target.value;
                      setOpening((o) => ({
                        ...o,
                        opening_selling_rate: sr,
                        opening_selling_price: sr !== '' && netOpeningWt > 0 ? (netOpeningWt * Number(sr)).toFixed(2) : o.opening_selling_price,
                      }));
                    }}
                    className="form-input font-mono"
                  />
                </div>
                <div>
                  <label className="form-label">Selling Price (₹/pc)</label>
                  <input type="number" step="0.01" min="0" value={opening.opening_selling_price} onChange={(e) => setOp('opening_selling_price', e.target.value)} className="form-input font-mono" />
                </div>
                <div>
                  <label className="form-label">Stone Charges (₹)</label>
                  <input type="number" step="0.01" min="0" value={opening.opening_stone_charges} onChange={(e) => setOp('opening_stone_charges', e.target.value)} className="form-input font-mono" />
                </div>
                <div className="flex items-end pb-1 text-xs text-ink-soft">
                  Net Wt/pc: <strong className="ml-1 font-mono text-ink">{netOpeningWt.toFixed(3)} g</strong>
                </div>
              </div>
            )}
          </div>
        )}

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>{isEdit ? 'Update Item' : 'Create Item'}</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Items() {
  const { can } = useAuth();
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [modalItem, setModalItem] = useState(null);
  const [stockItem, setStockItem] = useState(null);
  const [showCategories, setShowCategories] = useState(false);
  const qc = useQueryClient();

  const itemsQ = useQuery({
    queryKey: ['items', page, search, categoryId],
    queryFn: () => itemsApi.list({ page, limit: 10, search: search || undefined, category_id: categoryId || undefined }),
  });
  const categoriesQ = useQuery({ queryKey: ['categories'], queryFn: () => categoriesApi.list({ limit: 100 }) });
  const metalTypesQ = useQuery({ queryKey: ['metal-types'], queryFn: () => metalTypesApi.list() });
  const puritiesQ = useQuery({ queryKey: ['purities'], queryFn: () => puritiesApi.list({ limit: 100 }) });
  const taxCodesQ = useQuery({ queryKey: ['tax-codes'], queryFn: () => taxCodesApi.list() });

  const items = toArray(itemsQ.data);
  const categories = toArray(categoriesQ.data);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={Tags}
        title="Item Catalog & Styles"
        subtitle="Manage jewellery designs, categories, opening stock pieces, wastage & making charges"
        actions={
          can('catalog.manage_items') && (
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" icon={<FolderPlus size={16} />} onClick={() => setShowCategories(true)}>
                Categories
              </Button>
              <Button icon={<Plus size={16} />} onClick={() => setModalItem({})}>Add Item</Button>
            </div>
          )
        }
      />

      {itemsQ.isError && <ErrorBanner error={itemsQ.error} onRetry={itemsQ.refetch} />}

      <Card>
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="relative min-w-[200px] flex-1 max-w-sm">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input
              placeholder="Search by item name, code or category…"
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
          <select
            value={categoryId}
            onChange={(e) => { setCategoryId(e.target.value); setPage(1); }}
            className="form-input w-52"
          >
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
        </div>

        {itemsQ.isLoading ? (
          <LoadingBlock label="Loading item catalog…" />
        ) : items.length === 0 ? (
          <EmptyState icon={Tags} title="No items found" description="Create your first jewellery item style with opening stock." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Code</th>
                  <th>Name</th>
                  <th>Category</th>
                  <th>Metal / Purity</th>
                  <th className="text-right">Making / Wastage</th>
                  <th className="text-right">In Stock</th>
                  <th className="text-right">Net Wt (g)</th>
                  {can('catalog.manage_items') && <th className="text-right">Actions</th>}
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={item.id}>
                    <td className="font-mono text-xs font-semibold">{item.item_code}</td>
                    <td className="font-medium text-ink">{item.name}</td>
                    <td className="text-xs text-ink-soft">{item.category_name}</td>
                    <td>
                      <Badge variant="gold">{item.metal_type_name}</Badge>
                      {item.default_purity_label && <Badge variant="neutral" className="ml-1">{item.default_purity_label}</Badge>}
                    </td>
                    <td className="text-right font-mono text-xs text-ink-soft">
                      {Number(item.making_charge_value)} ({item.making_charge_method}) · {Number(item.wastage_percent)}%
                    </td>
                    <td className="text-right font-mono font-semibold">{item.pieces_in_stock}</td>
                    <td className="text-right font-mono">{Number(item.net_weight_in_stock).toFixed(3)}</td>
                    {can('catalog.manage_items') && (
                      <td className="text-right space-x-1 whitespace-nowrap">
                        <Button size="xs" variant="secondary" icon={<PackagePlus size={13} />} onClick={() => setStockItem(item)}>
                          Add Stock
                        </Button>
                        <Button size="xs" variant="ghost" icon={<Edit2 size={13} />} onClick={() => setModalItem(item)}>
                          Edit
                        </Button>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4">
          <Pagination page={page} totalPages={itemsQ.data?.total_pages || 1} total={itemsQ.data?.total} limit={10} onPageChange={setPage} />
        </div>
      </Card>

      {modalItem && (
        <ItemForm
          initial={modalItem}
          categories={categories}
          metalTypes={toArray(metalTypesQ.data)}
          purities={toArray(puritiesQ.data)}
          taxCodes={toArray(taxCodesQ.data)}
          onOpenCategories={() => setShowCategories(true)}
          onClose={() => setModalItem(null)}
          onSaved={() => {
            setModalItem(null);
            qc.invalidateQueries({ queryKey: ['items'] });
            qc.invalidateQueries({ queryKey: ['items-all'] });
            qc.invalidateQueries({ queryKey: ['pieces'] });
            qc.invalidateQueries({ queryKey: ['pos-in-stock'] });
          }}
        />
      )}
      {showCategories && (
        <CategoryManagerModal
          categories={categories}
          metalTypes={toArray(metalTypesQ.data)}
          onClose={() => setShowCategories(false)}
          onChanged={() => {
            qc.invalidateQueries({ queryKey: ['categories'] });
            qc.invalidateQueries({ queryKey: ['items'] });
          }}
        />
      )}
      {stockItem && (
        <QuickAddStockModal
          item={stockItem}
          onClose={() => setStockItem(null)}
          onAdded={() => {
            setStockItem(null);
            qc.invalidateQueries({ queryKey: ['items'] });
            qc.invalidateQueries({ queryKey: ['pieces'] });
            qc.invalidateQueries({ queryKey: ['pos-in-stock'] });
          }}
        />
      )}
    </div>
  );
}
