import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import {
  RefreshCw, LayoutDashboard, IndianRupee, Wallet, Coins, Scale, Users, Truck,
  ArrowUpRight, Receipt, PlusCircle, TrendingUp, Package, Eye, FileText, Sparkles, Clock,
} from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { dashboardApi, metalRatesApi, invoicesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { SLJLogo } from '../components/SLJLogo.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { PrintPreviewModal } from '../components/PrintPreviewModal.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { useToast } from '../components/Toast.jsx';
import { fmtDate, getErrorMessage, inr, toArray } from '../utils/format.js';

const BULLION_META = {
  '24K': { title: '24K Pure Gold', purity: '999.9 Fineness', accent: 'from-amber-500 to-yellow-600', chip: 'bg-amber-500/12 text-amber-800 border-amber-500/25' },
  '22K': { title: '22K BIS 916', purity: '916.0 Hallmark', accent: 'from-[#C6923A] to-[#8C5E14]', chip: 'bg-gold/15 text-gold-dark border-gold/30' },
  '18K': { title: '18K Fine Gold', purity: '750.0 Studded', accent: 'from-yellow-600 to-amber-700', chip: 'bg-yellow-500/12 text-yellow-800 border-yellow-600/25' },
  '999 Silver': { title: '999 Pure Silver', purity: '999.0 Bullion', accent: 'from-slate-400 to-slate-600', chip: 'bg-slate-500/12 text-slate-700 border-slate-400/30' },
};

function CompactStatCard({ label, value, sub, icon: Icon, accent = 'gold', to }) {
  const styles = {
    gold: 'border-l-gold text-gold-dark bg-gold/12',
    slate: 'border-l-slate-400 text-slate-700 bg-slate-500/10',
    warning: 'border-l-amber-500 text-amber-700 bg-amber-500/12',
    info: 'border-l-sky-600 text-sky-700 bg-sky-500/10',
    emerald: 'border-l-emerald-600 text-emerald-700 bg-emerald-500/10',
  };
  const cls = styles[accent] || styles.gold;
  const [borderCls, iconTextCls, iconBgCls] = cls.split(' ');

  const cardBody = (
    <div className={`group h-full rounded-2xl border border-border/80 border-l-4 ${borderCls} bg-surface px-4 py-3.5 shadow-card transition-all hover:-translate-y-0.5 hover:border-gold/50 hover:shadow-elevated`}>
      <div className="flex items-start justify-between gap-2">
        <span className="text-[11px] font-bold uppercase tracking-wider text-ink-soft">{label}</span>
        {Icon && (
          <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl ${iconBgCls} ${iconTextCls}`}>
            <Icon size={15} />
          </div>
        )}
      </div>
      <div className="mt-1.5 font-mono text-xl font-extrabold tracking-tight text-ink">{value}</div>
      {sub && <div className="mt-0.5 text-[11px] font-medium text-ink-soft">{sub}</div>}
    </div>
  );

  return to ? <Link to={to} className="block h-full">{cardBody}</Link> : cardBody;
}

function ChartTooltip({ active, payload, label }) {
  if (!active || !payload?.length) return null;
  const row = payload[0]?.payload;
  return (
    <div className="rounded-xl border border-gold/40 bg-surface px-3 py-2 text-xs shadow-elevated">
      <div className="font-mono font-bold text-ink">{row?.fullNo || label}</div>
      <div className="text-[11px] text-ink-soft">{row?.customer || 'Walk-in Customer'}</div>
      <div className="mt-1 font-mono text-sm font-extrabold text-gold-dark">{inr(payload[0].value)}</div>
    </div>
  );
}

export default function Dashboard() {
  const { t } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState(null);

  const summaryQ = useQuery({ queryKey: ['dashboard-summary'], queryFn: () => dashboardApi.summary() });
  const ratesQ = useQuery({ queryKey: ['metal-rates'], queryFn: metalRatesApi.list });

  const summary = summaryQ.data;
  const rates = toArray(ratesQ.data);

  const refreshRates = async () => {
    setRefreshing(true);
    try {
      const res = await metalRatesApi.refresh(true);
      if (res.fetch_failed) {
        toast('Could not reach the rate API — keeping the last known rates.', 'warning');
      } else if (res.cached) {
        toast('Rates were refreshed recently; showing cached values.', 'info');
      } else {
        toast('Rates refreshed from live bullion feed.');
      }
      qc.invalidateQueries({ queryKey: ['metal-rates'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    } catch (e) {
      toast(getErrorMessage(e, 'Failed to refresh rates'), 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const openInvoicePreview = async (id) => {
    try {
      const inv = await invoicesApi.get(id);
      setPreviewInvoice(inv);
    } catch (e) {
      toast(getErrorMessage(e, 'Failed to load invoice'), 'error');
    }
  };

  const headline = (karat) => rates.find((r) => r.karat_label === karat);
  const recentSales = toArray(summary?.recent_sales);

  const chartData = recentSales
    .slice(0, 8)
    .reverse()
    .map((s) => ({
      name: s.invoice_number?.replace(/^[A-Z]+\d*-/, '#') || `#${s.id}`,
      fullNo: s.invoice_number,
      customer: s.customer_name || 'Walk-in Customer',
      amount: Number(s.grand_total || 0),
    }));

  const salesCount = summary?.today_sales_count ?? 0;
  const salesTotal = Number(summary?.today_sales_total || 0);
  const avgTicket = salesCount > 0 ? Math.round(salesTotal / salesCount) : 0;
  const supplierBal = Number(summary?.supplier_outstanding || 0);
  const supplierLabel = supplierBal < 0 ? `${inr(Math.abs(supplierBal))}` : inr(supplierBal);
  const supplierSub = supplierBal < 0 ? 'Advance credit with vendors' : 'Payables due to vendors';

  const todayDisplay = new Date().toLocaleDateString('en-IN', {
    weekday: 'short',
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });

  return (
    <div className="flex flex-col gap-4">
      {/* 1. Showroom Command Hero */}
      <div className="relative overflow-hidden rounded-2xl border border-[#2C4E86]/40 bg-gradient-to-r from-[#0F2140] via-[#183666] to-[#11274A] px-5 py-4 text-white shadow-card">
        <div className="pointer-events-none absolute -right-12 -top-12 h-44 w-44 rounded-full bg-sky-400/15 blur-2xl" />
        <div className="relative flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
          <div className="flex items-start gap-3.5">
            <div className="flex h-12 w-14 shrink-0 items-center justify-center rounded-xl border border-white/25 bg-white/10 p-1 text-white">
              <SLJLogo variant="badge" className="h-full w-full" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="font-display text-xl font-bold tracking-tight text-white">{t('dashboard')}</h1>
                <span className="inline-flex items-center gap-1 rounded-full border border-sky-200/35 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-sky-100">
                  <Sparkles size={11} /> {todayDisplay}
                </span>
                {(summary?.held_bills_count ?? 0) > 0 && (
                  <Link
                    to="/pos"
                    className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 text-[11px] font-semibold text-amber-200 hover:bg-amber-400/30"
                  >
                    <Clock size={11} /> {summary.held_bills_count} Held Bill(s)
                  </Link>
                )}
              </div>
              <p className="mt-0.5 text-xs text-white/80">
                SRI SUBBULAKSHMI JEWELLERY · Live 916 bullion board &amp; showroom activity
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Link to="/pos">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-xl bg-white px-3.5 py-1.5 text-xs font-bold text-[#142B52] shadow-sm transition hover:bg-sky-50"
              >
                <Receipt size={15} /> New Sale
              </button>
            </Link>
            <Link to="/old-gold-exchange">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-xl border border-sky-200/40 bg-white/10 px-3 py-1.5 text-xs font-semibold text-sky-100 transition hover:bg-white/20"
              >
                <Coins size={14} /> Old Gold
              </button>
            </Link>
            <Link to="/inventory">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <PlusCircle size={14} /> Add Stock
              </button>
            </Link>
            <Link to="/invoices">
              <button
                type="button"
                className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/10 px-3 py-1.5 text-xs font-semibold text-white transition hover:bg-white/20"
              >
                <FileText size={14} /> Invoices
              </button>
            </Link>
          </div>
        </div>
      </div>

      {summaryQ.isError && <ErrorBanner error={summaryQ.error} onRetry={summaryQ.refetch} />}
      {ratesQ.isError && <ErrorBanner error={ratesQ.error} onRetry={ratesQ.refetch} title="Unable to load metal rates" />}

      {summaryQ.isLoading ? (
        <LoadingBlock label="Loading showroom dashboard…" />
      ) : (
        <>
          {/* 2. KPI Strip: 2 Revenue Hero Cards + 4 Operations Cards */}
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-12">
            {/* Hero Sales Card */}
            <div className="rounded-2xl border border-gold/40 bg-gradient-to-br from-gold/12 via-surface to-surface p-4 shadow-card xl:col-span-3">
              <div className="flex items-start justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-gold-dark">{t('today_sales')}</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gold/20 text-gold-dark">
                  <IndianRupee size={16} />
                </div>
              </div>
              <div className="mt-1.5 font-mono text-2xl font-extrabold tracking-tight text-ink">
                {inr(summary?.today_sales_total)}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-ink-soft">
                <span><strong className="text-ink">{salesCount}</strong> bill(s)</span>
                {avgTicket > 0 && <span>Avg <strong className="font-mono text-ink">{inr(avgTicket)}</strong></span>}
                {(summary?.today_old_gold_total ?? 0) > 0 && (
                  <span className="text-emerald-700">OG -{inr(summary.today_old_gold_total)}</span>
                )}
              </div>
            </div>

            {/* Hero Collection Card */}
            <div className="rounded-2xl border border-emerald-500/30 bg-gradient-to-br from-emerald-500/10 via-surface to-surface p-4 shadow-card xl:col-span-3">
              <div className="flex items-start justify-between">
                <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700">{t('today_collection')}</span>
                <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-emerald-500/15 text-emerald-700">
                  <Wallet size={16} />
                </div>
              </div>
              <div className="mt-1.5 font-mono text-2xl font-extrabold tracking-tight text-ink">
                {inr(summary?.today_collection)}
              </div>
              <div className="mt-1.5 flex items-center justify-between text-[11px] text-ink-soft">
                <span>Cash, UPI, Card &amp; Bank</span>
                {(summary?.today_expenses ?? 0) > 0 && (
                  <span className="font-mono font-semibold text-rose-700">Exp {inr(summary.today_expenses)}</span>
                )}
              </div>
            </div>

            {/* 4 Compact Inventory & Ledger Cards */}
            <div className="grid grid-cols-2 gap-3 xl:col-span-6 xl:grid-cols-4">
              <CompactStatCard
                label={t('gold_stock')}
                value={`${Number(summary?.gold_stock_grams || 0).toFixed(3)} g`}
                sub={`${summary?.total_pieces_in_stock ?? 0} pieces ready`}
                icon={Coins}
                accent="gold"
                to="/inventory"
              />
              <CompactStatCard
                label={t('silver_stock')}
                value={`${Number(summary?.silver_stock_grams || 0).toFixed(3)} g`}
                sub="Net showcase wt"
                icon={Scale}
                accent="slate"
                to="/inventory"
              />
              <CompactStatCard
                label={t('customer_outstanding')}
                value={inr(summary?.customer_outstanding)}
                sub="Credit receivables"
                icon={Users}
                accent="warning"
                to="/customers"
              />
              <CompactStatCard
                label={t('supplier_outstanding')}
                value={supplierLabel}
                sub={supplierSub}
                icon={Truck}
                accent={supplierBal < 0 ? 'emerald' : 'info'}
                to="/suppliers"
              />
            </div>
          </div>

          {/* 3. Live Bullion Rate Board */}
          <Card
            title={t('metal_rates')}
            subtitle={
              rates[0]?.last_api_fetched_at
                ? `${t('last_updated')}: ${rates[0].last_api_fetched_at}`
                : 'Live bullion & manual overrides'
            }
            icon={TrendingUp}
            actions={
              <div className="flex items-center gap-2">
                <Link to="/metal-rates">
                  <Button size="sm" variant="ghost" icon={<ArrowUpRight size={14} />}>Manage</Button>
                </Link>
                <Button size="sm" variant="secondary" onClick={refreshRates} loading={refreshing} icon={<RefreshCw size={14} />}>
                  {t('refresh_rates')}
                </Button>
              </div>
            }
          >
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {['24K', '22K', '18K', '999 Silver'].map((karat) => {
                const r = headline(karat);
                const val = Number(r?.current_rate_per_gram || 0);
                const meta = BULLION_META[karat] || { title: karat, purity: '', accent: 'from-gold to-gold-dark', chip: '' };
                return (
                  <div
                    key={karat}
                    className="relative overflow-hidden rounded-xl border border-border/80 bg-surface-alt/60 p-3.5 transition-all hover:border-gold/50 hover:bg-surface"
                  >
                    <div className={`absolute inset-y-0 left-0 w-1 bg-gradient-to-b ${meta.accent}`} />
                    <div className="flex items-start justify-between gap-2 pl-1.5">
                      <div>
                        <div className="text-xs font-bold text-ink">{meta.title}</div>
                        <div className="text-[10px] font-medium text-ink-soft">{meta.purity}</div>
                      </div>
                      {r?.mode && (
                        <Badge variant={r.mode === 'api' ? 'info' : 'warning'}>
                          {r.mode === 'api' ? 'Live' : 'Manual'}
                        </Badge>
                      )}
                    </div>
                    <div className="mt-2.5 flex items-baseline justify-between pl-1.5">
                      <span className="font-mono text-xl font-extrabold tracking-tight text-gold-dark">
                        {val > 0 ? inr(val) : <span className="text-sm text-danger">Not set</span>}
                      </span>
                      {val > 0 && <span className="text-[11px] font-medium text-ink-soft">per gram</span>}
                    </div>
                  </div>
                );
              })}
            </div>
          </Card>

          {/* 4. Billing Trend Chart + Recent Invoices */}
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-5">
            <Card
              title="Recent Billing Trend"
              subtitle="Last completed showroom bills"
              icon={TrendingUp}
              className="lg:col-span-2"
            >
              {chartData.length > 0 ? (
                <div className="h-60 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={chartData} margin={{ top: 10, right: 8, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="goldBarGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#183666" stopOpacity={0.95} />
                          <stop offset="100%" stopColor="#3B6CB7" stopOpacity={0.85} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} opacity={0.22} />
                      <XAxis dataKey="name" tick={{ fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis
                        tick={{ fontSize: 11 }}
                        width={54}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v) => (v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`)}
                      />
                      <Tooltip content={<ChartTooltip />} cursor={{ fill: 'rgba(198,146,58,0.1)' }} />
                      <Bar dataKey="amount" fill="url(#goldBarGrad)" radius={[8, 8, 2, 2]} maxBarSize={42} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyState icon={Package} title="No sales chart data" description="Complete a sale in Billing to visualize recent invoice totals." />
              )}
            </Card>

            <Card
              title="Recent Sales"
              subtitle="Latest completed showroom invoices"
              icon={Receipt}
              className="lg:col-span-3"
              actions={
                <div className="flex items-center gap-2">
                  <Link to="/invoices">
                    <Button size="xs" variant="ghost">View All</Button>
                  </Link>
                  <Link to="/pos">
                    <Button size="xs" variant="secondary">Open Billing</Button>
                  </Link>
                </div>
              }
            >
              {recentSales.length > 0 ? (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Invoice #</th>
                        <th>Customer</th>
                        <th>Date</th>
                        <th className="text-right">Bill / Net</th>
                        <th className="text-right">Action</th>
                      </tr>
                    </thead>
                    <tbody>
                      {recentSales.map((s) => {
                        const ogAdj = Number(s.old_gold_adjustment_amount || 0);
                        const netPaid = Math.max(0, Number(s.grand_total || 0) - ogAdj);
                        return (
                          <tr key={s.id}>
                            <td className="font-mono text-xs font-bold text-[#183666]">{s.invoice_number}</td>
                            <td className="text-xs font-medium text-ink">
                              <div>{s.customer_name || 'Walk-in Customer'}</div>
                              {ogAdj > 0 && (
                                <div className="font-mono text-[10px] font-semibold text-emerald-700">
                                  Old Gold -{inr(ogAdj)}
                                </div>
                              )}
                            </td>
                            <td className="font-mono text-xs text-ink-soft">{fmtDate(s.invoice_date)}</td>
                            <td className="text-right font-mono">
                              <div className="text-xs font-bold text-ink">{inr(netPaid)}</div>
                              {ogAdj > 0 && (
                                <div className="text-[10px] text-ink-soft">Gross {inr(s.grand_total)}</div>
                              )}
                            </td>
                            <td className="text-right">
                              <Button size="xs" variant="ghost" icon={<Eye size={13} />} onClick={() => openInvoicePreview(s.id)}>
                                Receipt
                              </Button>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              ) : (
                <EmptyState icon={Receipt} title="No sales yet" description="Completed invoices will appear here." />
              )}
            </Card>
          </div>
        </>
      )}

      {previewInvoice && <PrintPreviewModal invoice={previewInvoice} onClose={() => setPreviewInvoice(null)} />}
    </div>
  );
}
