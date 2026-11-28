import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Coins, X, Calculator, Search } from 'lucide-react';
import { oldGoldApi, customersApi, metalTypesApi, metalRatesApi, settingsApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { getErrorMessage, inr, toArray } from '../utils/format.js';

export default function OldGoldExchange() {
  const toast = useToast();
  const qc = useQueryClient();
  const [customerSearch, setCustomerSearch] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState(null);
  const [page, setPage] = useState(1);
  const [listSearch, setListSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [form, setForm] = useState({
    metal_type_id: '',
    gross_weight: '',
    stone_weight: '0',
    touch_percent: '91.6',
    melting_deduction_percent: '',
  });
  const [saving, setSaving] = useState(false);

  const set = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const customersQ = useQuery({
    queryKey: ['customers-search-oge', customerSearch],
    queryFn: () => customersApi.list({ search: customerSearch, limit: 8 }),
    enabled: customerSearch.trim().length > 1 && !selectedCustomer,
  });
  const metalTypesQ = useQuery({ queryKey: ['metal-types'], queryFn: () => metalTypesApi.list() });
  const ratesQ = useQuery({ queryKey: ['metal-rates'], queryFn: metalRatesApi.list });
  const settingsQ = useQuery({ queryKey: ['settings'], queryFn: settingsApi.get });
  const exchangesQ = useQuery({
    queryKey: ['old-gold-list', page, listSearch, statusFilter],
    queryFn: () =>
      oldGoldApi.list({
        page,
        limit: 10,
        search: listSearch || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
      }),
  });

  const metalTypes = toArray(metalTypesQ.data).filter((m) => Number(m.is_preciousmetal_by_weight) === 1);
  const rates = toArray(ratesQ.data);
  const exchanges = toArray(exchangesQ.data);
  const defaultMelting = Number(settingsQ.data?.settings?.old_gold_melting_deduction_default_percent ?? 2);

  // Live preview valuation matching backend OldGoldExchangeService (pure 24K/999 rate * fine weight)
  const selectedMetalId = Number(form.metal_type_id);
  const pureRateRow = rates
    .filter((r) => Number(r.metal_type_id) === selectedMetalId)
    .sort((a, b) => Number(b.fineness_permille || 0) - Number(a.fineness_permille || 0))[0];
  const pureRate = Number(pureRateRow?.current_rate_per_gram || 0);

  const grossWt = Math.max(0, Number(form.gross_weight) || 0);
  const stoneWt = Math.max(0, Number(form.stone_weight) || 0);
  const netWt = Math.max(0, grossWt - stoneWt);
  const touchPct = Math.max(0, Number(form.touch_percent) || 0);
  const meltPct = form.melting_deduction_percent === '' ? defaultMelting : Math.max(0, Number(form.melting_deduction_percent) || 0);
  const fineWt = Math.round(netWt * (touchPct / 100) * (1 - meltPct / 100) * 1000) / 1000;
  const estimatedVal = Math.round(fineWt * pureRate * 100) / 100;

  const submit = async (e) => {
    e.preventDefault();
    if (!selectedCustomer?.id) {
      toast('Please select a customer first', 'warning');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        customer_id: selectedCustomer.id,
        metal_type_id: form.metal_type_id,
        gross_weight: form.gross_weight,
        stone_weight: form.stone_weight || 0,
        touch_percent: form.touch_percent,
      };
      if (form.melting_deduction_percent !== '') {
        payload.melting_deduction_percent = form.melting_deduction_percent;
      }
      const res = await oldGoldApi.create(payload);
      toast(`Exchange ${res.exchange_no} created — valuation ${inr(res.valuation_amount)}`);
      setForm({ metal_type_id: '', gross_weight: '', stone_weight: '0', touch_percent: '91.6', melting_deduction_percent: '' });
      setSelectedCustomer(null);
      setCustomerSearch('');
      qc.invalidateQueries({ queryKey: ['old-gold-list'] });
      qc.invalidateQueries({ queryKey: ['old-gold-pending'] });
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to create exchange'), 'error');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        icon={Coins}
        title="Old Gold & Silver Exchange"
        subtitle="Evaluate customer old metal against tested touch purity & 24K/999 pure rate for bill adjustment"
      />

      {metalTypesQ.isError && <ErrorBanner error={metalTypesQ.error} onRetry={metalTypesQ.refetch} />}
      {exchangesQ.isError && <ErrorBanner error={exchangesQ.error} onRetry={exchangesQ.refetch} />}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-5">
        <Card title="New Old Gold Exchange" icon={Calculator} className="lg:col-span-2">
          <form onSubmit={submit} className="flex flex-col gap-3.5">
            <div>
              <label className="form-label">Customer *</label>
              {selectedCustomer ? (
                <div className="flex items-center justify-between rounded-xl border border-gold/35 bg-gold-light/40 px-3 py-2">
                  <div>
                    <div className="text-sm font-semibold text-ink">{selectedCustomer.name}</div>
                    <div className="text-xs text-ink-soft">{selectedCustomer.mobile}</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedCustomer(null);
                      setCustomerSearch('');
                    }}
                    className="rounded-lg p-1 text-ink-soft hover:bg-surface hover:text-danger"
                  >
                    <X size={15} />
                  </button>
                </div>
              ) : (
                <>
                  <input
                    placeholder="Search by customer name or mobile…"
                    value={customerSearch}
                    onChange={(e) => setCustomerSearch(e.target.value)}
                    className="form-input"
                  />
                  {toArray(customersQ.data).length > 0 && (
                    <div className="mt-1 max-h-36 overflow-y-auto rounded-xl border border-border bg-surface shadow-sm">
                      {toArray(customersQ.data).map((c) => (
                        <button
                          type="button"
                          key={c.id}
                          onClick={() => {
                            setSelectedCustomer(c);
                            setCustomerSearch(`${c.name} (${c.mobile})`);
                          }}
                          className="flex w-full items-center justify-between px-3 py-2 text-left text-xs hover:bg-surface-alt"
                        >
                          <span className="font-medium text-ink">{c.name}</span>
                          <span className="font-mono text-ink-soft">{c.mobile}</span>
                        </button>
                      ))}
                    </div>
                  )}
                </>
              )}
            </div>

            <div>
              <label className="form-label">Metal Type *</label>
              <select
                required
                value={form.metal_type_id}
                onChange={(e) => set('metal_type_id', e.target.value)}
                className="form-input"
              >
                <option value="">Select metal</option>
                {metalTypes.map((m) => (
                  <option key={m.id} value={m.id}>{m.name}</option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="form-label">Gross Weight (g) *</label>
                <input
                  required
                  type="number"
                  step="0.001"
                  min="0.001"
                  value={form.gross_weight}
                  onChange={(e) => set('gross_weight', e.target.value)}
                  className="form-input font-mono"
                />
              </div>
              <div>
                <label className="form-label">Stone Weight (g)</label>
                <input
                  type="number"
                  step="0.001"
                  min="0"
                  value={form.stone_weight}
                  onChange={(e) => set('stone_weight', e.target.value)}
                  className="form-input font-mono"
                />
              </div>
              <div>
                <label className="form-label">Touch / Purity % *</label>
                <input
                  required
                  type="number"
                  step="0.01"
                  min="1"
                  max="100"
                  placeholder="e.g. 91.6"
                  value={form.touch_percent}
                  onChange={(e) => set('touch_percent', e.target.value)}
                  className="form-input font-mono"
                />
              </div>
              <div>
                <label className="form-label">Melting Deduction %</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  max="50"
                  placeholder={`Default (${defaultMelting}%)`}
                  value={form.melting_deduction_percent}
                  onChange={(e) => set('melting_deduction_percent', e.target.value)}
                  className="form-input font-mono"
                />
              </div>
            </div>

            <div className="rounded-xl border border-gold/25 bg-surface-alt/80 p-3.5 text-xs">
              <div className="mb-2 font-semibold uppercase tracking-wider text-gold-dark">Live Valuation Estimate</div>
              <div className="grid grid-cols-2 gap-y-1.5">
                <span className="text-ink-soft">Net Weight</span>
                <span className="text-right font-mono font-medium text-ink">{netWt.toFixed(3)} g</span>
                <span className="text-ink-soft">Fine Weight (after {meltPct}%)</span>
                <span className="text-right font-mono font-medium text-ink">{fineWt.toFixed(3)} g</span>
                <span className="text-ink-soft">Pure Rate ({pureRateRow?.karat_label || '24K/999'})</span>
                <span className="text-right font-mono font-medium text-ink">{pureRate > 0 ? `${inr(pureRate)}/g` : 'Not set'}</span>
                <span className="border-t border-border pt-1.5 font-semibold text-ink">Estimated Valuation</span>
                <span className="border-t border-border pt-1.5 text-right font-mono text-sm font-bold text-gold-dark">
                  {inr(estimatedVal)}
                </span>
              </div>
            </div>

            <p className="text-[11px] text-ink-soft">
              Valuation = net weight × touch% × (1 − melting deduction%), priced at the pure (24K/999) rate.
            </p>
            <Button type="submit" loading={saving} disabled={!selectedCustomer?.id}>
              Create Exchange Voucher
            </Button>
          </form>
        </Card>

        <Card title="Exchange History" subtitle={`${exchangesQ.data?.total ?? exchanges.length} recorded voucher(s)`} className="lg:col-span-3" noPadding>
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-4 py-3">
            <div className="flex gap-1.5">
              {[
                { value: 'all', label: 'All' },
                { value: 'pending', label: 'Pending' },
                { value: 'adjusted_to_invoice', label: 'Adjusted' },
              ].map((opt) => (
                <Button
                  key={opt.value}
                  size="xs"
                  variant={statusFilter === opt.value ? 'primary' : 'secondary'}
                  onClick={() => { setStatusFilter(opt.value); setPage(1); }}
                >
                  {opt.label}
                </Button>
              ))}
            </div>
            <div className="relative w-full sm:w-56">
              <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
              <input
                placeholder="Search voucher, customer…"
                value={listSearch}
                onChange={(e) => { setListSearch(e.target.value); setPage(1); }}
                className="form-input pl-8 py-1.5 text-xs"
              />
            </div>
          </div>
          {exchangesQ.isLoading ? (
            <LoadingBlock label="Loading exchanges…" />
          ) : exchanges.length === 0 ? (
            <EmptyState icon={Coins} title="No old gold exchanges match" description="Create an exchange voucher on the left or clear your search filter." />
          ) : (
            <div className="table-wrap p-4">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Voucher #</th>
                    <th>Customer</th>
                    <th>Metal</th>
                    <th className="text-right">Net Wt</th>
                    <th className="text-right">Touch</th>
                    <th className="text-right">Fine Wt</th>
                    <th className="text-right">Valuation</th>
                    <th>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {exchanges.map((e) => (
                    <tr key={e.id}>
                      <td className="font-mono text-xs font-semibold text-ink">{e.exchange_no}</td>
                      <td>
                        <div className="text-xs font-medium text-ink">{e.customer_name || (e.customer_id ? `Customer #${e.customer_id}` : 'Walk-in')}</div>
                        {e.customer_mobile && <div className="font-mono text-[11px] text-ink-soft">{e.customer_mobile}</div>}
                      </td>
                      <td className="text-xs">{e.metal_name || '—'}</td>
                      <td className="text-right font-mono text-xs">{Number(e.net_weight).toFixed(3)} g</td>
                      <td className="text-right font-mono text-xs">{Number(e.touch_percent).toFixed(1)}%</td>
                      <td className="text-right font-mono text-xs font-semibold">{Number(e.fine_weight).toFixed(3)} g</td>
                      <td className="text-right font-mono text-xs font-bold text-gold-dark">{inr(e.valuation_amount)}</td>
                      <td>
                        <Badge variant={e.status === 'pending' ? 'warning' : 'success'}>
                          {String(e.status || '').replace(/_/g, ' ')}
                        </Badge>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="mt-4">
                <Pagination page={page} totalPages={exchangesQ.data?.total_pages || 1} total={exchangesQ.data?.total} limit={10} onPageChange={setPage} />
              </div>
            </div>
          )}
        </Card>
      </div>
    </div>
  );
}
