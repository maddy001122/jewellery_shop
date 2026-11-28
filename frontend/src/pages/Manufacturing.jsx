import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Hammer, Search } from 'lucide-react';
import { manufacturingApi, goldsmithsApi, itemsApi, puritiesApi, metalTypesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Modal } from '../components/Modal.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { cleanPayload, getErrorMessage, toArray } from '../utils/format.js';

function IssueForm({ goldsmiths, items, purities, metalTypes, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({
    goldsmith_id: '',
    item_id: '',
    metal_type_id: '',
    purity_id: '',
    weight_issued: '',
    expected_completion_date: '',
  });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await manufacturingApi.issue(cleanPayload(form));
      toast('Raw gold issued to goldsmith');
      onSaved();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to issue raw metal'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Issue Raw Metal to Goldsmith" onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={submit} className="grid grid-cols-2 gap-3.5">
        <div className="col-span-2">
          <label className="form-label">Goldsmith / Karigar *</label>
          <select required value={form.goldsmith_id} onChange={(e) => set('goldsmith_id', e.target.value)} className="form-input">
            <option value="">Select goldsmith</option>
            {toArray(goldsmiths).map((g) => <option key={g.id} value={g.id}>{g.name}</option>)}
          </select>
        </div>
        <div className="col-span-2">
          <label className="form-label">Target Item / Style</label>
          <select value={form.item_id} onChange={(e) => set('item_id', e.target.value)} className="form-input">
            <option value="">Bespoke / link at receipt</option>
            {toArray(items).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
          </select>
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
            {toArray(metalTypes).map((m) => <option key={m.id} value={m.id}>{m.name}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label">Purity *</label>
          <select required value={form.purity_id} onChange={(e) => set('purity_id', e.target.value)} className="form-input">
            <option value="">Select</option>
            {toArray(purities)
              .filter((p) => String(p.metal_type_id) === String(form.metal_type_id))
              .map((p) => <option key={p.id} value={p.id}>{p.karat_label}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label">Weight Issued (g) *</label>
          <input required type="number" step="0.001" min="0.001" value={form.weight_issued} onChange={(e) => set('weight_issued', e.target.value)} className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">Expected Date</label>
          <input type="date" value={form.expected_completion_date} onChange={(e) => set('expected_completion_date', e.target.value)} className="form-input" />
        </div>
        <div className="col-span-2 flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Issue Metal</Button>
        </div>
      </form>
    </Modal>
  );
}

function ReceiveForm({ order, items, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({
    item_id: order.item_id || '',
    weight_received: '',
    stone_weight_added: 0,
    labour_charges: 0,
    other_charges: 0,
    pieces_count: 1,
  });
  const [saving, setSaving] = useState(false);
  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const wastagePreview = Math.max(
    0,
    Number(order.weight_issued || 0) - (Number(form.weight_received) || 0) - (Number(form.stone_weight_added) || 0)
  );

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await manufacturingApi.receive(order.id, cleanPayload(form));
      toast(`Received — real wastage: ${res.wastage_weight}g`);
      onSaved();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to receive finished pieces'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Receive Finished Pieces" subtitle={`Order ${order.order_no} — issued ${Number(order.weight_issued).toFixed(3)}g`} onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={submit} className="grid grid-cols-2 gap-3.5">
        {!order.item_id && (
          <div className="col-span-2">
            <label className="form-label">Target Catalog Item (optional for pieces)</label>
            <select value={form.item_id} onChange={(e) => set('item_id', e.target.value)} className="form-input">
              <option value="">None (ledger only)</option>
              {toArray(items).map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="form-label">Weight Received (g) *</label>
          <input required type="number" step="0.001" min="0.001" value={form.weight_received} onChange={(e) => set('weight_received', e.target.value)} className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">Stone Weight Added (g)</label>
          <input type="number" step="0.001" min="0" value={form.stone_weight_added} onChange={(e) => set('stone_weight_added', e.target.value)} className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">Labour Charges ₹</label>
          <input type="number" step="0.01" min="0" value={form.labour_charges} onChange={(e) => set('labour_charges', e.target.value)} className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">Pieces Created</label>
          <input type="number" min="1" value={form.pieces_count} onChange={(e) => set('pieces_count', e.target.value)} className="form-input font-mono" />
        </div>
        <div className="col-span-2 rounded-xl bg-surface-alt px-3 py-2 text-xs text-ink-soft">
          Calculated Real Wastage: <strong className="font-mono text-ink">{wastagePreview.toFixed(3)} g</strong>
        </div>
        <div className="col-span-2 flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Receive Stock</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Manufacturing() {
  const [showIssue, setShowIssue] = useState(false);
  const [receiveOrder, setReceiveOrder] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const qc = useQueryClient();
  const ordersQ = useQuery({
    queryKey: ['manufacturing-orders', page, search, statusFilter],
    queryFn: () =>
      manufacturingApi.list({
        page,
        limit: 10,
        search: search || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
      }),
  });
  const goldsmithsQ = useQuery({ queryKey: ['goldsmiths'], queryFn: () => goldsmithsApi.list({ limit: 100 }) });
  const itemsQ = useQuery({ queryKey: ['items-all'], queryFn: () => itemsApi.list({ limit: 200 }) });
  const puritiesQ = useQuery({ queryKey: ['purities'], queryFn: () => puritiesApi.list({ limit: 100 }) });
  const metalTypesQ = useQuery({ queryKey: ['metal-types'], queryFn: () => metalTypesApi.list() });

  const orders = toArray(ordersQ.data);
  const refresh = () => {
    qc.invalidateQueries({ queryKey: ['manufacturing-orders'] });
    qc.invalidateQueries({ queryKey: ['pieces'] });
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={Hammer}
        title="Manufacturing & Goldsmith Orders"
        subtitle="Issue raw bullion to karigars & receive finished barcoded pieces with real wastage accounting"
        actions={<Button icon={<Plus size={16} />} onClick={() => setShowIssue(true)}>Issue Raw Gold</Button>}
      />

      {ordersQ.isError && <ErrorBanner error={ordersQ.error} onRetry={ordersQ.refetch} />}

      <Card title="Manufacturing Orders">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { value: 'all', label: 'All' },
              { value: 'issued', label: 'Issued' },
              { value: 'partial', label: 'Partial' },
              { value: 'completed', label: 'Completed' },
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
              placeholder="Search order # or goldsmith…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="form-input pl-9"
            />
          </div>
        </div>
        {ordersQ.isLoading ? (
          <LoadingBlock label="Loading manufacturing orders…" />
        ) : orders.length === 0 ? (
          <EmptyState icon={Hammer} title="No manufacturing orders yet" description="Issue raw metal to a goldsmith to start production tracking." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Order #</th>
                  <th>Goldsmith</th>
                  <th>Issue Date</th>
                  <th className="text-right">Issued (g)</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="font-mono text-xs font-semibold text-ink">{o.order_no}</td>
                    <td className="font-medium">{o.goldsmith_name}</td>
                    <td className="text-xs text-ink-soft">{o.issue_date || '—'}</td>
                    <td className="text-right font-mono font-semibold">{Number(o.weight_issued).toFixed(3)}</td>
                    <td>
                      <Badge variant={o.status === 'completed' ? 'success' : 'warning'}>
                        {String(o.status || '').replace('_', ' ')}
                      </Badge>
                    </td>
                    <td className="text-right">
                      {o.status !== 'completed' && (
                        <Button size="xs" variant="secondary" onClick={() => setReceiveOrder(o)}>Receive</Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4">
          <Pagination page={page} totalPages={ordersQ.data?.total_pages || 1} total={ordersQ.data?.total} limit={10} onPageChange={setPage} />
        </div>
      </Card>

      {showIssue && (
        <IssueForm
          goldsmiths={toArray(goldsmithsQ.data)}
          items={toArray(itemsQ.data)}
          purities={toArray(puritiesQ.data)}
          metalTypes={toArray(metalTypesQ.data)}
          onClose={() => setShowIssue(false)}
          onSaved={() => { setShowIssue(false); refresh(); }}
        />
      )}
      {receiveOrder && (
        <ReceiveForm
          order={receiveOrder}
          items={toArray(itemsQ.data)}
          onClose={() => setReceiveOrder(null)}
          onSaved={() => { setReceiveOrder(null); refresh(); }}
        />
      )}
    </div>
  );
}
