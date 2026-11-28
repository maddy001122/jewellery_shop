import { useEffect, useMemo, useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { QrCode, Search, Printer, Eye, RefreshCw, PackageX, CheckCircle2, XCircle, Wand2, Save } from 'lucide-react';
import { piecesApi, categoriesApi, settingsApi, barcodeLabelsApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { Modal } from '../components/Modal.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { BarcodeLabel } from '../components/BarcodeLabel.jsx';
import { BarcodePrintModal } from '../components/BarcodePrintModal.jsx';
import { useToast } from '../components/Toast.jsx';
import { toArray, getErrorMessage, wt } from '../utils/format.js';

const STATUS_VARIANT = { in_stock: 'success', sold: 'neutral', reserved: 'warning', in_repair: 'info', scrapped: 'danger' };

const SIZE_PRESETS = [
  { key: '50x25', label: '50 × 25 mm', widthMm: 50, heightMm: 25 },
  { key: '40x20', label: '40 × 20 mm', widthMm: 40, heightMm: 20 },
  { key: 'custom', label: 'Custom' },
];

const FIELD_OPTIONS = [
  { key: 'shop_name', label: 'Shop Name' },
  { key: 'product_name', label: 'Product Name' },
  { key: 'product_code', label: 'Product Code / HUID' },
  { key: 'purity', label: 'Purity' },
  { key: 'gross_weight', label: 'Gross Weight' },
  { key: 'net_weight', label: 'Net Weight' },
  { key: 'making_charges', label: 'Making Charges' },
  { key: 'selling_price', label: 'Selling Price' },
];

const DEFAULT_FIELDS = { shop_name: true, product_name: true, product_code: true, purity: true, gross_weight: false, net_weight: true, making_charges: false, selling_price: false };

function Tile({ icon: Icon, label, value, tone = 'ink' }) {
  const toneClass = { success: 'text-success', danger: 'text-danger', warning: 'text-warning', ink: 'text-ink' }[tone] || 'text-ink';
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-border/80 bg-surface px-4 py-3 shadow-card">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gold/10 text-gold-dark">
        <Icon size={16} />
      </div>
      <div>
        <div className="text-[11px] font-semibold uppercase tracking-wide text-ink-soft">{label}</div>
        <div className={`font-display text-lg font-bold ${toneClass}`}>{value}</div>
      </div>
    </div>
  );
}

export default function BarcodeManagement() {
  const toast = useToast();
  const qc = useQueryClient();

  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [status, setStatus] = useState('in_stock');
  const [printed, setPrinted] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const [sizePreset, setSizePreset] = useState('50x25');
  const [customWidth, setCustomWidth] = useState(50);
  const [customHeight, setCustomHeight] = useState(25);
  const [perRow, setPerRow] = useState(1);
  const [shopName, setShopName] = useState('');
  const [fields, setFields] = useState(DEFAULT_FIELDS);

  const [selected, setSelected] = useState(() => {
    try {
      return JSON.parse(localStorage.getItem('jwl_barcode_qty') || '{}');
    } catch {
      return {};
    }
  }); // { [pieceId]: qty }
  const [draftQty, setDraftQty] = useState({}); // unsaved inline edits per pieceId
  const [previewPiece, setPreviewPiece] = useState(null);
  const [printSelections, setPrintSelections] = useState(null);
  const [showNoStockList, setShowNoStockList] = useState(false);

  const summaryQ = useQuery({ queryKey: ['barcode-summary'], queryFn: barcodeLabelsApi.summary });
  const categoriesQ = useQuery({ queryKey: ['categories'], queryFn: () => categoriesApi.list({ limit: 200 }) });
  const settingsQ = useQuery({ queryKey: ['settings'], queryFn: settingsApi.get });

  const piecesQ = useQuery({
    queryKey: ['barcode-pieces', page, search, categoryId, status, printed, dateFrom, dateTo],
    queryFn: () =>
      piecesApi.list({
        page,
        limit: 10,
        status,
        search: search || undefined,
        category_id: categoryId || undefined,
        printed: printed || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      }),
  });

  useEffect(() => {
    if (settingsQ.data?.company?.name && !shopName) setShopName(settingsQ.data.company.name);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settingsQ.data]);

  const categories = toArray(categoriesQ.data);
  const pieces = toArray(piecesQ.data);
  const summary = summaryQ.data;

  const widthMm = sizePreset === 'custom' ? Math.max(10, Number(customWidth) || 50) : SIZE_PRESETS.find((s) => s.key === sizePreset)?.widthMm || 50;
  const heightMm = sizePreset === 'custom' ? Math.max(10, Number(customHeight) || 25) : SIZE_PRESETS.find((s) => s.key === sizePreset)?.heightMm || 25;

  const selectedIds = Object.keys(selected).filter((id) => selected[id] > 0);
  const selectedCount = selectedIds.length;

  const persistSelected = (next) => {
    setSelected(next);
    try {
      localStorage.setItem('jwl_barcode_qty', JSON.stringify(next));
    } catch {
      // ignore storage quota
    }
  };

  const toggleSelect = (piece, checked) => {
    const next = { ...selected };
    if (checked) {
      next[piece.id] = draftQty[piece.id] || next[piece.id] || 1;
    } else {
      delete next[piece.id];
    }
    persistSelected(next);
  };

  const saveRowQty = (pieceId) => {
    const raw = draftQty[pieceId] ?? selected[pieceId] ?? 1;
    const clean = Math.max(1, Math.min(50, parseInt(raw, 10) || 1));
    const next = { ...selected, [pieceId]: clean };
    persistSelected(next);
    setDraftQty((d) => {
      const copy = { ...d };
      delete copy[pieceId];
      return copy;
    });
    toast(`Saved print quantity (${clean})`);
  };

  const selectAllOnPage = () => {
    const next = { ...selected };
    pieces.forEach((p) => { next[p.id] = draftQty[p.id] || next[p.id] || 1; });
    persistSelected(next);
  };

  const clearSelection = () => persistSelected({});

  const openPrintForSelection = () => {
    const sel = pieces
      .filter((p) => selected[p.id] > 0)
      .map((p) => ({ piece: p, qty: selected[p.id] }));
    if (!sel.length) {
      toast('Select at least one piece first', 'warning');
      return;
    }
    setPrintSelections(sel);
  };

  const printSingle = (piece) => setPrintSelections([{ piece, qty: 1 }]);

  const labelConfig = useMemo(() => ({ widthMm, heightMm, perRow, shopName, fields }), [widthMm, heightMm, perRow, shopName, fields]);

  const handlePrinted = async (pieceIds) => {
    try {
      await barcodeLabelsApi.markPrinted(pieceIds);
      toast(`${pieceIds.length} label(s) marked as printed`);
      qc.invalidateQueries({ queryKey: ['barcode-pieces'] });
      qc.invalidateQueries({ queryKey: ['barcode-summary'] });
      clearSelection();
    } catch (e) {
      toast(getErrorMessage(e, 'Printed, but failed to update printed status'), 'warning');
    }
    setPrintSelections(null);
  };

  const regenerateStuck = async () => {
    try {
      const res = await barcodeLabelsApi.regenerateStuck();
      toast(res.fixed > 0 ? `Fixed ${res.fixed} stuck barcode(s)` : 'No stuck barcodes found — everything is already generated');
      qc.invalidateQueries({ queryKey: ['barcode-summary'] });
      qc.invalidateQueries({ queryKey: ['barcode-pieces'] });
    } catch (e) {
      toast(getErrorMessage(e, 'Failed to regenerate'), 'error');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        icon={QrCode}
        title="Barcode Management"
        subtitle="Generate, preview, and bulk-print scannable labels for every serialized jewellery piece"
        actions={
          <Button
            variant="secondary"
            size="sm"
            icon={<Printer size={14} />}
            disabled={!selectedCount}
            onClick={openPrintForSelection}
          >
            Print Selected ({selectedCount})
          </Button>
        }
      />

      {summaryQ.isError && <ErrorBanner error={summaryQ.error} onRetry={summaryQ.refetch} />}

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Tile icon={QrCode} label="Total Pieces" value={summary?.total_pieces ?? '—'} />
        <Tile icon={CheckCircle2} label="Printed" value={summary?.printed_count ?? '—'} tone="success" />
        <Tile icon={XCircle} label="Not Printed" value={summary?.not_printed_count ?? '—'} tone="warning" />
        <button type="button" onClick={() => setShowNoStockList(true)} className="text-left">
          <Tile icon={PackageX} label="Items Without Stock" value={summary?.items_without_stock?.length ?? '—'} tone="danger" />
        </button>
      </div>

      {summary?.stuck_barcode_count > 0 && (
        <div className="flex items-center justify-between rounded-2xl border border-warning/30 bg-warning/5 px-4 py-3 text-sm">
          <span>{summary.stuck_barcode_count} piece(s) never finished generating a barcode (placeholder stuck) — this shouldn't normally happen.</span>
          <Button size="sm" variant="secondary" icon={<Wand2 size={14} />} onClick={regenerateStuck}>Generate Missing Barcodes</Button>
        </div>
      )}

      <Card title="Label Template" subtitle="Applies to every label you print this session">
        <div className="flex flex-col gap-4">
          <div>
            <label className="form-label">Label Size</label>
            <div className="flex flex-wrap gap-1.5">
              {SIZE_PRESETS.map((p) => (
                <Button key={p.key} size="sm" variant={sizePreset === p.key ? 'primary' : 'secondary'} onClick={() => setSizePreset(p.key)}>
                  {p.label}
                </Button>
              ))}
              {sizePreset === 'custom' && (
                <div className="flex items-center gap-1.5">
                  <input type="number" min="10" value={customWidth} onChange={(e) => setCustomWidth(e.target.value)} className="form-input w-20 font-mono" placeholder="W mm" />
                  <span className="text-ink-soft">×</span>
                  <input type="number" min="10" value={customHeight} onChange={(e) => setCustomHeight(e.target.value)} className="form-input w-20 font-mono" placeholder="H mm" />
                  <span className="text-xs text-ink-soft">mm</span>
                </div>
              )}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="form-label">Shop Name on Label</label>
              <input value={shopName} onChange={(e) => setShopName(e.target.value)} className="form-input" />
            </div>
            <div>
              <label className="form-label">Labels Per Row (sheet printing)</label>
              <input type="number" min="1" max="6" value={perRow} onChange={(e) => setPerRow(Math.max(1, Math.min(6, parseInt(e.target.value, 10) || 1)))} className="form-input font-mono" />
              <p className="mt-1 text-[11px] text-ink-soft">Leave at 1 for a dedicated thermal label printer.</p>
            </div>
          </div>

          <div>
            <label className="form-label">Fields to Show</label>
            <div className="flex flex-wrap gap-x-5 gap-y-2">
              {FIELD_OPTIONS.map((f) => (
                <label key={f.key} className="flex items-center gap-1.5 text-xs font-medium text-ink">
                  <input type="checkbox" checked={!!fields[f.key]} onChange={(e) => setFields((prev) => ({ ...prev, [f.key]: e.target.checked }))} />
                  {f.label}
                </label>
              ))}
            </div>
          </div>

          {pieces[0] && (
            <div>
              <label className="form-label">Live Preview</label>
              <div className="inline-block rounded-md border border-border shadow-sm">
                <BarcodeLabel piece={pieces[0]} shopName={shopName} fields={fields} widthMm={widthMm} heightMm={heightMm} />
              </div>
            </div>
          )}
        </div>
      </Card>

      <Card>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div className="relative lg:col-span-2">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input
              placeholder="Search item, code, barcode or HUID…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="form-input pl-9"
            />
          </div>
          <select value={categoryId} onChange={(e) => { setCategoryId(e.target.value); setPage(1); }} className="form-input">
            <option value="">All Categories</option>
            {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
          </select>
          <select value={status} onChange={(e) => { setStatus(e.target.value); setPage(1); }} className="form-input">
            <option value="all">All Statuses</option>
            <option value="in_stock">In Stock</option>
            <option value="reserved">Reserved</option>
            <option value="sold">Sold</option>
            <option value="in_repair">In Repair</option>
            <option value="scrapped">Scrapped</option>
          </select>
          <select value={printed} onChange={(e) => { setPrinted(e.target.value); setPage(1); }} className="form-input">
            <option value="">Printed: Any</option>
            <option value="yes">Printed</option>
            <option value="no">Not Printed</option>
          </select>
          <div className="flex items-center gap-2 lg:col-span-2">
            <input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="form-input" />
            <span className="text-ink-soft">to</span>
            <input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="form-input" />
          </div>
        </div>
      </Card>

      <Card
        title="Pieces"
        subtitle={`${piecesQ.data?.total ?? pieces.length} piece(s) matching filters`}
        actions={
          <div className="flex items-center gap-2">
            <Button size="xs" variant="secondary" onClick={selectAllOnPage}>Select Page</Button>
            {selectedCount > 0 && <Button size="xs" variant="ghost" onClick={clearSelection}>Clear ({selectedCount})</Button>}
          </div>
        }
      >
        {piecesQ.isError && <ErrorBanner error={piecesQ.error} onRetry={piecesQ.refetch} />}
        {piecesQ.isLoading ? (
          <LoadingBlock label="Loading pieces…" />
        ) : pieces.length === 0 ? (
          <EmptyState icon={QrCode} title="No pieces match these filters" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th></th>
                  <th>Barcode / HUID</th>
                  <th>Item</th>
                  <th>Purity</th>
                  <th className="text-right">Net Wt (g)</th>
                  <th>Status</th>
                  <th>Label Status</th>
                  <th className="text-right">Qty</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {pieces.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <input type="checkbox" checked={!!selected[p.id]} onChange={(e) => toggleSelect(p, e.target.checked)} />
                    </td>
                    <td>
                      <div className="font-mono text-xs font-semibold text-ink">{p.barcode}</div>
                      {p.huid && <div className="font-mono text-[11px] text-ink-soft">HUID: {p.huid}</div>}
                    </td>
                    <td className="font-medium">{p.item_name}</td>
                    <td><Badge variant="gold">{p.karat_label}</Badge></td>
                    <td className="text-right font-mono text-xs">{Number(p.net_weight).toFixed(3)}</td>
                    <td><Badge variant={STATUS_VARIANT[p.status] || 'neutral'}>{String(p.status).replace('_', ' ')}</Badge></td>
                    <td>
                      {p.label_printed_at ? (
                        <Badge variant="success">Printed{p.label_print_count > 1 ? ` ×${p.label_print_count}` : ''}</Badge>
                      ) : (
                        <Badge variant="warning">Not Printed</Badge>
                      )}
                    </td>
                    <td className="text-right">
                      <div className="inline-flex items-center justify-end gap-1">
                        <input
                          type="number"
                          min="1"
                          max="50"
                          value={draftQty[p.id] ?? selected[p.id] ?? 1}
                          onChange={(e) => setDraftQty((d) => ({ ...d, [p.id]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') {
                              e.preventDefault();
                              saveRowQty(p.id);
                            }
                          }}
                          className="form-input w-16 px-2 py-1 text-right font-mono text-xs"
                        />
                        <Button
                          size="xs"
                          variant={draftQty[p.id] !== undefined ? 'primary' : 'secondary'}
                          icon={<Save size={12} />}
                          onClick={() => saveRowQty(p.id)}
                          title="Save print quantity"
                        >
                          Save
                        </Button>
                      </div>
                    </td>
                    <td className="text-right space-x-1 whitespace-nowrap">
                      <Button size="xs" variant="secondary" icon={<Eye size={12} />} onClick={() => setPreviewPiece(p)}>Preview</Button>
                      <Button size="xs" variant="secondary" icon={<Printer size={12} />} onClick={() => printSingle(p)}>Print</Button>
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

      {previewPiece && (
        <Modal title="Label Preview" subtitle={previewPiece.item_name} onClose={() => setPreviewPiece(null)} maxWidth="max-w-xs">
          <div className="flex flex-col items-center gap-3">
            <div className="rounded-md border border-border shadow-sm">
              <BarcodeLabel piece={previewPiece} shopName={shopName} fields={fields} widthMm={widthMm} heightMm={heightMm} />
            </div>
            <Button icon={<Printer size={14} />} onClick={() => { printSingle(previewPiece); setPreviewPiece(null); }}>Print This Label</Button>
          </div>
        </Modal>
      )}

      {showNoStockList && (
        <Modal title="Items Without Any Stock" subtitle="No physical pieces (and so no barcode) exist yet for these styles" onClose={() => setShowNoStockList(false)}>
          {summary?.items_without_stock?.length ? (
            <ul className="divide-y divide-border">
              {summary.items_without_stock.map((it) => (
                <li key={it.id} className="flex items-center justify-between py-2 text-sm">
                  <span className="font-medium text-ink">{it.name} <span className="font-mono text-xs text-ink-soft">({it.item_code})</span></span>
                  <Badge variant="neutral">{it.category_name}</Badge>
                </li>
              ))}
            </ul>
          ) : (
            <EmptyState icon={RefreshCw} title="Every active item has stock" description="Nothing to generate here." />
          )}
          <p className="mt-3 text-xs text-ink-soft">Add physical stock for a style on the Inventory page — a barcode is generated automatically the moment a piece is created.</p>
        </Modal>
      )}

      {printSelections && (
        <BarcodePrintModal
          selections={printSelections}
          labelConfig={labelConfig}
          onClose={() => setPrintSelections(null)}
          onPrinted={handlePrinted}
        />
      )}
    </div>
  );
}
