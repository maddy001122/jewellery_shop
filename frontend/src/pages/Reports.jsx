import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Download } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid } from 'recharts';
import { reportsApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Tabs } from '../components/Tabs.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { inr, wt, toArray } from '../utils/format.js';

function Stat({ label, value }) {
  return (
    <div className="rounded-xl border border-border/70 bg-surface-alt/70 p-3.5">
      <div className="text-[11px] font-semibold uppercase tracking-wider text-ink-soft">{label}</div>
      <div className="mt-1.5 font-mono text-lg font-bold text-ink">{value}</div>
    </div>
  );
}

function DateRangeBar({ from, to, setFrom, setTo }) {
  return (
    <div className="mb-4 flex flex-wrap items-end gap-3">
      <div>
        <label className="form-label">From</label>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="form-input w-40" />
      </div>
      <div>
        <label className="form-label">To</label>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="form-input w-40" />
      </div>
    </div>
  );
}

function useDateRange() {
  const [from, setFrom] = useState(() => new Date(new Date().setDate(1)).toISOString().slice(0, 10));
  const [to, setTo] = useState(() => new Date().toISOString().slice(0, 10));
  return { from, to, setFrom, setTo, params: { date_from: from, date_to: to } };
}

function downloadCsv(filename, rows) {
  if (!rows?.length) return;
  const headers = Object.keys(rows[0]);
  const csv = [headers.join(','), ...rows.map((r) => headers.map((h) => JSON.stringify(r[h] ?? '')).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function SalesReport() {
  const { from, to, setFrom, setTo, params } = useDateRange();
  const summaryQ = useQuery({ queryKey: ['rep-sales-summary', params], queryFn: () => reportsApi.salesSummary(params) });
  const itemWiseQ = useQuery({ queryKey: ['rep-item-wise', params], queryFn: () => reportsApi.itemWiseSales(params) });
  const metalWiseQ = useQuery({ queryKey: ['rep-metal-wise', params], queryFn: () => reportsApi.metalWiseSales(params) });
  const purityWiseQ = useQuery({ queryKey: ['rep-purity-wise', params], queryFn: () => reportsApi.purityWiseSales(params) });

  const summary = summaryQ.data;
  const itemWise = toArray(itemWiseQ.data);
  const metalWise = toArray(metalWiseQ.data);
  const purityWise = toArray(purityWiseQ.data);

  const chartData = itemWise.slice(0, 8).map((r) => ({
    name: r.item_name || 'Item',
    sales: Number(r.total_sales || 0),
  }));

  if (summaryQ.isError) return <ErrorBanner error={summaryQ.error} onRetry={summaryQ.refetch} />;

  return (
    <div className="flex flex-col gap-5">
      <Card>
        <DateRangeBar from={from} to={to} setFrom={setFrom} setTo={setTo} />
        {summaryQ.isLoading ? (
          <LoadingBlock label="Calculating sales summary…" />
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Stat label="Total Sales" value={inr(summary?.totals?.total_sales)} />
              <Stat label="Invoices" value={summary?.totals?.invoice_count ?? 0} />
              <Stat label="Making Collection" value={inr(summary?.totals?.total_making)} />
              <Stat label="Wastage Collection" value={inr(summary?.totals?.total_wastage)} />
              <Stat label="Metal Value" value={inr(summary?.totals?.total_metal_value)} />
              <Stat label="Discounts Given" value={inr(summary?.totals?.total_discount)} />
              <Stat label="Total GST" value={inr(summary?.totals?.total_gst)} />
            </div>
            <div className="mt-4">
              <div className="mb-1.5 text-[11px] font-semibold uppercase tracking-wider text-ink-soft">By Payment Method</div>
              <div className="flex flex-wrap gap-2">
                {toArray(summary?.by_payment_method).map((p) => (
                  <Badge key={p.payment_method} variant="gold">
                    {p.payment_method}: {inr(p.total)}
                  </Badge>
                ))}
                {!toArray(summary?.by_payment_method).length && <span className="text-xs text-ink-soft">No payments in range</span>}
              </div>
            </div>
          </>
        )}
      </Card>

      {chartData.length > 0 && (
        <Card title="Top Items by Sales Value">
          <div className="h-60 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={chartData}>
                <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                <XAxis dataKey="name" tick={{ fontSize: 11 }} />
                <YAxis tick={{ fontSize: 11 }} width={60} tickFormatter={(v) => `₹${Math.round(v / 1000)}k`} />
                <Tooltip formatter={(val) => [inr(val), 'Sales']} />
                <Bar dataKey="sales" fill="rgb(198, 146, 58)" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      )}

      <Card
        title="Item-wise Sales"
        actions={
          <Button size="sm" variant="secondary" icon={<Download size={14} />} onClick={() => downloadCsv('item-wise-sales.csv', itemWise)} disabled={!itemWise.length}>
            Export CSV
          </Button>
        }
      >
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Item</th>
                <th className="text-right">Qty</th>
                <th className="text-right">Net Wt</th>
                <th className="text-right">Sales</th>
              </tr>
            </thead>
            <tbody>
              {itemWise.map((r, i) => (
                <tr key={i}>
                  <td className="font-medium">{r.item_name || '—'}</td>
                  <td className="text-right font-mono">{r.qty_sold}</td>
                  <td className="text-right font-mono text-xs">{wt(r.total_net_weight)}</td>
                  <td className="text-right font-mono font-semibold">{inr(r.total_sales)}</td>
                </tr>
              ))}
              {!itemWise.length && (
                <tr><td colSpan={4} className="py-6 text-center text-xs text-ink-soft">No sales in this range</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Metal-wise Sales">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Metal</th><th className="text-right">Net Wt</th><th className="text-right">Sales</th></tr>
              </thead>
              <tbody>
                {metalWise.map((r, i) => (
                  <tr key={i}><td className="font-medium">{r.metal_name}</td><td className="text-right font-mono text-xs">{wt(r.total_net_weight)}</td><td className="text-right font-mono font-semibold">{inr(r.total_sales)}</td></tr>
                ))}
                {!metalWise.length && <tr><td colSpan={3} className="py-4 text-center text-xs text-ink-soft">No data</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Purity-wise Sales">
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Purity</th><th className="text-right">Net Wt</th><th className="text-right">Sales</th></tr>
              </thead>
              <tbody>
                {purityWise.map((r, i) => (
                  <tr key={i}><td className="font-medium">{r.karat_label} ({r.metal_name})</td><td className="text-right font-mono text-xs">{wt(r.total_net_weight)}</td><td className="text-right font-mono font-semibold">{inr(r.total_sales)}</td></tr>
                ))}
                {!purityWise.length && <tr><td colSpan={3} className="py-4 text-center text-xs text-ink-soft">No data</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

function InventoryReport() {
  const valuationQ = useQuery({ queryKey: ['rep-stock-valuation'], queryFn: () => reportsApi.stockValuation() });
  const lowStockQ = useQuery({ queryKey: ['rep-low-stock'], queryFn: () => reportsApi.lowStock({ threshold: 2 }) });

  const valuation = toArray(valuationQ.data);
  const lowStock = toArray(lowStockQ.data);
  const totalValuation = valuation.reduce((s, r) => s + Number(r.total_valuation), 0);
  const totalWeight = valuation.reduce((s, r) => s + Number(r.total_net_weight), 0);

  if (valuationQ.isError) return <ErrorBanner error={valuationQ.error} onRetry={valuationQ.refetch} />;

  return (
    <div className="flex flex-col gap-5">
      <Card title="Current Stock Valuation">
        <div className="mb-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <Stat label="Total Stock Value" value={inr(totalValuation)} />
          <Stat label="Total Net Weight" value={wt(totalWeight)} />
          <Stat label="Categories" value={valuation.length} />
        </div>
        {valuationQ.isLoading ? (
          <LoadingBlock label="Loading stock valuation…" />
        ) : valuation.length === 0 ? (
          <EmptyState title="No stock on hand" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr><th>Category</th><th>Metal</th><th className="text-right">Pieces</th><th className="text-right">Net Wt</th><th className="text-right">Valuation</th></tr>
              </thead>
              <tbody>
                {valuation.map((r, i) => (
                  <tr key={i}>
                    <td className="font-medium">{r.category_name}</td>
                    <td><Badge variant="gold">{r.metal_name}</Badge></td>
                    <td className="text-right font-mono">{r.pieces}</td>
                    <td className="text-right font-mono text-xs">{wt(r.total_net_weight)}</td>
                    <td className="text-right font-mono font-semibold">{inr(r.total_valuation)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Card>

      <Card title="Low Stock Alert (≤ 2 pieces)">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Item</th><th>Code</th><th className="text-right">Pieces In Stock</th></tr>
            </thead>
            <tbody>
              {lowStock.map((r) => (
                <tr key={r.id}>
                  <td className="font-medium">{r.name}</td>
                  <td className="font-mono text-xs">{r.item_code}</td>
                  <td className="text-right"><Badge variant={Number(r.pieces_in_stock) === 0 ? 'danger' : 'warning'}>{r.pieces_in_stock}</Badge></td>
                </tr>
              ))}
              {!lowStock.length && <tr><td colSpan={3} className="py-4 text-center text-xs text-ink-soft">Nothing low on stock</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

function FinancialReport() {
  const { from, to, setFrom, setTo, params } = useDateRange();
  const custOutQ = useQuery({ queryKey: ['rep-cust-outstanding'], queryFn: () => reportsApi.customerOutstanding() });
  const suppOutQ = useQuery({ queryKey: ['rep-supp-outstanding'], queryFn: () => reportsApi.supplierOutstanding() });
  const expensesQ = useQuery({ queryKey: ['rep-expenses', params], queryFn: () => reportsApi.expenseReport(params) });
  const incomeQ = useQuery({ queryKey: ['rep-income', params], queryFn: () => reportsApi.incomeReport(params) });
  const plQ = useQuery({ queryKey: ['rep-pl', params], queryFn: () => reportsApi.profitLoss(params) });

  const pl = plQ.data;
  const custOut = toArray(custOutQ.data);
  const suppOut = toArray(suppOutQ.data);
  const expenses = toArray(expensesQ.data);
  const income = toArray(incomeQ.data);

  if (plQ.isError) return <ErrorBanner error={plQ.error} onRetry={plQ.refetch} />;

  return (
    <div className="flex flex-col gap-5">
      <Card title="Profit & Loss">
        <DateRangeBar from={from} to={to} setFrom={setFrom} setTo={setTo} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="Sales" value={inr(pl?.sales)} />
          <Stat label="Cost of Goods Sold" value={inr(pl?.cost_of_goods_sold)} />
          <Stat label="Gross Profit" value={inr(pl?.gross_profit)} />
          <Stat label="Other Income" value={inr(pl?.other_income)} />
          <Stat label="Expenses" value={inr(pl?.expenses)} />
          <Stat label="Net Profit" value={inr(pl?.net_profit)} />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card title="Customer Outstanding">
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Customer</th><th className="text-right">Outstanding</th></tr></thead>
              <tbody>
                {custOut.map((c) => <tr key={c.id}><td>{c.name} ({c.mobile})</td><td className="text-right font-mono font-semibold">{inr(c.outstanding)}</td></tr>)}
                {!custOut.length && <tr><td colSpan={2} className="py-4 text-center text-xs text-ink-soft">No outstanding dues</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Supplier Outstanding">
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Supplier</th><th className="text-right">Payable</th></tr></thead>
              <tbody>
                {suppOut.map((s) => <tr key={s.id}><td>{s.name}</td><td className="text-right font-mono font-semibold">{inr(s.payable)}</td></tr>)}
                {!suppOut.length && <tr><td colSpan={2} className="py-4 text-center text-xs text-ink-soft">Nothing payable</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Expenses by Category">
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Category</th><th className="text-right">Total</th></tr></thead>
              <tbody>
                {expenses.map((e, i) => <tr key={i}><td>{e.category}</td><td className="text-right font-mono font-semibold">{inr(e.total)}</td></tr>)}
                {!expenses.length && <tr><td colSpan={2} className="py-4 text-center text-xs text-ink-soft">No expenses in this range</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
        <Card title="Other Income by Category">
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th>Category</th><th className="text-right">Total</th></tr></thead>
              <tbody>
                {income.map((e, i) => <tr key={i}><td>{e.category}</td><td className="text-right font-mono font-semibold">{inr(e.total)}</td></tr>)}
                {!income.length && <tr><td colSpan={2} className="py-4 text-center text-xs text-ink-soft">No other income in this range</td></tr>}
              </tbody>
            </table>
          </div>
        </Card>
      </div>
    </div>
  );
}

function JewelleryReport() {
  const { from, to, setFrom, setTo, params } = useDateRange();
  const movementQ = useQuery({ queryKey: ['rep-metal-movement', params], queryFn: () => reportsApi.metalMovement(params) });
  const oldGoldQ = useQuery({ queryKey: ['rep-old-gold', params], queryFn: () => reportsApi.oldGoldExchangeReport(params) });
  const dayClosingQ = useQuery({ queryKey: ['rep-day-closing', params], queryFn: () => reportsApi.dayClosingReport(params) });

  const movement = movementQ.data;
  const oldGold = oldGoldQ.data;
  const dayClosing = toArray(dayClosingQ.data);

  if (movementQ.isError) return <ErrorBanner error={movementQ.error} onRetry={movementQ.refetch} />;

  return (
    <div className="flex flex-col gap-5">
      <Card title="Gold / Silver Purchased vs Sold Weight">
        <DateRangeBar from={from} to={to} setFrom={setFrom} setTo={setTo} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div className="rounded-xl border border-border/70 bg-surface-alt/50 p-3.5">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-soft">Purchased</div>
            {toArray(movement?.purchased).map((m, i) => (
              <div key={i} className="flex justify-between py-1 text-sm"><span>{m.metal_name}</span><span className="font-mono font-semibold">{wt(m.weight)}</span></div>
            ))}
            {!toArray(movement?.purchased).length && <p className="text-xs text-ink-soft">None</p>}
          </div>
          <div className="rounded-xl border border-border/70 bg-surface-alt/50 p-3.5">
            <div className="mb-2 text-xs font-semibold uppercase tracking-wider text-ink-soft">Sold</div>
            {toArray(movement?.sold).map((m, i) => (
              <div key={i} className="flex justify-between py-1 text-sm"><span>{m.metal_name}</span><span className="font-mono font-semibold">{wt(m.weight)}</span></div>
            ))}
            {!toArray(movement?.sold).length && <p className="text-xs text-ink-soft">None</p>}
          </div>
        </div>
      </Card>

      <Card title="Old Gold Exchange Report">
        <div className="mb-3 flex flex-wrap gap-4 text-xs">
          <span>Total Fine Weight: <strong className="font-mono text-ink">{wt(oldGold?.total_fine_weight)}</strong></span>
          <span>Total Valuation: <strong className="font-mono text-gold-dark">{inr(oldGold?.total_valuation)}</strong></span>
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Voucher #</th><th>Customer</th><th className="text-right">Fine Wt</th><th className="text-right">Valuation</th><th>Status</th></tr>
            </thead>
            <tbody>
              {toArray(oldGold?.rows).map((r) => (
                <tr key={r.id}>
                  <td className="font-mono text-xs font-semibold">{r.exchange_no}</td>
                  <td>{r.customer_name}</td>
                  <td className="text-right font-mono text-xs">{wt(r.fine_weight)}</td>
                  <td className="text-right font-mono font-semibold">{inr(r.valuation_amount)}</td>
                  <td><Badge variant={r.status === 'pending' ? 'warning' : 'success'}>{String(r.status).replace(/_/g, ' ')}</Badge></td>
                </tr>
              ))}
              {!toArray(oldGold?.rows).length && <tr><td colSpan={5} className="py-4 text-center text-xs text-ink-soft">None in this range</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>

      <Card title="Daily Cash Day-Closing History">
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr><th>Date</th><th className="text-right">Opening</th><th className="text-right">Expected</th><th className="text-right">Actual</th><th className="text-right">Variance</th></tr>
            </thead>
            <tbody>
              {dayClosing.map((d) => (
                <tr key={d.id}>
                  <td className="font-mono text-xs">{d.session_date}</td>
                  <td className="text-right font-mono text-xs">{inr(d.opening_balance)}</td>
                  <td className="text-right font-mono text-xs">{inr(d.expected_balance)}</td>
                  <td className="text-right font-mono text-xs">{inr(d.actual_balance)}</td>
                  <td className="text-right font-mono text-xs font-semibold">{inr(d.variance)}</td>
                </tr>
              ))}
              {!dayClosing.length && <tr><td colSpan={5} className="py-4 text-center text-xs text-ink-soft">No sessions in this range</td></tr>}
            </tbody>
          </table>
        </div>
      </Card>
    </div>
  );
}

export default function Reports() {
  const [tab, setTab] = useState('sales');
  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={BarChart3}
        title="Business & Jewellery Reports"
        subtitle="Sales analytics, stock valuation, profit & loss, metal movement & day-closing history"
      />
      <Tabs
        tabs={[
          { key: 'sales', label: 'Sales' },
          { key: 'inventory', label: 'Inventory' },
          { key: 'financial', label: 'Financial' },
          { key: 'jewellery', label: 'Jewellery' },
        ]}
        active={tab}
        onChange={setTab}
      />
      {tab === 'sales' && <SalesReport />}
      {tab === 'inventory' && <InventoryReport />}
      {tab === 'financial' && <FinancialReport />}
      {tab === 'jewellery' && <JewelleryReport />}
    </div>
  );
}
