import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  Trash2, Search, UserPlus, X, PauseCircle, History, Printer, Ban,
  CheckCircle2, Sparkles, Camera, Bluetooth, Users, Package, ArrowRight, RotateCcw, Coins, Keyboard,
} from 'lucide-react';
import {
  piecesApi, itemsApi, puritiesApi, customersApi, invoicesApi, oldGoldApi,
  metalTypesApi, metalRatesApi, settingsApi,
} from '../api/resources.js';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Modal } from '../components/Modal.jsx';
import { EmptyState } from '../components/DataState.jsx';
import { BarcodeScannerModal } from '../components/BarcodeScannerModal.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ShortcutsModal } from '../components/ShortcutsModal.jsx';
import { useToast } from '../components/Toast.jsx';
import { PrintPreviewModal } from '../components/PrintPreviewModal.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { playScanBeep, useBluetoothScanner } from '../hooks/useBluetoothScanner.js';
import { cleanPayload, getErrorMessage, inr, isValidPhone, normalizePhone, toArray } from '../utils/format.js';

const PAYMENT_METHODS = [
  { value: 'cash', label: 'Cash' },
  { value: 'upi', label: 'UPI' },
  { value: 'card', label: 'Card' },
  { value: 'bank_transfer', label: 'Bank Transfer' },
  { value: 'credit', label: 'Credit' },
];

const MAKING_METHODS = [
  { value: 'per_gram', label: '₹/g' },
  { value: 'percent_of_value', label: '% val' },
  { value: 'fixed_per_item', label: 'Fixed' },
];

function QuickCustomerModal({ onClose, onCreated }) {
  const toast = useToast();
  const [form, setForm] = useState({ name: '', mobile: '', city: '', address: '' });
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!isValidPhone(form.mobile, true)) {
      toast('Please enter a valid 10-digit mobile number', 'error');
      return;
    }
    setSaving(true);
    try {
      const cust = await customersApi.create(cleanPayload({ ...form, mobile: normalizePhone(form.mobile) }));
      toast(`Customer ${cust.name} created`);
      onCreated(cust);
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to create customer'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Add Customer" onClose={onClose} maxWidth="max-w-md">
      <form onSubmit={submit} className="space-y-3">
        <div>
          <label className="form-label">Full Name *</label>
          <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className="form-input" />
        </div>
        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="form-label">Mobile *</label>
            <input required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} className="form-input font-mono" />
          </div>
          <div>
            <label className="form-label">City</label>
            <input value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} className="form-input" />
          </div>
        </div>
        <div>
          <label className="form-label">Address</label>
          <input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} className="form-input" />
        </div>
        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={saving}>Save & Select</Button>
        </div>
      </form>
    </Modal>
  );
}

function InvoicesDrawerModal({ initialTab = 'completed', onClose, onPrint, onResumeHold }) {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [statusTab, setStatusTab] = useState(initialTab);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const { data, isLoading, refetch } = useQuery({
    queryKey: ['pos-invoices', statusTab, page, search],
    queryFn: () => invoicesApi.list({ status: statusTab, page, limit: 10, search: search || undefined }),
  });

  const rows = toArray(data);

  const viewPrint = async (id) => {
    try {
      const full = await invoicesApi.get(id);
      onPrint(full);
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to load invoice'), 'error');
    }
  };

  const resumeHold = async (id) => {
    try {
      const full = await invoicesApi.get(id);
      onResumeHold(full);
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to load held bill'), 'error');
    }
  };

  const discardHold = async (id) => {
    try {
      await invoicesApi.discardHold(id);
      toast('Held bill discarded & pieces released');
      refetch();
      qc.invalidateQueries({ queryKey: ['pos-in-stock'] });
      qc.invalidateQueries({ queryKey: ['pos-held-count'] });
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to discard hold'), 'error');
    }
  };

  const cancelInvoice = async (id) => {
    const reason = window.prompt('Enter cancellation reason:');
    if (reason === null) return;
    try {
      await invoicesApi.cancel(id, reason);
      toast('Invoice cancelled & pieces returned to stock');
      refetch();
      qc.invalidateQueries({ queryKey: ['pos-in-stock'] });
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to cancel invoice'), 'error');
    }
  };

  return (
    <Modal title="Bills & Held Carts" subtitle="Reprint completed invoices or resume held bills" onClose={onClose} maxWidth="max-w-3xl">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div className="flex gap-2">
          {['completed', 'held', 'cancelled'].map((s) => (
            <Button
              key={s}
              size="sm"
              variant={statusTab === s ? 'primary' : 'secondary'}
              onClick={() => { setStatusTab(s); setPage(1); }}
            >
              {s === 'completed' ? 'Completed' : s === 'held' ? 'Held Bills' : 'Cancelled'}
            </Button>
          ))}
        </div>
        <div className="relative w-full sm:w-56">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input
            placeholder="Search bill # or customer…"
            value={search}
            onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            className="form-input pl-8 py-1.5 text-xs"
          />
        </div>
      </div>

      {isLoading ? (
        <div className="py-8 text-center text-xs text-ink-soft">Loading invoices…</div>
      ) : rows.length === 0 ? (
        <EmptyState title={`No ${statusTab} invoices`} />
      ) : (
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Invoice #</th>
                <th>Date</th>
                <th className="text-right">Total</th>
                <th className="text-right">Due</th>
                <th className="text-right">Actions</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((inv) => (
                <tr key={inv.id}>
                  <td className="font-mono text-xs font-semibold">{inv.invoice_number || `HOLD-${inv.id}`}</td>
                  <td className="text-xs text-ink-soft">{inv.invoice_date || inv.created_at}</td>
                  <td className="text-right font-mono font-semibold">{inr(inv.grand_total)}</td>
                  <td className="text-right font-mono text-xs">{inr(inv.due_amount)}</td>
                  <td className="text-right space-x-1">
                    {statusTab === 'completed' && (
                      <>
                        <Button size="xs" variant="secondary" icon={<Printer size={12} />} onClick={() => viewPrint(inv.id)}>
                          Print
                        </Button>
                        {can('billing.cancel_invoice') && (
                          <Button size="xs" variant="danger" icon={<Ban size={12} />} onClick={() => cancelInvoice(inv.id)}>
                            Cancel
                          </Button>
                        )}
                      </>
                    )}
                    {statusTab === 'held' && (
                      <>
                        <Button size="xs" onClick={() => resumeHold(inv.id)}>Resume</Button>
                        <Button size="xs" variant="danger" onClick={() => discardHold(inv.id)}>Discard</Button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <div className="mt-3">
        <Pagination page={page} totalPages={data?.total_pages || 1} total={data?.total} limit={10} onPageChange={setPage} />
      </div>
    </Modal>
  );
}

export default function POS() {
  const toast = useToast();
  const qc = useQueryClient();
  const [searchParams, setSearchParams] = useSearchParams();

  const [productQuery, setProductQuery] = useState('');
  const [debouncedProductQuery, setDebouncedProductQuery] = useState('');
  const [productMenuOpen, setProductMenuOpen] = useState(false);
  const [productHighlight, setProductHighlight] = useState(0);

  const [customerSearch, setCustomerSearch] = useState('');
  const [customerMenuOpen, setCustomerMenuOpen] = useState(false);
  const [customerHighlight, setCustomerHighlight] = useState(0);
  const [selectedCustomer, setSelectedCustomer] = useState(null);

  const [scannerModalMode, setScannerModalMode] = useState(null); // null | 'camera' | 'bluetooth'
  const [btListening, setBtListening] = useState(true);

  const [lines, setLines] = useState([]);
  const [heldInvoiceId, setHeldInvoiceId] = useState(null);
  const [showNewCustomer, setShowNewCustomer] = useState(false);
  const [invoicesModalTab, setInvoicesModalTab] = useState(null); // null | 'completed' | 'held'
  const [showPaymentModal, setShowPaymentModal] = useState(false);

  const [taxMode, setTaxMode] = useState('exclusive');
  const [isInterstate, setIsInterstate] = useState(false);
  const [billDiscountType, setBillDiscountType] = useState('none');
  const [billDiscountValue, setBillDiscountValue] = useState(0);
  const [payments, setPayments] = useState([{ payment_method: 'cash', amount: '', reference_no: '' }]);
  const [splitMode, setSplitMode] = useState(false);
  const [paymentTouched, setPaymentTouched] = useState(false);
  const [oldGoldExchangeId, setOldGoldExchangeId] = useState(null);
  const [showInlineOldGold, setShowInlineOldGold] = useState(false);
  const [inlineOldGold, setInlineOldGold] = useState({
    metal_type_id: '',
    item_description: 'Old Gold Jewels for Exchange',
    gross_weight: '',
    stone_weight: '0',
    touch_percent: '91.6',
    melting_deduction_percent: '',
  });
  const [calc, setCalc] = useState(null);
  const [calcError, setCalcError] = useState('');
  const [completedInvoice, setCompletedInvoice] = useState(null);
  const [completing, setCompleting] = useState(false);
  const [holding, setHolding] = useState(false);
  const [showShortcuts, setShowShortcuts] = useState(false);

  const productBoxRef = useRef(null);
  const customerBoxRef = useRef(null);
  const productInputRef = useRef(null);
  const customerInputRef = useRef(null);
  const productListRef = useRef(null);
  const customerListRef = useRef(null);
  const cartTableRef = useRef(null);

  const customerId = selectedCustomer?.id || null;

  useEffect(() => {
    const t = setTimeout(() => setDebouncedProductQuery(productQuery.trim()), 150);
    return () => clearTimeout(t);
  }, [productQuery]);

  // Close floating dropdowns on outside click
  useEffect(() => {
    const onDown = (e) => {
      if (productBoxRef.current && !productBoxRef.current.contains(e.target)) {
        setProductMenuOpen(false);
      }
      if (customerBoxRef.current && !customerBoxRef.current.contains(e.target)) {
        setCustomerMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', onDown);
    return () => document.removeEventListener('mousedown', onDown);
  }, []);

  const inStockQ = useQuery({
    queryKey: ['pos-in-stock', debouncedProductQuery],
    queryFn: () => piecesApi.list({ status: 'in_stock', search: debouncedProductQuery || undefined, limit: 50 }),
  });

  const catalogItemsQ = useQuery({
    queryKey: ['pos-catalog-items', debouncedProductQuery],
    queryFn: () => itemsApi.list({ search: debouncedProductQuery || undefined, limit: 25 }),
  });

  const puritiesQ = useQuery({
    queryKey: ['purities'],
    queryFn: () => puritiesApi.list({ limit: 100 }),
  });

  const heldCountQ = useQuery({
    queryKey: ['pos-held-count'],
    queryFn: () => invoicesApi.list({ status: 'held', limit: 1 }),
  });

  const customersQ = useQuery({
    queryKey: ['customers-pos', customerSearch],
    queryFn: () => customersApi.list({ search: customerSearch.trim() || undefined, limit: 50 }),
  });

  const pendingExchangesQ = useQuery({
    queryKey: ['old-gold-pending', customerId],
    queryFn: () => oldGoldApi.list({ status: 'pending', limit: 100 }),
    enabled: !!customerId,
  });

  const metalTypesQ = useQuery({ queryKey: ['metal-types'], queryFn: () => metalTypesApi.list() });
  const ratesQ = useQuery({ queryKey: ['metal-rates'], queryFn: metalRatesApi.list });
  const settingsQ = useQuery({ queryKey: ['settings'], queryFn: settingsApi.get });

  const preciousMetals = toArray(metalTypesQ.data).filter((m) => Number(m.is_preciousmetal_by_weight) === 1);
  const metalRates = toArray(ratesQ.data);
  const defaultMelting = Number(settingsQ.data?.settings?.old_gold_melting_deduction_default_percent ?? 2);

  useEffect(() => {
    if (!inlineOldGold.metal_type_id && preciousMetals.length > 0) {
      const goldMetal = preciousMetals.find((m) => m.code === 'gold') || preciousMetals[0];
      if (goldMetal) {
        setInlineOldGold((prev) => ({ ...prev, metal_type_id: String(goldMetal.id) }));
      }
    }
  }, [preciousMetals, inlineOldGold.metal_type_id]);

  const selectedInlineMetalId = Number(inlineOldGold.metal_type_id) || Number(preciousMetals[0]?.id) || 0;
  const inlinePureRateRow = metalRates
    .filter((r) => Number(r.metal_type_id) === selectedInlineMetalId)
    .sort((a, b) => Number(b.fineness_permille || 0) - Number(a.fineness_permille || 0))[0];
  const inlinePureRate = Number(inlinePureRateRow?.current_rate_per_gram || 0);
  const inlineGrossWt = Math.max(0, Number(inlineOldGold.gross_weight) || 0);
  const inlineStoneWt = Math.max(0, Number(inlineOldGold.stone_weight) || 0);
  const inlineNetWt = Math.max(0, inlineGrossWt - inlineStoneWt);
  const inlineTouchPct = Math.max(0, Number(inlineOldGold.touch_percent) || 0);
  const inlineMeltPct = inlineOldGold.melting_deduction_percent === ''
    ? defaultMelting
    : Math.max(0, Number(inlineOldGold.melting_deduction_percent) || 0);
  const inlineFineWt = Math.round(inlineNetWt * (inlineTouchPct / 100) * (1 - inlineMeltPct / 100) * 1000) / 1000;
  const inlineOldGoldVal = Math.round(inlineFineWt * inlinePureRate * 100) / 100;
  const hasInlineOldGold = showInlineOldGold && inlineGrossWt > 0 && inlineOldGoldVal > 0;

  const pendingExchanges = toArray(pendingExchangesQ.data).filter(
    (e) => !customerId || Number(e.customer_id) === Number(customerId)
  );
  const selectedExchange = pendingExchanges.find((e) => Number(e.id) === Number(oldGoldExchangeId));
  const oldGoldCredit = hasInlineOldGold
    ? inlineOldGoldVal
    : selectedExchange
      ? Number(selectedExchange.valuation_amount || 0)
      : 0;

  const buildPayload = () => ({
    tax_mode: taxMode,
    is_interstate: isInterstate,
    bill_discount_type: billDiscountType,
    bill_discount_value: Number(billDiscountValue) || 0,
    lines: lines.map((l) => ({
      piece_id: l.piece?.id || undefined,
      item_id: l.piece?.item_id || l.item_id,
      description: l.piece?.id
        ? `${l.piece.item_name} (${l.piece.barcode})`
        : `${l.item_name} (${l.item_code})`,
      metal_type_id: l.piece?.metal_type_id || l.metal_type_id,
      purity_id: l.piece?.purity_id || l.purity_id,
      gross_weight: l.piece?.id ? l.piece.gross_weight : (Number(l.net_weight) || 0),
      stone_weight: l.piece?.id ? l.piece.stone_weight : 0,
      net_weight: l.piece?.id ? l.piece.net_weight : (Number(l.net_weight) || 0),
      wastage_percent: Number(l.wastage_percent) || 0,
      making_charge_method: l.making_charge_method,
      making_charge_value: Number(l.making_charge_value) || 0,
      stone_charges: Number(l.stone_charges) || 0,
      other_charges: Number(l.other_charges) || 0,
      discount_type: l.discount_type || 'none',
      discount_value: Number(l.discount_value) || 0,
      tax_code_id: l.piece?.tax_code_id ?? l.tax_code_id,
    })),
  });

  useEffect(() => {
    if (!lines.length) {
      setCalc(null);
      setCalcError('');
      return;
    }
    const timer = setTimeout(() => {
      invoicesApi
        .calculate(buildPayload())
        .then((res) => {
          setCalc(res);
          setCalcError('');
        })
        .catch((err) => {
          setCalc(null);
          setCalcError(getErrorMessage(err, 'Unable to calculate bill totals'));
        });
    }, 200);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, taxMode, isInterstate, billDiscountType, billDiscountValue]);

  const grandTotal = calc?.grand_total || 0;
  const netPayable = Math.max(0, grandTotal - oldGoldCredit);

  useEffect(() => {
    if (!splitMode && !paymentTouched) {
      setPayments((ps) => [{ ...ps[0], amount: netPayable > 0 ? netPayable.toFixed(2) : '' }]);
    }
  }, [netPayable, splitMode, paymentTouched]);

  const addPieceObject = (piece, focusCart = false) => {
    if (piece.status !== 'in_stock' && !heldInvoiceId) {
      playScanBeep(false);
      toast(`Piece not available to sell (status: ${piece.status})`, 'error');
      return;
    }
    if (lines.some((l) => l.piece?.id === piece.id)) {
      playScanBeep(false);
      toast('This piece is already in the cart', 'warning');
      return;
    }
    playScanBeep(true);
    const nextIdx = lines.length;
    setLines((prev) => [
      ...prev,
      {
        rowKey: `piece-${piece.id}`,
        piece,
        net_weight: String(piece.net_weight),
        wastage_percent: Number(piece.wastage_percent) || 0,
        making_charge_method: piece.making_charge_method || 'per_gram',
        making_charge_value: Number(piece.making_charge_value) || 0,
        stone_charges: Number(piece.stone_charges) || 0,
        other_charges: 0,
        discount_type: 'none',
        discount_value: 0,
      },
    ]);
    toast(`Added ${piece.item_name} (${piece.barcode})`);
    if (focusCart) {
      setTimeout(() => focusCartCell(nextIdx, 1, 1), 30);
    }
  };

  const addCatalogItem = (item) => {
    const allPurities = toArray(puritiesQ.data);
    const matchingPurity =
      allPurities.find((p) => String(p.id) === String(item.default_purity_id)) ||
      allPurities.find((p) => String(p.metal_type_id) === String(item.metal_type_id));
    if (!matchingPurity) {
      toast('No purity configured for this metal type', 'error');
      return;
    }
    playScanBeep(true);
    const nextIdx = lines.length;
    setLines((prev) => [
      ...prev,
      {
        rowKey: `cat-${item.id}-${Date.now()}-${Math.random()}`,
        piece: null,
        item_id: item.id,
        item_name: item.name,
        item_code: item.item_code,
        metal_type_id: item.metal_type_id,
        purity_id: matchingPurity.id,
        karat_label: item.default_purity_label || matchingPurity.karat_label,
        tax_code_id: item.tax_code_id,
        net_weight: String(Number(item.nominal_gross_weight) || 1),
        wastage_percent: Number(item.wastage_percent) || 0,
        making_charge_method: item.making_charge_method || 'per_gram',
        making_charge_value: Number(item.making_charge_value) || 0,
        stone_charges: 0,
        other_charges: 0,
        discount_type: 'none',
        discount_value: 0,
      },
    ]);
    toast(`Added ${item.name} — enter Net Wt & use Left/Right arrows`);
    setTimeout(() => focusCartCell(nextIdx, 0, 1), 30);
  };

  const addByBarcodeOrSearch = async (codeOverride) => {
    const query = (codeOverride ?? productQuery).trim();
    if (!query) return;

    try {
      const piece = await piecesApi.getByBarcode(query);
      addPieceObject(piece);
      setProductQuery('');
      setProductMenuOpen(false);
      return;
    } catch {
      // Fall back to search results
    }

    const matches = toArray(inStockQ.data);
    if (matches.length === 1) {
      addPieceObject(matches[0]);
      setProductQuery('');
      setProductMenuOpen(false);
    } else if (matches.length === 0) {
      playScanBeep(false);
      toast(`No in-stock piece found for "${query}"`, 'error');
    } else {
      setProductMenuOpen(true);
    }
  };

  // Global Bluetooth / USB HID barcode scanner listener
  useBluetoothScanner({
    enabled: btListening && !showNewCustomer && !showPaymentModal && !invoicesModalTab,
    onScan: (code) => {
      addByBarcodeOrSearch(code);
    },
  });

  const updateLine = (idx, patch) => setLines((prev) => prev.map((l, i) => (i === idx ? { ...l, ...patch } : l)));
  const removeLine = (idx) => setLines((prev) => prev.filter((_, i) => i !== idx));

  const paidTotal = payments.reduce((s, p) => s + (Number(p.amount) || 0), 0);
  const balanceDue = Math.max(0, Math.round((netPayable - paidTotal) * 100) / 100);

  const resetCart = () => {
    setLines([]);
    setHeldInvoiceId(null);
    setCalc(null);
    setCalcError('');
    setSelectedCustomer(null);
    setCustomerSearch('');
    setOldGoldExchangeId(null);
    setShowInlineOldGold(false);
    setInlineOldGold((prev) => ({
      metal_type_id: prev.metal_type_id,
      item_description: 'Old Gold Jewels for Exchange',
      gross_weight: '',
      stone_weight: '0',
      touch_percent: '91.6',
      melting_deduction_percent: '',
    }));
    setPaymentTouched(false);
    setSplitMode(false);
    setPayments([{ payment_method: 'cash', amount: '', reference_no: '' }]);
    setShowPaymentModal(false);
  };

  const holdBill = async () => {
    if (!lines.length) return;
    setHolding(true);
    try {
      const res = await invoicesApi.hold({
        ...buildPayload(),
        held_invoice_id: heldInvoiceId || undefined,
        customer_id: customerId,
      });
      toast(`Bill held (#${res.id}) — pieces reserved`);
      resetCart();
      qc.invalidateQueries({ queryKey: ['pos-in-stock'] });
      qc.invalidateQueries({ queryKey: ['pos-held-count'] });
    } catch (e) {
      toast(getErrorMessage(e, 'Failed to hold bill'), 'error');
    } finally {
      setHolding(false);
    }
  };

  const resumeHeldBill = async (inv) => {
    setInvoicesModalTab(null);
    try {
      const loadedLines = [];
      for (const it of inv.items || []) {
        if (it.piece_id) {
          const descMatch = it.description?.match(/\(([^)]+)\)$/);
          if (descMatch) {
            const p = await piecesApi.getByBarcode(descMatch[1]);
            loadedLines.push({
              rowKey: `piece-${p.id}`,
              piece: p,
              net_weight: String(p.net_weight),
              wastage_percent: Number(it.wastage_percent_used) || 0,
              making_charge_method: it.making_charge_method_used || 'per_gram',
              making_charge_value: Number(it.making_charge_value_used) || 0,
              stone_charges: Number(it.stone_charges) || 0,
              other_charges: Number(it.other_charges) || 0,
              discount_type: it.discount_type || 'none',
              discount_value: Number(it.discount_value) || 0,
            });
          }
        }
      }
      setHeldInvoiceId(inv.id);
      setLines(loadedLines);
      if (inv.customer_id) {
        const cust = await customersApi.get(inv.customer_id);
        setSelectedCustomer(cust);
        setCustomerSearch(`${cust.name} (${cust.mobile})`);
      }
      toast(`Resumed held bill #${inv.id}`);
    } catch (e) {
      toast(getErrorMessage(e, 'Could not resume held bill'), 'error');
    }
  };

  useEffect(() => {
    const resumeId = searchParams.get('resume');
    if (resumeId) {
      invoicesApi
        .get(resumeId)
        .then((inv) => resumeHeldBill(inv))
        .catch((err) => toast(getErrorMessage(err, 'Could not load held bill'), 'error'));
      setSearchParams({}, { replace: true });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams]);

  const complete = async () => {
    if (!lines.length) return;
    setCompleting(true);
    try {
      const payload = {
        ...buildPayload(),
        held_invoice_id: heldInvoiceId || undefined,
        customer_id: customerId,
        payments: payments.filter((p) => Number(p.amount) > 0),
        old_gold_exchange_id: hasInlineOldGold ? undefined : (oldGoldExchangeId || undefined),
        old_gold_adjustment_amount: oldGoldCredit,
        inline_old_gold:
          showInlineOldGold && inlineGrossWt > 0
            ? {
                metal_type_id: selectedInlineMetalId,
                item_description: inlineOldGold.item_description?.trim() || 'Old Gold Jewels for Exchange',
                gross_weight: inlineGrossWt,
                stone_weight: inlineStoneWt,
                touch_percent: inlineTouchPct,
                ...(inlineOldGold.melting_deduction_percent !== ''
                  ? { melting_deduction_percent: inlineMeltPct }
                  : {}),
              }
            : undefined,
      };
      const invoice = await invoicesApi.complete(payload);
      toast(`Invoice ${invoice.invoice_number} completed`);
      setCompletedInvoice(invoice);
      resetCart();
      qc.invalidateQueries({ queryKey: ['pos-in-stock'] });
      qc.invalidateQueries({ queryKey: ['pos-held-count'] });
      qc.invalidateQueries({ queryKey: ['pieces'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
      qc.invalidateQueries({ queryKey: ['old-gold-pending'] });
      qc.invalidateQueries({ queryKey: ['old-gold-list'] });
    } catch (e) {
      toast(getErrorMessage(e, 'Failed to complete invoice'), 'error');
    } finally {
      setCompleting(false);
    }
  };

  // Keyboard shortcuts (capture phase prevents Chrome F6/F2 interception)
  useEffect(() => {
    const onKey = (e) => {
      if (completedInvoice) return; // PrintPreviewModal handles F2 -> Print
      const k = e.key;
      const alt = e.altKey && !e.ctrlKey && !e.metaKey;

      if (k === 'F2' || (alt && k.toLowerCase() === 'p')) {
        e.preventDefault();
        e.stopPropagation();
        if (showPaymentModal) {
          if (!completing && !(balanceDue > 0 && !customerId)) {
            complete();
          }
        } else {
          setShowPaymentModal(false);
          setProductMenuOpen(true);
          productInputRef.current?.focus();
          productInputRef.current?.select();
        }
      } else if ((k === 'F4' || (alt && k.toLowerCase() === 'c')) && !showPaymentModal) {
        e.preventDefault();
        e.stopPropagation();
        setCustomerMenuOpen(true);
        customerInputRef.current?.focus();
        customerInputRef.current?.select();
      } else if (k === 'F6' || (alt && k.toLowerCase() === 'b')) {
        e.preventDefault();
        e.stopPropagation();
        if (lines.length > 0 && !calcError) setShowPaymentModal(true);
      } else if (alt && k.toLowerCase() === 'o' && !showPaymentModal) {
        e.preventDefault();
        e.stopPropagation();
        setShowInlineOldGold((v) => !v);
        setOldGoldExchangeId(null);
        setPaymentTouched(false);
      } else if (alt && k.toLowerCase() === 'h' && !showPaymentModal) {
        e.preventDefault();
        e.stopPropagation();
        if (lines.length > 0 && !holding) holdBill();
      } else if ((k === 'F8' || (alt && k.toLowerCase() === 'x')) && !showPaymentModal) {
        e.preventDefault();
        e.stopPropagation();
        if (lines.length > 0) resetCart();
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines.length, calcError, showPaymentModal, completedInvoice, completing, holding, balanceDue, customerId]);

  const catalogPieces = toArray(inStockQ.data);
  const catalogStyles = toArray(catalogItemsQ.data);
  const cartIds = new Set(lines.filter((l) => l.piece?.id).map((l) => l.piece.id));

  // Group serialized in-stock pieces under their existing catalog item so adding stock
  // never shows as separate duplicate items in Billing search
  const groupedStockItems = [];
  const itemGroupMap = new Map();
  for (const p of catalogPieces) {
    let grp = itemGroupMap.get(p.item_id);
    if (!grp) {
      grp = {
        item_id: p.item_id,
        item_name: p.item_name,
        item_code: p.item_code,
        karat_label: p.karat_label,
        pieces: [],
      };
      itemGroupMap.set(p.item_id, grp);
      groupedStockItems.push(grp);
    }
    grp.pieces.push(p);
  }

  const zeroStockStyles = catalogStyles.filter((it) => Number(it.pieces_in_stock) === 0 && !itemGroupMap.has(it.id));
  const productOptions = [
    ...groupedStockItems.map((grp) => {
      const nextPiece = grp.pieces.find((p) => !cartIds.has(p.id)) || grp.pieces[0];
      return { type: 'piece', item: nextPiece, group: grp };
    }),
    ...zeroStockStyles.map((it) => ({ type: 'style', item: it })),
  ];
  const customerMatches = toArray(customersQ.data);
  const heldCount = heldCountQ.data?.total || 0;

  useEffect(() => {
    setProductHighlight(0);
  }, [debouncedProductQuery, groupedStockItems.length, zeroStockStyles.length]);

  useEffect(() => {
    setCustomerHighlight(0);
  }, [customerSearch, customerMatches.length]);

  useEffect(() => {
    if (!productMenuOpen || !productListRef.current) return;
    const el = productListRef.current.querySelector(`[data-option-idx="${productHighlight}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [productHighlight, productMenuOpen]);

  useEffect(() => {
    if (!customerMenuOpen || !customerListRef.current) return;
    const el = customerListRef.current.querySelector(`[data-cust-idx="${customerHighlight}"]`);
    el?.scrollIntoView({ block: 'nearest' });
  }, [customerHighlight, customerMenuOpen]);

  const selectProductOption = (opt) => {
    if (!opt) return;
    if (opt.type === 'piece') {
      if (cartIds.has(opt.item.id)) {
        toast('This piece is already in the cart', 'warning');
        return;
      }
      addPieceObject(opt.item, true);
      setProductQuery('');
      setProductMenuOpen(false);
    } else {
      addCatalogItem(opt.item);
      setProductQuery('');
      setProductMenuOpen(false);
    }
  };

  const selectCustomerOption = (c) => {
    if (!c) return;
    setSelectedCustomer(c);
    setCustomerSearch(`${c.name} (${c.mobile})`);
    setCustomerMenuOpen(false);
  };

  const focusCartCell = (row, col, dir = 1) => {
    if (!cartTableRef.current) return;
    const MAX_COL = 5; // 0: net_wt (catalog), 1: wastage, 2: making method, 3: making val, 4: stone, 5: delete
    let c = col;
    while (c >= 0 && c <= MAX_COL) {
      const el = cartTableRef.current.querySelector(`[data-cart-row="${row}"][data-cart-col="${c}"]`);
      if (el) {
        el.focus();
        if (typeof el.select === 'function') el.select();
        return;
      }
      c += dir;
    }
  };

  const handleCartKeyDown = (e, row, col) => {
    const MAX_COL = 5; // 0: net_wt, 1: wastage, 2: making method, 3: making val, 4: stone, 5: delete
    const el = e.currentTarget;
    const isSelect = el.tagName === 'SELECT';
    const isInput = el.tagName === 'INPUT';
    const valLen = isInput ? String(el.value ?? '').length : 0;
    const allSelected = isInput && el.selectionStart === 0 && el.selectionEnd === valLen;
    const atStart = isInput ? (allSelected || el.selectionStart === 0) : true;
    const atEnd = isInput ? (allSelected || el.selectionStart === valLen) : true;

    if (e.key === 'ArrowRight' && atEnd) {
      e.preventDefault();
      if (col < MAX_COL) {
        focusCartCell(row, col + 1, 1);
      } else if (row + 1 < lines.length) {
        focusCartCell(row + 1, 0, 1);
      } else {
        productInputRef.current?.focus();
      }
    } else if (e.key === 'ArrowLeft' && atStart) {
      e.preventDefault();
      if (col > 0) {
        const prev = cartTableRef.current?.querySelector(`[data-cart-row="${row}"][data-cart-col="${col - 1}"]`);
        if (prev) {
          focusCartCell(row, col - 1, -1);
        } else if (row > 0) {
          focusCartCell(row - 1, MAX_COL, -1);
        } else {
          productInputRef.current?.focus();
        }
      } else if (row > 0) {
        focusCartCell(row - 1, MAX_COL, -1);
      } else {
        productInputRef.current?.focus();
      }
    } else if (e.key === 'ArrowDown' && !isSelect) {
      e.preventDefault();
      if (row + 1 < lines.length) {
        focusCartCell(row + 1, col, 1);
      }
    } else if (e.key === 'ArrowUp' && !isSelect) {
      e.preventDefault();
      if (row > 0) {
        focusCartCell(row - 1, col, 1);
      } else {
        productInputRef.current?.focus();
      }
    } else if (e.key === 'Enter' && !isSelect && el.tagName !== 'BUTTON') {
      e.preventDefault();
      if (col < 4) {
        focusCartCell(row, col + 1, 1);
      } else if (row + 1 < lines.length) {
        focusCartCell(row + 1, 0, 1);
      } else {
        productInputRef.current?.focus();
      }
    }
  };

  return (
    <div className="flex flex-col gap-2.5 lg:h-[calc(100vh-76px)] lg:overflow-hidden">
      {/* 1. Compact Top Billing Mode & Hold Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-border/80 bg-surface px-3 py-2 shadow-card">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-xl border border-border bg-surface-alt p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setTaxMode('exclusive')}
              className={`rounded-lg px-2.5 py-1 transition-all ${taxMode === 'exclusive' ? 'bg-gold text-white shadow-sm' : 'text-ink-soft hover:text-ink'}`}
            >
              GST Exclusive
            </button>
            <button
              type="button"
              onClick={() => setTaxMode('inclusive')}
              className={`rounded-lg px-2.5 py-1 transition-all ${taxMode === 'inclusive' ? 'bg-gold text-white shadow-sm' : 'text-ink-soft hover:text-ink'}`}
            >
              Tax Inclusive
            </button>
          </div>

          <div className="flex rounded-xl border border-border bg-surface-alt p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setIsInterstate(false)}
              className={`rounded-lg px-2.5 py-1 transition-all ${!isInterstate ? 'bg-gold text-white shadow-sm' : 'text-ink-soft hover:text-ink'}`}
            >
              Local (CGST+SGST)
            </button>
            <button
              type="button"
              onClick={() => setIsInterstate(true)}
              className={`rounded-lg px-2.5 py-1 transition-all ${isInterstate ? 'bg-gold text-white shadow-sm' : 'text-ink-soft hover:text-ink'}`}
            >
              Interstate (IGST)
            </button>
          </div>

          <Button size="xs" variant="secondary" icon={<PauseCircle size={13} />} onClick={() => setInvoicesModalTab('held')}>
            Hold Bills ({heldCount})
          </Button>
          <Button size="xs" variant="ghost" icon={<History size={13} />} onClick={() => setInvoicesModalTab('completed')}>
            Invoices
          </Button>
          {heldInvoiceId && <Badge variant="warning">Resuming Hold #{heldInvoiceId}</Badge>}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-1.5 text-xs">
            <span className="font-medium text-ink-soft">Discount:</span>
            <select
              value={billDiscountType}
              onChange={(e) => setBillDiscountType(e.target.value)}
              className="rounded-lg border border-border bg-surface px-2 py-1 text-xs"
            >
              <option value="none">None</option>
              <option value="percent">% Off</option>
              <option value="fixed">₹ Off</option>
            </select>
            {billDiscountType !== 'none' && (
              <input
                type="number"
                step="0.01"
                value={billDiscountValue}
                onChange={(e) => setBillDiscountValue(e.target.value)}
                className="w-20 rounded-lg border border-border px-2 py-1 text-right font-mono text-xs"
              />
            )}
          </div>

          <button
            type="button"
            onClick={() => setShowShortcuts(true)}
            className="inline-flex items-center gap-1 rounded-xl border border-gold/30 bg-gold-light/60 px-2.5 py-1 text-[11px] font-semibold text-gold-dark transition-colors hover:bg-gold/15"
            title="View all app keyboard shortcuts (F1)"
          >
            <Keyboard size={13} />
            <span>Shortcuts (F1)</span>
          </button>

          <button
            type="button"
            onClick={() => setBtListening((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 text-[11px] font-medium transition-colors ${
              btListening ? 'border-success/40 bg-success/10 text-success' : 'border-border bg-surface-alt text-ink-soft'
            }`}
            title="Toggle background Bluetooth / USB HID barcode listener"
          >
            <Bluetooth size={13} />
            <span>{btListening ? 'BT Scanner Ready' : 'BT Paused'}</span>
          </button>
        </div>
      </div>

      {/* 2. Two-Column Customer Selection & Product Selection (with floating dropdown tables) */}
      <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2">
        {/* Customer Selection */}
        <div ref={customerBoxRef} className="relative rounded-2xl border border-border/80 bg-surface p-3 shadow-card">
          <div className="mb-2 flex items-center justify-between">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink">
              <Users size={15} className="text-gold-dark" />
              <span>Customer Selection</span>
              {selectedCustomer && <Badge variant="success">Selected</Badge>}
            </div>
            <Button size="xs" icon={<UserPlus size={13} />} onClick={() => setShowNewCustomer(true)}>
              Add Customer
            </Button>
          </div>

          {selectedCustomer ? (
            <div className="flex items-center justify-between rounded-xl border border-gold/40 bg-gold-light/40 px-3 py-1.5">
              <div className="flex items-center gap-3 text-xs">
                <span className="font-semibold text-ink">{selectedCustomer.name}</span>
                <span className="font-mono text-ink-soft">{selectedCustomer.mobile}</span>
                {selectedCustomer.city && <span className="text-ink-soft">· {selectedCustomer.city}</span>}
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedCustomer(null);
                  setCustomerSearch('');
                  setOldGoldExchangeId(null);
                }}
                className="rounded-lg p-1 text-ink-soft hover:bg-surface hover:text-danger"
                title="Clear customer"
              >
                <X size={14} />
              </button>
            </div>
          ) : (
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
              <input
                ref={customerInputRef}
                value={customerSearch}
                onFocus={() => setCustomerMenuOpen(true)}
                onChange={(e) => {
                  setCustomerSearch(e.target.value);
                  setCustomerMenuOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setCustomerMenuOpen(true);
                    setCustomerHighlight((idx) => (customerMatches.length ? (idx + 1) % customerMatches.length : 0));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setCustomerMenuOpen(true);
                    setCustomerHighlight((idx) =>
                      customerMatches.length ? (idx - 1 + customerMatches.length) % customerMatches.length : 0
                    );
                  } else if (e.key === 'Enter' && customerMenuOpen && customerMatches.length > 0) {
                    e.preventDefault();
                    selectCustomerOption(customerMatches[customerHighlight] || customerMatches[0]);
                  } else if (e.key === 'Escape') {
                    setCustomerMenuOpen(false);
                  }
                }}
                placeholder="Search customer by name or mobile (F4 / Alt+C)…"
                className="form-input py-1.5 pl-9 pr-8 text-xs"
              />
              {customerSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setCustomerSearch('');
                    setCustomerMenuOpen(true);
                    customerInputRef.current?.focus();
                  }}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink"
                  aria-label="Clear customer search"
                >
                  <X size={14} />
                </button>
              )}
            </div>
          )}

          {customerMenuOpen && !selectedCustomer && (
            <div
              ref={customerListRef}
              onWheel={(e) => e.stopPropagation()}
              className="absolute left-3 right-3 top-full z-50 mt-1 max-h-60 overflow-y-auto overscroll-contain rounded-2xl border border-gold/30 bg-surface shadow-elevated"
            >
              <div className="sticky top-0 z-10 grid grid-cols-3 border-b border-border bg-surface-alt px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                <span>Customer Name</span>
                <span>Mobile</span>
                <span className="text-right">City / Due</span>
              </div>
              {customersQ.isLoading ? (
                <div className="px-3 py-4 text-center text-xs text-ink-soft">Searching customers…</div>
              ) : customerMatches.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-ink-soft">No matching customers</div>
              ) : (
                customerMatches.map((c, idx) => {
                  const isActive = idx === customerHighlight;
                  return (
                    <button
                      type="button"
                      key={c.id}
                      data-cust-idx={idx}
                      onMouseEnter={() => setCustomerHighlight(idx)}
                      onClick={() => selectCustomerOption(c)}
                      className={`grid w-full grid-cols-3 items-center border-b border-border/50 px-3 py-2 text-left text-xs last:border-b-0 transition-colors ${
                        isActive ? 'bg-gold/20 ring-1 ring-inset ring-gold/40' : 'hover:bg-gold/10'
                      }`}
                    >
                      <span className="truncate font-semibold text-ink">{c.name}</span>
                      <span className="font-mono text-ink-soft">{c.mobile}</span>
                      <span className="text-right text-ink-soft">
                        {Number(c.outstanding) > 0 ? <Badge variant="warning">{inr(c.outstanding)}</Badge> : (c.city || 'Clear')}
                      </span>
                    </button>
                  );
                })
              )}
            </div>
          )}
        </div>

        {/* Product Selection */}
        <div ref={productBoxRef} className="relative rounded-2xl border border-border/80 bg-surface p-3 shadow-card">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2 text-xs font-semibold text-ink">
              <Package size={15} className="text-gold-dark" />
              <span>Product Selection</span>
              <Badge variant="gold">{catalogPieces.length} in stock</Badge>
            </div>
            <div className="flex gap-1.5">
              <Button
                size="xs"
                variant="secondary"
                icon={<Camera size={13} />}
                onClick={() => setScannerModalMode('camera')}
              >
                Camera
              </Button>
              <Button
                size="xs"
                icon={<Bluetooth size={13} />}
                onClick={() => setScannerModalMode('bluetooth')}
              >
                BT / QR Scanner
              </Button>
            </div>
          </div>

          <div className="relative">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input
              ref={productInputRef}
              autoFocus
              data-scanner-input="true"
              value={productQuery}
              onFocus={() => setProductMenuOpen(true)}
              onChange={(e) => {
                setProductQuery(e.target.value);
                setProductMenuOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === 'ArrowDown') {
                  if (!productMenuOpen && lines.length > 0) {
                    e.preventDefault();
                    focusCartCell(0, 0);
                    return;
                  }
                  e.preventDefault();
                  setProductMenuOpen(true);
                  setProductHighlight((idx) => (productOptions.length ? (idx + 1) % productOptions.length : 0));
                } else if (e.key === 'ArrowRight' && !productMenuOpen && lines.length > 0 && e.currentTarget.selectionStart === e.currentTarget.value.length) {
                  e.preventDefault();
                  focusCartCell(0, 0);
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault();
                  setProductMenuOpen(true);
                  setProductHighlight((idx) =>
                    productOptions.length ? (idx - 1 + productOptions.length) % productOptions.length : 0
                  );
                } else if (e.key === 'Escape') {
                  setProductMenuOpen(false);
                } else if (e.key === 'Enter') {
                  e.preventDefault();
                  if (productMenuOpen && productOptions.length > 0 && productHighlight >= 0) {
                    const activeOpt = productOptions[productHighlight];
                    // If user typed an exact barcode not matching highlighted row, try barcode lookup first if query looks like barcode
                    if (productQuery.trim() && activeOpt?.type === 'piece' && activeOpt.item.barcode.toLowerCase() === productQuery.trim().toLowerCase()) {
                      selectProductOption(activeOpt);
                    } else if (productQuery.trim() && !productOptions.some((o) => o.type === 'piece' && o.item.barcode.toLowerCase() === productQuery.trim().toLowerCase()) && productHighlight === 0 && catalogPieces.length === 0 && zeroStockStyles.length === 0) {
                      addByBarcodeOrSearch();
                    } else {
                      selectProductOption(activeOpt);
                    }
                  } else {
                    addByBarcodeOrSearch();
                  }
                }
              }}
              placeholder="Search product by name, code, barcode or HUID (F2)…"
              className="form-input py-1.5 pl-9 pr-8 text-xs"
            />
            {productQuery && (
              <button
                type="button"
                onClick={() => setProductQuery('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-ink-soft hover:text-ink"
              >
                <X size={14} />
              </button>
            )}
          </div>

          {productMenuOpen && (
            <div
              ref={productListRef}
              onWheel={(e) => e.stopPropagation()}
              className="absolute left-3 right-3 top-full z-50 mt-1 max-h-72 overflow-y-auto overscroll-contain rounded-2xl border border-gold/30 bg-surface shadow-elevated"
            >
              <div className="sticky top-0 z-10 grid grid-cols-12 border-b border-border bg-surface-alt px-3 py-1.5 text-[10px] font-bold uppercase tracking-wider text-ink-soft">
                <span className="col-span-3">Code / Barcode</span>
                <span className="col-span-4">Item Name</span>
                <span className="col-span-2 text-center">Purity</span>
                <span className="col-span-3 text-right">Stock / Rate</span>
              </div>
              {inStockQ.isLoading || catalogItemsQ.isLoading ? (
                <div className="px-3 py-4 text-center text-xs text-ink-soft">Searching inventory & catalog…</div>
              ) : productOptions.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs text-ink-soft">
                  No products found. Create an item in Items or add stock in Inventory.
                </div>
              ) : (
                <>
                  {groupedStockItems.map((grp, idx) => {
                    const availablePieces = grp.pieces.filter((p) => !cartIds.has(p.id));
                    const nextPiece = availablePieces[0] || grp.pieces[0];
                    const allInCart = availablePieces.length === 0;
                    const isActive = idx === productHighlight;
                    const activeRate = Number(nextPiece.selling_rate) > 0 ? Number(nextPiece.selling_rate) : Number(nextPiece.live_rate_per_gram || 0);
                    return (
                      <div
                        key={`grp-${grp.item_id}`}
                        data-option-idx={idx}
                        onMouseEnter={() => setProductHighlight(idx)}
                        className={`border-b border-border/50 last:border-b-0 transition-colors ${
                          isActive ? 'bg-gold/15 ring-1 ring-inset ring-gold/40' : 'hover:bg-gold/10'
                        }`}
                      >
                        <button
                          type="button"
                          disabled={allInCart}
                          onClick={() => selectProductOption({ type: 'piece', item: nextPiece, group: grp })}
                          className={`grid w-full grid-cols-12 items-center px-3 py-2 text-left text-xs ${
                            allInCart ? 'cursor-not-allowed opacity-60' : ''
                          }`}
                        >
                          <span className="col-span-3 truncate font-mono font-semibold text-ink">
                            {grp.pieces.length === 1 ? nextPiece.barcode : grp.item_code}
                          </span>
                          <span className="col-span-4 truncate font-semibold text-ink">
                            {grp.item_name}
                            {allInCart ? (
                              <span className="ml-1 text-[10px] text-gold-dark">(All in cart)</span>
                            ) : (
                              <span className="ml-1.5 rounded bg-success/15 px-1.5 py-0.5 font-mono text-[10px] font-bold text-success">
                                {availablePieces.length} in stock
                              </span>
                            )}
                          </span>
                          <span className="col-span-2 text-center">
                            <Badge variant="gold">{grp.karat_label}</Badge>
                          </span>
                          <span className="col-span-3 text-right font-mono text-[11px]">
                            <span className="font-semibold text-ink">{Number(nextPiece.net_weight).toFixed(3)}g</span>
                            <span className="block text-ink-soft">{activeRate > 0 ? `${inr(activeRate)}/g` : 'Rate unset'}</span>
                          </span>
                        </button>

                        {grp.pieces.length > 1 && (
                          <div className="flex flex-wrap gap-1.5 border-t border-border/40 bg-surface-alt/40 px-3 py-1.5">
                            {grp.pieces.map((p) => {
                              const pInCart = cartIds.has(p.id);
                              return (
                                <button
                                  key={p.id}
                                  type="button"
                                  disabled={pInCart}
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    selectProductOption({ type: 'piece', item: p });
                                  }}
                                  className={`rounded-md border px-2 py-0.5 font-mono text-[10px] transition-colors ${
                                    pInCart
                                      ? 'cursor-not-allowed border-border bg-surface text-ink-soft opacity-50'
                                      : 'border-gold/30 bg-surface text-ink hover:border-gold hover:bg-gold/15'
                                  }`}
                                >
                                  {p.barcode} · {Number(p.net_weight).toFixed(3)}g{pInCart ? ' ✓' : ''}
                                </button>
                              );
                            })}
                          </div>
                        )}
                      </div>
                    );
                  })}

                  {zeroStockStyles.length > 0 && (
                    <>
                      <div className="border-y border-border bg-surface-alt/80 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-gold-dark">
                        Catalog Items (Click or Enter to Add Directly)
                      </div>
                      {zeroStockStyles.map((it, sIdx) => {
                        const optIdx = groupedStockItems.length + sIdx;
                        const isActive = optIdx === productHighlight;
                        return (
                          <div
                            key={`style-${it.id}`}
                            data-option-idx={optIdx}
                            onMouseEnter={() => setProductHighlight(optIdx)}
                            onClick={() => selectProductOption({ type: 'style', item: it })}
                            className={`grid cursor-pointer grid-cols-12 items-center border-b border-border/50 px-3 py-2 text-xs last:border-b-0 transition-colors ${
                              isActive ? 'bg-gold/20 ring-1 ring-inset ring-gold/40' : 'hover:bg-gold/10'
                            }`}
                          >
                            <span className="col-span-3 truncate font-mono text-ink-soft">{it.item_code}</span>
                            <span className="col-span-4 truncate font-medium text-ink">{it.name}</span>
                            <span className="col-span-2 text-center">
                              <Badge variant="gold">{it.default_purity_label || 'Catalog'}</Badge>
                            </span>
                            <span className="col-span-3 text-right text-[11px] font-semibold text-gold-dark">
                              + Add to Bill
                            </span>
                          </div>
                        );
                      })}
                    </>
                  )}
                </>
              )}
            </div>
          )}
        </div>
      </div>

      {calcError && (
        <div className="rounded-xl border border-danger/30 bg-danger/10 px-3 py-2 text-xs font-medium text-danger">
          {calcError}
        </div>
      )}

      {/* 3. Full-Width Flexible Cart Table (scrolls internally on long carts) */}
      <div className="flex min-h-[220px] flex-1 flex-col overflow-hidden rounded-2xl border border-border/80 bg-surface shadow-card">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-2">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-wider text-ink">
              Cart Items ({lines.length})
            </span>
            <button
              type="button"
              onClick={() => {
                setShowInlineOldGold((v) => !v);
                setOldGoldExchangeId(null);
                setPaymentTouched(false);
              }}
              className={`inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-xs font-semibold transition-colors ${
                showInlineOldGold
                  ? 'border-gold bg-gold/20 text-gold-dark'
                  : 'border-gold/40 bg-gold-light/40 text-ink hover:bg-gold-light/70'
              }`}
            >
              <Coins size={12} />
              {showInlineOldGold ? 'Old Gold Exchange' : '+ Old Gold Exchange'}
              {hasInlineOldGold && (
                <span className="ml-1 font-mono text-[11px] font-bold text-success">- {inr(inlineOldGoldVal)}</span>
              )}
            </button>
            {pendingExchanges.length > 0 && !showInlineOldGold && (
              <select
                value={oldGoldExchangeId || ''}
                onChange={(e) => {
                  setOldGoldExchangeId(e.target.value ? Number(e.target.value) : null);
                  setPaymentTouched(false);
                }}
                className="rounded-lg border border-gold/40 bg-gold-light/40 px-2 py-1 text-xs font-medium text-ink"
              >
                <option value="">Adjust Pending Exchange…</option>
                {pendingExchanges.map((e) => (
                  <option key={e.id} value={e.id}>
                    {e.exchange_no} — {inr(e.valuation_amount)} ({Number(e.fine_weight).toFixed(3)}g)
                  </option>
                ))}
              </select>
            )}
          </div>
          {lines.length > 0 && (
            <button
              type="button"
              onClick={resetCart}
              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-danger hover:bg-danger/10"
            >
              <RotateCcw size={12} /> Clear All
            </button>
          )}
        </div>

        {showInlineOldGold && (
          <div className="flex flex-wrap items-center gap-2 border-b border-gold/30 bg-gold-light/30 px-4 py-1.5 text-xs">
            <span className="font-bold text-gold-dark uppercase tracking-wide text-[10px]">Old Jewellery</span>
            <select
              value={inlineOldGold.metal_type_id}
              onChange={(e) => {
                setInlineOldGold((f) => ({ ...f, metal_type_id: e.target.value }));
                setPaymentTouched(false);
              }}
              className="rounded-lg border border-gold/40 bg-white px-2 py-1 text-xs font-medium text-ink focus:border-gold focus:outline-none"
            >
              {preciousMetals.map((m) => (
                <option key={m.id} value={m.id}>{m.name}</option>
              ))}
            </select>
            <input
              type="text"
              placeholder="Exchange description..."
              value={inlineOldGold.item_description}
              onChange={(e) => setInlineOldGold((f) => ({ ...f, item_description: e.target.value }))}
              className="w-44 rounded-lg border border-gold/40 bg-white px-2 py-1 text-xs text-ink focus:border-gold focus:outline-none"
            />
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-semibold text-ink-soft">Gross(g)</span>
              <input
                type="number"
                step="0.001"
                min="0"
                placeholder="0.000"
                value={inlineOldGold.gross_weight}
                onChange={(e) => {
                  setInlineOldGold((f) => ({ ...f, gross_weight: e.target.value }));
                  setPaymentTouched(false);
                }}
                className="w-20 rounded-lg border border-gold/40 bg-white px-1.5 py-1 text-right font-mono text-xs text-ink focus:border-gold focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-semibold text-ink-soft">Stone(g)</span>
              <input
                type="number"
                step="0.001"
                min="0"
                value={inlineOldGold.stone_weight}
                onChange={(e) => {
                  setInlineOldGold((f) => ({ ...f, stone_weight: e.target.value }));
                  setPaymentTouched(false);
                }}
                className="w-16 rounded-lg border border-gold/40 bg-white px-1.5 py-1 text-right font-mono text-xs text-ink focus:border-gold focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-semibold text-ink-soft">Touch%</span>
              <input
                type="number"
                step="0.1"
                min="0"
                max="100"
                value={inlineOldGold.touch_percent}
                onChange={(e) => {
                  setInlineOldGold((f) => ({ ...f, touch_percent: e.target.value }));
                  setPaymentTouched(false);
                }}
                className="w-16 rounded-lg border border-gold/40 bg-white px-1.5 py-1 text-right font-mono text-xs text-ink focus:border-gold focus:outline-none"
              />
            </div>
            <div className="flex items-center gap-1">
              <span className="text-[10px] font-semibold text-ink-soft">Melt%</span>
              <input
                type="number"
                step="0.1"
                min="0"
                max="20"
                placeholder={String(defaultMelting)}
                value={inlineOldGold.melting_deduction_percent}
                onChange={(e) => {
                  setInlineOldGold((f) => ({ ...f, melting_deduction_percent: e.target.value }));
                  setPaymentTouched(false);
                }}
                className="w-14 rounded-lg border border-gold/40 bg-white px-1.5 py-1 text-right font-mono text-xs text-ink focus:border-gold focus:outline-none"
              />
            </div>
            <div className="ml-auto flex items-center gap-2">
              <span className="rounded-md bg-white/90 px-2 py-0.5 font-mono text-[11px] text-ink">
                Net {inlineNetWt.toFixed(3)}g → Fine <strong>{inlineFineWt.toFixed(3)}g</strong> @ {inr(inlinePureRate)}/g
              </span>
              <span className="rounded-md bg-success/15 px-2 py-0.5 font-mono text-xs font-bold text-success">
                - {inr(inlineOldGoldVal)}
              </span>
              <button
                type="button"
                onClick={() => {
                  setShowInlineOldGold(false);
                  setInlineOldGold((f) => ({ ...f, gross_weight: '', stone_weight: '0' }));
                  setPaymentTouched(false);
                }}
                className="rounded p-1 text-ink-soft hover:bg-white hover:text-danger"
                title="Remove inline old gold exchange"
              >
                <X size={13} />
              </button>
            </div>
          </div>
        )}

        <div ref={cartTableRef} className="flex-1 overflow-auto px-4">
          <table className="data-table min-w-[820px]">
            <thead className="sticky top-0 z-10 bg-surface">
              <tr>
                <th className="w-8">#</th>
                <th>Barcode</th>
                <th>Product Name</th>
                <th>Purity</th>
                <th className="text-right">Net Wt (g)</th>
                <th className="text-right">Rate/g</th>
                <th className="text-right">Wastage %</th>
                <th>Making</th>
                <th className="text-right">Stone ₹</th>
                <th className="text-right">Amount ₹</th>
                <th className="text-right">Action</th>
              </tr>
            </thead>
            <tbody>
              {lines.map((l, idx) => {
                const calcLine = calc?.lines?.[idx];
                const isPiece = !!l.piece?.id;
                const displayCode = isPiece ? l.piece.barcode : l.item_code;
                const displayName = isPiece ? l.piece.item_name : l.item_name;
                const displayKarat = isPiece ? l.piece.karat_label : l.karat_label;
                return (
                  <tr key={l.rowKey || l.piece?.id || idx}>
                    <td className="font-mono text-xs text-ink-soft">{idx + 1}</td>
                    <td className="font-mono text-xs font-semibold text-ink">{displayCode}</td>
                    <td>
                      <div className="font-semibold text-ink">{displayName}</div>
                      {isPiece && l.piece.huid && <div className="font-mono text-[10px] text-ink-soft">HUID: {l.piece.huid}</div>}
                    </td>
                    <td><Badge variant="gold">{displayKarat}</Badge></td>
                    <td className="text-right font-mono font-semibold">
                      {isPiece ? (
                        Number(l.piece.net_weight).toFixed(3)
                      ) : (
                        <input
                          type="text"
                          inputMode="decimal"
                          data-cart-row={idx}
                          data-cart-col={0}
                          value={l.net_weight}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={(e) => handleCartKeyDown(e, idx, 0)}
                          onChange={(e) => updateLine(idx, { net_weight: e.target.value })}
                          className="w-20 rounded-lg border border-border px-1.5 py-1 text-right font-mono text-xs focus:border-gold focus:ring-2 focus:ring-gold/30"
                        />
                      )}
                    </td>
                    <td className="text-right font-mono text-xs text-gold-dark">
                      {calcLine ? inr(calcLine.rate_per_gram) : '—'}
                    </td>
                    <td className="text-right">
                      <input
                        type="text"
                        inputMode="decimal"
                        data-cart-row={idx}
                        data-cart-col={1}
                        value={l.wastage_percent}
                        onFocus={(e) => e.target.select()}
                        onKeyDown={(e) => handleCartKeyDown(e, idx, 1)}
                        onChange={(e) => updateLine(idx, { wastage_percent: e.target.value })}
                        className="w-16 rounded-lg border border-border px-1.5 py-1 text-right font-mono text-xs focus:border-gold focus:ring-2 focus:ring-gold/30"
                      />
                    </td>
                    <td>
                      <div className="flex items-center gap-1">
                        <select
                          data-cart-row={idx}
                          data-cart-col={2}
                          value={l.making_charge_method}
                          onKeyDown={(e) => handleCartKeyDown(e, idx, 2)}
                          onChange={(e) => updateLine(idx, { making_charge_method: e.target.value })}
                          className="rounded-lg border border-border px-1.5 py-1 text-xs focus:border-gold focus:ring-2 focus:ring-gold/30"
                        >
                          {MAKING_METHODS.map((m) => (
                            <option key={m.value} value={m.value}>{m.label}</option>
                          ))}
                        </select>
                        <input
                          type="text"
                          inputMode="decimal"
                          data-cart-row={idx}
                          data-cart-col={3}
                          value={l.making_charge_value}
                          onFocus={(e) => e.target.select()}
                          onKeyDown={(e) => handleCartKeyDown(e, idx, 3)}
                          onChange={(e) => updateLine(idx, { making_charge_value: e.target.value })}
                          className="w-16 rounded-lg border border-border px-1.5 py-1 text-right font-mono text-xs focus:border-gold focus:ring-2 focus:ring-gold/30"
                        />
                      </div>
                    </td>
                    <td className="text-right">
                      <input
                        type="text"
                        inputMode="decimal"
                        data-cart-row={idx}
                        data-cart-col={4}
                        value={l.stone_charges}
                        onFocus={(e) => e.target.select()}
                        onKeyDown={(e) => handleCartKeyDown(e, idx, 4)}
                        onChange={(e) => updateLine(idx, { stone_charges: e.target.value })}
                        className="w-20 rounded-lg border border-border px-1.5 py-1 text-right font-mono text-xs focus:border-gold focus:ring-2 focus:ring-gold/30"
                      />
                    </td>
                    <td className="text-right font-mono font-bold text-ink">
                      {calcLine ? inr(calcLine.line_total) : '—'}
                    </td>
                    <td className="text-right">
                      <button
                        type="button"
                        data-cart-row={idx}
                        data-cart-col={5}
                        onKeyDown={(e) => handleCartKeyDown(e, idx, 5)}
                        onClick={() => removeLine(idx)}
                        className="rounded-lg p-1 text-danger hover:bg-danger/10 focus:outline-none focus:ring-2 focus:ring-danger/40"
                        title="Remove piece"
                      >
                        <Trash2 size={14} />
                      </button>
                    </td>
                  </tr>
                );
              })}
              {!lines.length && (
                <tr>
                  <td colSpan={11} className="py-10">
                    <EmptyState
                      icon={Sparkles}
                      title="Ready for Billing"
                      description="Click Product Selection above, type an item name/barcode, or scan with Bluetooth / Camera scanner."
                    />
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* 4. Bottom Fixed 5-Tile Summary + Proceed to Payment Bar */}
      <div className="space-y-2">
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          <SummaryTile
            label="Metal + Wastage"
            value={inr((calc?.subtotal_metal_value || 0) + (calc?.subtotal_wastage_value || 0))}
          />
          <SummaryTile
            label="Making + Stone"
            value={inr((calc?.subtotal_making_charges || 0) + (calc?.subtotal_stone_charges || 0))}
          />
          <SummaryTile
            label={isInterstate ? 'GST (IGST)' : 'GST (CGST+SGST)'}
            value={inr((calc?.cgst_amount || 0) + (calc?.sgst_amount || 0) + (calc?.igst_amount || 0))}
          />
          <SummaryTile
            label={oldGoldCredit > 0 ? 'Old Gold / Disc' : 'Discount / Round'}
            value={
              oldGoldCredit > 0
                ? `- ${inr(oldGoldCredit)}`
                : Number(calc?.bill_discount_amount) > 0
                ? `- ${inr(calc.bill_discount_amount)}`
                : inr(calc?.round_off || 0)
            }
          />
          <div className="col-span-2 rounded-xl border border-gold/40 bg-gold/12 px-3.5 py-2 sm:col-span-1">
            <div className="text-[10px] font-bold uppercase tracking-wider text-gold-dark">Total Amount</div>
            <div className="mt-0.5 font-mono text-lg font-extrabold text-ink">{inr(netPayable)}</div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            icon={<PauseCircle size={15} />}
            loading={holding}
            disabled={!lines.length}
            onClick={holdBill}
          >
            Hold Bill
          </Button>
          <Button
            size="lg"
            className="flex-1 shadow-sm"
            disabled={!lines.length || !!calcError}
            onClick={() => setShowPaymentModal(true)}
            icon={<ArrowRight size={16} />}
          >
            Proceed to Payment (F6) · {inr(netPayable)}
          </Button>
          <Button
            variant="danger"
            icon={<Trash2 size={15} />}
            disabled={!lines.length}
            onClick={resetCart}
          >
            Clear Cart
          </Button>
        </div>

        <div className="hidden items-center justify-between px-1 text-[11px] text-ink-soft sm:flex">
          <div className="flex flex-wrap items-center gap-3">
            <span><strong className="text-ink">F2 / Alt+P</strong> Product</span>
            <span><strong className="text-ink">F4 / Alt+C</strong> Customer</span>
            <span><strong className="text-ink">F6 / Alt+B</strong> Payment</span>
            <span><strong className="text-ink">Alt+O</strong> Old Gold</span>
            <span><strong className="text-ink">Alt+H</strong> Hold</span>
            <span><strong className="text-ink">F8</strong> Clear</span>
            <button
              type="button"
              onClick={() => setShowShortcuts(true)}
              className="inline-flex items-center gap-1 font-semibold text-gold-dark hover:underline"
            >
              <Keyboard size={12} /> All Shortcuts (F1)
            </button>
          </div>
          <span>SLJ · Billing Terminal</span>
        </div>
      </div>

      {/* Payment Modal */}
      {showPaymentModal && (
        <Modal
          title="Complete Payment & Print Invoice"
          subtitle={`Net Payable: ${inr(netPayable)}`}
          onClose={() => setShowPaymentModal(false)}
          maxWidth="max-w-md"
        >
          <div className="space-y-4">
            <div className="rounded-xl border border-border bg-surface-alt/70 p-3 text-xs space-y-1">
              <div className="flex justify-between"><span className="text-ink-soft">Customer</span><strong>{selectedCustomer ? `${selectedCustomer.name} (${selectedCustomer.mobile})` : 'Walk-in Customer'}</strong></div>
              <div className="flex justify-between"><span className="text-ink-soft">Items</span><strong>{lines.length} piece(s)</strong></div>
              {oldGoldCredit > 0 && <div className="flex justify-between text-success"><span>Old Gold Credit</span><strong className="font-mono">- {inr(oldGoldCredit)}</strong></div>}
              <div className="flex justify-between border-t border-border pt-1.5 text-sm font-bold"><span>Net Payable</span><span className="font-mono text-gold-dark">{inr(netPayable)}</span></div>
            </div>

            <div className="flex items-center justify-between">
              <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-ink">
                <input
                  type="checkbox"
                  checked={splitMode}
                  onChange={(e) => {
                    const next = e.target.checked;
                    setSplitMode(next);
                    if (!next) {
                      setPaymentTouched(false);
                      setPayments([{ payment_method: 'cash', amount: netPayable > 0 ? netPayable.toFixed(2) : '', reference_no: '' }]);
                    }
                  }}
                />
                Split payment
              </label>
              {netPayable > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setPaymentTouched(true);
                    setPayments((ps) => [{ ...ps[0], amount: netPayable.toFixed(2) }, ...ps.slice(1)]);
                  }}
                  className="text-xs font-semibold text-gold-dark hover:underline"
                >
                  Fill Exact ({inr(netPayable)})
                </button>
              )}
            </div>

            <div className="space-y-2">
              {payments.map((p, idx) => (
                <div key={idx} className="flex gap-2">
                  <select
                    value={p.payment_method}
                    onChange={(e) =>
                      setPayments((ps) => ps.map((x, i) => (i === idx ? { ...x, payment_method: e.target.value } : x)))
                    }
                    className="form-input w-36"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m.value} value={m.value}>{m.label}</option>
                    ))}
                  </select>
                  <input
                    type="number"
                    step="0.01"
                    placeholder="0.00"
                    value={p.amount}
                    onChange={(e) => {
                      setPaymentTouched(true);
                      setPayments((ps) => ps.map((x, i) => (i === idx ? { ...x, amount: e.target.value } : x)));
                    }}
                    className="form-input flex-1 text-right font-mono"
                  />
                  {splitMode && idx > 0 && (
                    <button
                      type="button"
                      onClick={() => setPayments((ps) => ps.filter((_, i) => i !== idx))}
                      className="rounded-lg px-2 text-danger hover:bg-danger/10"
                    >
                      <Trash2 size={15} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {splitMode && (
              <Button
                size="xs"
                variant="secondary"
                onClick={() => setPayments((ps) => [...ps, { payment_method: 'upi', amount: '', reference_no: '' }])}
              >
                + Add Payment Line
              </Button>
            )}

            <div className="flex items-center justify-between rounded-xl bg-surface-alt px-3 py-2 text-sm">
              <span className="text-xs font-medium text-ink-soft">Balance Due</span>
              <Badge variant={balanceDue > 0 ? 'warning' : 'success'}>{inr(balanceDue)}</Badge>
            </div>
            {!customerId && balanceDue > 0 && (
              <p className="text-xs text-danger">Select a customer first to carry a credit balance.</p>
            )}

            <div className="flex justify-end gap-2 pt-1">
              <Button variant="secondary" onClick={() => setShowPaymentModal(false)}>Back</Button>
              <Button
                icon={<CheckCircle2 size={16} />}
                loading={completing}
                disabled={balanceDue > 0 && !customerId}
                onClick={complete}
              >
                Complete & Print (F2)
              </Button>
            </div>
          </div>
        </Modal>
      )}

      {scannerModalMode && (
        <BarcodeScannerModal
          initialMode={scannerModalMode}
          btEnabled={btListening}
          onToggleBt={setBtListening}
          onClose={() => setScannerModalMode(null)}
          onDetected={(code) => {
            setScannerModalMode(null);
            addByBarcodeOrSearch(code);
          }}
        />
      )}

      {showNewCustomer && (
        <QuickCustomerModal
          onClose={() => setShowNewCustomer(false)}
          onCreated={(cust) => {
            setShowNewCustomer(false);
            setSelectedCustomer(cust);
            setCustomerSearch(`${cust.name} (${cust.mobile})`);
            setCustomerMenuOpen(false);
          }}
        />
      )}

      {invoicesModalTab && (
        <InvoicesDrawerModal
          initialTab={invoicesModalTab}
          onClose={() => setInvoicesModalTab(null)}
          onPrint={(inv) => {
            setInvoicesModalTab(null);
            setCompletedInvoice(inv);
          }}
          onResumeHold={resumeHeldBill}
        />
      )}

      {completedInvoice && <PrintPreviewModal invoice={completedInvoice} onClose={() => setCompletedInvoice(null)} />}
      {showShortcuts && <ShortcutsModal onClose={() => setShowShortcuts(false)} />}
    </div>
  );
}

function SummaryTile({ label, value }) {
  return (
    <div className="rounded-xl border border-border/80 bg-surface px-3.5 py-2 shadow-card">
      <div className="text-[10px] font-semibold uppercase tracking-wider text-ink-soft">{label}</div>
      <div className="mt-0.5 font-mono text-base font-bold text-ink">{value}</div>
    </div>
  );
}
