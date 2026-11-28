import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, Boxes, Search, AlertTriangle, QrCode, Tags, PackagePlus } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';
import { piecesApi, itemsApi, puritiesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { Modal } from '../components/Modal.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ConfirmDialog } from '../components/ConfirmDialog.jsx';
import { QuickAddStockModal } from '../components/QuickAddStockModal.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { cleanPayload, getErrorMessage, inr, toArray } from '../utils/format.js';

const STATUS_VARIANT = { in_stock: 'success', sold: 'neutral', reserved: 'warning', in_repair: 'info', scrapped: 'danger' };

function PieceForm({ items, onClose, onSaved }) {
  const toast = useToast();
  const [form, setForm] = useState({
    item_id: '',
    purity_id: '',
    quantity: 1,
    barcode: '',
    huid: '',
    gross_weight: '',
    stone_weight: 0,
    other_weight: 0,
    purchase_rate: '',
    purchase_cost: '',
    selling_rate: '',
    selling_price: '',
    stone_charges: 0,
  });
  const [saving, setSaving] = useState(false);
  const { data: purities } = useQuery({ queryKey: ['purities'], queryFn: () => puritiesApi.list({ limit: 100 }) });

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const selectedItem = toArray(items).find((i) => String(i.id) === String(form.item_id));
  const filteredPurities = selectedItem
    ? toArray(purities).filter((p) => String(p.metal_type_id) === String(selectedItem.metal_type_id))
    : toArray(purities);

  const netPreview = Math.max(0, (Number(form.gross_weight) || 0) - (Number(form.stone_weight) || 0) - (Number(form.other_weight) || 0));

  const onItemChange = (itemId) => {
    const it = toArray(items).find((i) => String(i.id) === String(itemId));
    setForm((f) => ({
      ...f,
      item_id: itemId,
      purity_id: it?.default_purity_id ? String(it.default_purity_id) : '',
    }));
  };

  const onPurchaseRateChange = (val) => {
    setForm((f) => ({
      ...f,
      purchase_rate: val,
      purchase_cost: val !== '' && netPreview > 0 ? (netPreview * Number(val)).toFixed(2) : f.purchase_cost,
    }));
  };

  const onSellingRateChange = (val) => {
    setForm((f) => ({
      ...f,
      selling_rate: val,
      selling_price: val !== '' && netPreview > 0 ? (netPreview * Number(val)).toFixed(2) : f.selling_price,
    }));
  };

  const submit = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await piecesApi.create(cleanPayload({ ...form, source_type: 'purchased' }));
      toast(res.created_count > 1 ? `${res.created_count} pieces added to stock` : `Piece ${res.barcode} added to stock`);
      onSaved();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to save piece'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Add Physical Stock" subtitle="Add serialized barcoded pieces with purchase & selling rates" onClose={onClose} maxWidth="max-w-lg">
      <form onSubmit={submit} className="grid grid-cols-2 gap-3.5">
        <div className="col-span-2">
          <label className="form-label">Item / Style *</label>
          <select required value={form.item_id} onChange={(e) => onItemChange(e.target.value)} className="form-input">
            <option value="">Select item style</option>
            {toArray(items).map((i) => <option key={i.id} value={i.id}>{i.name} ({i.item_code})</option>)}
          </select>
        </div>
        <div>
          <label className="form-label">Purity *</label>
          <select required value={form.purity_id} onChange={(e) => set('purity_id', e.target.value)} className="form-input">
            <option value="">Select purity</option>
            {filteredPurities.map((p) => <option key={p.id} value={p.id}>{p.karat_label}</option>)}
          </select>
        </div>
        <div>
          <label className="form-label">Quantity *</label>
          <input required type="number" min="1" max="200" value={form.quantity} onChange={(e) => set('quantity', e.target.value)} className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">{Number(form.quantity) > 1 ? 'Barcode Prefix' : 'Barcode'}</label>
          <input value={form.barcode} onChange={(e) => set('barcode', e.target.value)} className="form-input font-mono" placeholder="Auto-generated if blank" />
        </div>
        <div>
          <label className="form-label">HUID</label>
          <input
            value={form.huid}
            onChange={(e) => set('huid', e.target.value)}
            disabled={Number(form.quantity) > 1}
            className="form-input font-mono"
            placeholder={Number(form.quantity) > 1 ? 'Single piece only' : 'Optional 6-char'}
          />
        </div>
        <div>
          <label className="form-label">Gross Weight (g) *</label>
          <input required type="number" step="0.001" min="0.001" value={form.gross_weight} onChange={(e) => set('gross_weight', e.target.value)} className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">Stone Weight (g)</label>
          <input type="number" step="0.001" min="0" value={form.stone_weight} onChange={(e) => set('stone_weight', e.target.value)} className="form-input font-mono" />
        </div>
        <div>
          <label className="form-label">Purchase Rate (₹/g)</label>
          <input type="number" step="0.01" min="0" value={form.purchase_rate} onChange={(e) => onPurchaseRateChange(e.target.value)} className="form-input font-mono" placeholder="0.00" />
        </div>
        <div>
          <label className="form-label">Purchase Cost (₹/pc)</label>
          <input type="number" step="0.01" min="0" value={form.purchase_cost} onChange={(e) => set('purchase_cost', e.target.value)} className="form-input font-mono" placeholder="Auto from rate" />
        </div>
        <div>
          <label className="form-label">Selling Rate (₹/g)</label>
          <input type="number" step="0.01" min="0" value={form.selling_rate} onChange={(e) => onSellingRateChange(e.target.value)} className="form-input font-mono" placeholder="Live rate if blank" />
        </div>
        <div>
          <label className="form-label">Selling Price (₹/pc)</label>
          <input type="number" step="0.01" min="0" value={form.selling_price} onChange={(e) => set('selling_price', e.target.value)} className="form-input font-mono" placeholder="Optional" />
        </div>
        <div>
          <label className="form-label">Stone Charges (₹)</label>
          <input type="number" step="0.01" min="0" value={form.stone_charges} onChange={(e) => set('stone_charges', e.target.value)} className="form-input font-mono" />
        </div>
        <div className="flex items-end pb-1.5 text-xs text-ink-soft">
          Net Wt/pc: <strong className="ml-1 font-mono text-ink">{netPreview.toFixed(3)} g</strong>
        </div>
        <div className="col-span-2 flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Add to Stock</Button>
        </div>
      </form>
    </Modal>
  );
}

export default function Inventory() {
  const [page, setPage] = useState(1);
  const [itemsPage, setItemsPage] = useState(1);
  const [status, setStatus] = useState('all');
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [quickStockItem, setQuickStockItem] = useState(null);
  const [tagPiece, setTagPiece] = useState(null);
  const [confirmPiece, setConfirmPiece] = useState(null);
  const [transitioning, setTransitioning] = useState(false);
  const qc = useQueryClient();
  const toast = useToast();

  // Paginated catalog items summary (10 per page from DB) + dropdown list for modal
  const itemsQ = useQuery({
    queryKey: ['inventory-items', itemsPage, search],
    queryFn: () => itemsApi.list({ page: itemsPage, limit: 10, search: search || undefined }),
  });

  const dropdownItemsQ = useQuery({
    queryKey: ['inventory-items-all'],
    queryFn: () => itemsApi.list({ limit: 200 }),
    enabled: showForm,
  });

  const piecesQ = useQuery({
    queryKey: ['pieces', page, status, search],
    queryFn: () => piecesApi.list({ page, limit: 10, status, search: search || undefined }),
  });

  const itemsList = toArray(itemsQ.data);
  const pieces = toArray(piecesQ.data);

  const markDamaged = async () => {
    if (!confirmPiece) return;
    setTransitioning(true);
    try {
      await piecesApi.transition(confirmPiece.id, {
        to_status: 'scrapped',
        to_bucket: 'damaged',
        movement_type: 'damaged_out',
        remarks: 'Marked damaged from Inventory screen',
      });
      toast('Piece marked damaged & moved out of sellable stock');
      setConfirmPiece(null);
      qc.invalidateQueries({ queryKey: ['pieces'] });
      qc.invalidateQueries({ queryKey: ['inventory-items'] });
      qc.invalidateQueries({ queryKey: ['pos-in-stock'] });
    } catch (e) {
      toast(getErrorMessage(e, 'Failed to update piece status'), 'error');
    } finally {
      setTransitioning(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        icon={Boxes}
        title="Inventory & Stock Management"
        subtitle="View all catalog items & serialized physical pieces across every status"
        actions={<Button icon={<Plus size={16} />} onClick={() => setShowForm(true)}>Add Stock</Button>}
      />

      {itemsQ.isError && <ErrorBanner error={itemsQ.error} onRetry={itemsQ.refetch} />}
      {piecesQ.isError && <ErrorBanner error={piecesQ.error} onRetry={piecesQ.refetch} />}

      {/* Search & Status Toolbar */}
      <Card>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {[
              { value: 'all', label: 'All Pieces' },
              { value: 'in_stock', label: 'In Stock' },
              { value: 'reserved', label: 'Reserved' },
              { value: 'sold', label: 'Sold' },
              { value: 'in_repair', label: 'In Repair' },
              { value: 'scrapped', label: 'Scrapped' },
            ].map((opt) => (
              <Button
                key={opt.value}
                size="sm"
                variant={status === opt.value ? 'primary' : 'secondary'}
                onClick={() => { setStatus(opt.value); setPage(1); }}
              >
                {opt.label}
              </Button>
            ))}
          </div>
          <div className="relative w-full sm:w-72">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input
              placeholder="Search item, barcode or HUID…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); setItemsPage(1); }}
              className="form-input pl-9"
            />
          </div>
        </div>
      </Card>

      {/* Catalog Items Overview (from GET /api/items) */}
      <Card
        title="All Items Stock Summary"
        subtitle={`${itemsQ.data?.total ?? itemsList.length} catalog item(s)`}
        icon={Tags}
      >
        {itemsQ.isLoading ? (
          <LoadingBlock label="Loading catalog items…" />
        ) : itemsList.length === 0 ? (
          <EmptyState icon={Tags} title="No catalog items found" description="Create items on the Items page first." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Item Code</th>
                  <th>Item Name</th>
                  <th>Category</th>
                  <th>Metal / Purity</th>
                  <th className="text-right">In Stock Qty</th>
                  <th className="text-right">Stock Net Wt (g)</th>
                  <th className="text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {itemsList.map((it) => (
                  <tr key={it.id}>
                    <td className="font-mono text-xs font-semibold text-ink">{it.item_code}</td>
                    <td className="font-medium text-ink">{it.name}</td>
                    <td className="text-xs text-ink-soft">{it.category_name}</td>
                    <td>
                      <Badge variant="gold">{it.metal_type_name}</Badge>
                      {it.default_purity_label && <Badge variant="neutral" className="ml-1">{it.default_purity_label}</Badge>}
                    </td>
                    <td className="text-right">
                      <Badge variant={Number(it.pieces_in_stock) > 0 ? 'success' : 'warning'}>
                        {it.pieces_in_stock}
                      </Badge>
                    </td>
                    <td className="text-right font-mono text-xs font-semibold">
                      {Number(it.net_weight_in_stock || 0).toFixed(3)}
                    </td>
                    <td className="text-right">
                      <Button size="xs" variant="secondary" icon={<PackagePlus size={13} />} onClick={() => setQuickStockItem(it)}>
                        Add Stock
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4">
          <Pagination page={itemsPage} totalPages={itemsQ.data?.total_pages || 1} total={itemsQ.data?.total} limit={10} onPageChange={setItemsPage} />
        </div>
      </Card>

      {/* Serialized Physical Pieces */}
      <Card title="Physical Pieces (Barcoded Stock)" subtitle={`${piecesQ.data?.total ?? pieces.length} piece(s) matching filter`}>
        {piecesQ.isLoading ? (
          <LoadingBlock label="Loading inventory pieces…" />
        ) : pieces.length === 0 ? (
          <EmptyState icon={Boxes} title="No physical pieces match" description="Click Add Stock above to mint new barcoded pieces." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Barcode / HUID</th>
                  <th>Item</th>
                  <th>Purity</th>
                  <th className="text-right">Gross / Net (g)</th>
                  <th className="text-right">Purchase Rate / Cost</th>
                  <th className="text-right">Selling Rate / Price</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pieces.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <div className="font-mono text-xs font-semibold text-ink">{p.barcode}</div>
                      {p.huid && <div className="font-mono text-[11px] text-ink-soft">HUID: {p.huid}</div>}
                    </td>
                    <td className="font-medium">{p.item_name}</td>
                    <td><Badge variant="gold">{p.karat_label}</Badge></td>
                    <td className="text-right font-mono text-xs">
                      <span className="text-ink-soft">{Number(p.gross_weight).toFixed(3)} / </span>
                      <strong className="text-ink">{Number(p.net_weight).toFixed(3)}</strong>
                    </td>
                    <td className="text-right font-mono text-xs">
                      {Number(p.purchase_rate) > 0 && <div className="text-ink-soft">{inr(p.purchase_rate)}/g</div>}
                      <div className="font-semibold text-ink">{inr(p.purchase_cost)}</div>
                    </td>
                    <td className="text-right font-mono text-xs">
                      {Number(p.selling_rate) > 0 ? (
                        <div className="font-semibold text-gold-dark">{inr(p.selling_rate)}/g</div>
                      ) : (
                        <span className="text-ink-soft">Live Rate</span>
                      )}
                      {Number(p.selling_price) > 0 && <div className="text-ink">{inr(p.selling_price)}</div>}
                    </td>
                    <td><Badge variant={STATUS_VARIANT[p.status] || 'neutral'}>{String(p.status).replace('_', ' ')}</Badge></td>
                    <td className="text-right space-x-1 whitespace-nowrap">
                      <Button size="xs" variant="secondary" icon={<QrCode size={12} />} onClick={() => setTagPiece(p)}>
                        Tag
                      </Button>
                      {p.status === 'in_stock' && (
                        <Button size="xs" variant="danger" icon={<AlertTriangle size={12} />} onClick={() => setConfirmPiece(p)}>
                          Damaged
                        </Button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4">
          <Pagination page={page} totalPages={piecesQ.data?.total_pages || 1} total={piecesQ.data?.total} limit={10} onPageChange={setPage} />
        </div>
      </Card>

      {showForm && (
        <PieceForm
          items={toArray(dropdownItemsQ.data).length ? toArray(dropdownItemsQ.data) : itemsList}
          onClose={() => setShowForm(false)}
          onSaved={() => {
            setShowForm(false);
            qc.invalidateQueries({ queryKey: ['pieces'] });
            qc.invalidateQueries({ queryKey: ['inventory-items'] });
            qc.invalidateQueries({ queryKey: ['items'] });
            qc.invalidateQueries({ queryKey: ['pos-in-stock'] });
          }}
        />
      )}

      {quickStockItem && (
        <QuickAddStockModal
          item={quickStockItem}
          onClose={() => setQuickStockItem(null)}
          onAdded={() => {
            setQuickStockItem(null);
            qc.invalidateQueries({ queryKey: ['pieces'] });
            qc.invalidateQueries({ queryKey: ['inventory-items'] });
            qc.invalidateQueries({ queryKey: ['items'] });
            qc.invalidateQueries({ queryKey: ['pos-in-stock'] });
          }}
        />
      )}

      {tagPiece && (
        <Modal title="Jewellery Tag & Barcode" subtitle={tagPiece.item_name} onClose={() => setTagPiece(null)} maxWidth="max-w-xs">
          <div className="flex flex-col items-center gap-3 rounded-xl border border-border bg-white p-4 text-black">
            <QRCodeSVG value={tagPiece.barcode} size={132} />
            <div className="text-center">
              <div className="font-mono text-sm font-bold">{tagPiece.barcode}</div>
              <div className="text-xs">{tagPiece.item_name} · {tagPiece.karat_label}</div>
              <div className="font-mono text-xs">Net: {Number(tagPiece.net_weight).toFixed(3)}g | Gross: {Number(tagPiece.gross_weight).toFixed(3)}g</div>
              {tagPiece.huid && <div className="font-mono text-[11px]">HUID: {tagPiece.huid}</div>}
            </div>
          </div>
        </Modal>
      )}

      <ConfirmDialog
        open={!!confirmPiece}
        title="Mark Piece as Damaged?"
        message={`Piece ${confirmPiece?.barcode} (${confirmPiece?.item_name}) will be moved to the damaged bucket and removed from sellable stock.`}
        confirmLabel="Mark Damaged"
        loading={transitioning}
        onCancel={() => setConfirmPiece(null)}
        onConfirm={markDamaged}
      />
    </div>
  );
}
