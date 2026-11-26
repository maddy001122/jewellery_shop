import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { reportsApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Tabs } from '../components/Tabs.jsx';
import { Button } from '../components/Button.jsx';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;
const wt = (n) => `${Number(n || 0).toFixed(3)} g`;

function Stat({ label, value }) {
  return (
    <div className="rounded-lg bg-surface-alt p-3">
      <div className="text-xs text-ink-soft">{label}</div>
      <div className="mt-1 font-semibold">{value}</div>
    </div>
  );
}

function DateRangeBar({ from, to, setFrom, setTo }) {
  return (
    <div className="mb-3 flex flex-wrap items-end gap-2">
      <div><label className="text-xs font-medium text-ink-soft">From</label>
        <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className="mt-1 block rounded-lg border border-border px-2 py-1.5 text-sm" /></div>
      <div><label className="text-xs font-medium text-ink-soft">To</label>
        <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className="mt-1 block rounded-lg border border-border px-2 py-1.5 text-sm" /></div>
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
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}

function SalesReport() {
  const { from, to, setFrom, setTo, params } = useDateRange();
  const { data: summary } = useQuery({ queryKey: ['rep-sales-summary', params], queryFn: () => reportsApi.salesSummary(params) });
  const { data: itemWise } = useQuery({ queryKey: ['rep-item-wise', params], queryFn: () => reportsApi.itemWiseSales(params) });
  const { data: metalWise } = useQuery({ queryKey: ['rep-metal-wise', params], queryFn: () => reportsApi.metalWiseSales(params) });
  const { data: purityWise } = useQuery({ queryKey: ['rep-purity-wise', params], queryFn: () => reportsApi.purityWiseSales(params) });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <DateRangeBar from={from} to={to} setFrom={setFrom} setTo={setTo} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Stat label="Total Sales" value={inr(summary?.totals?.total_sales)} />
          <Stat label="Invoices" value={summary?.totals?.invoice_count ?? 0} />
          <Stat label="Making Charge Collection" value={inr(summary?.totals?.total_making)} />
          <Stat label="Wastage Collection" value={inr(summary?.totals?.total_wastage)} />
          <Stat label="Metal Value" value={inr(summary?.totals?.total_metal_value)} />
          <Stat label="Discounts Given" value={inr(summary?.totals?.total_discount)} />
          <Stat label="Total GST" value={inr(summary?.totals?.total_gst)} />
        </div>
        <div className="mt-3">
          <div className="mb-1 text-xs font-semibold uppercase text-ink-soft">By Payment Method</div>
          <div className="flex flex-wrap gap-2">
            {summary?.by_payment_method?.map((p) => (
              <span key={p.payment_method} className="rounded-full bg-surface-alt px-3 py-1 text-xs">{p.payment_method}: {inr(p.total)}</span>
            ))}
          </div>
        </div>
      </Card>

      <Card title="Item-wise Sales" actions={<Button size="sm" variant="secondary" onClick={() => downloadCsv('item-wise-sales.csv', itemWise)}>Export CSV</Button>}>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">Item</th><th className="pb-2 text-right">Qty</th><th className="pb-2 text-right">Net Wt</th><th className="pb-2 text-right">Sales</th></tr></thead>
          <tbody>
            {itemWise?.map((r, i) => (
              <tr key={i} className="border-t border-border"><td className="py-1.5">{r.item_name || '—'}</td><td className="py-1.5 text-right">{r.qty_sold}</td><td className="py-1.5 text-right">{wt(r.total_net_weight)}</td><td className="py-1.5 text-right">{inr(r.total_sales)}</td></tr>
            ))}
            {!itemWise?.length && <tr><td colSpan={4} className="py-4 text-center text-ink-soft">No sales in this range</td></tr>}
          </tbody>
        </table>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Metal-wise Sales">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-ink-soft"><th className="pb-2">Metal</th><th className="pb-2 text-right">Net Wt</th><th className="pb-2 text-right">Sales</th></tr></thead>
            <tbody>{metalWise?.map((r, i) => <tr key={i} className="border-t border-border"><td className="py-1.5">{r.metal_name}</td><td className="py-1.5 text-right">{wt(r.total_net_weight)}</td><td className="py-1.5 text-right">{inr(r.total_sales)}</td></tr>)}</tbody>
          </table>
        </Card>
        <Card title="Purity-wise Sales">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-ink-soft"><th className="pb-2">Purity</th><th className="pb-2 text-right">Net Wt</th><th className="pb-2 text-right">Sales</th></tr></thead>
            <tbody>{purityWise?.map((r, i) => <tr key={i} className="border-t border-border"><td className="py-1.5">{r.karat_label} ({r.metal_name})</td><td className="py-1.5 text-right">{wt(r.total_net_weight)}</td><td className="py-1.5 text-right">{inr(r.total_sales)}</td></tr>)}</tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}

function InventoryReport() {
  const { data: valuation } = useQuery({ queryKey: ['rep-stock-valuation'], queryFn: () => reportsApi.stockValuation() });
  const { data: lowStock } = useQuery({ queryKey: ['rep-low-stock'], queryFn: () => reportsApi.lowStock({ threshold: 2 }) });
  const totalValuation = valuation?.reduce((s, r) => s + Number(r.total_valuation), 0) || 0;
  const totalWeight = valuation?.reduce((s, r) => s + Number(r.total_net_weight), 0) || 0;

  return (
    <div className="flex flex-col gap-4">
      <Card title="Current Stock Valuation">
        <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="Total Stock Value" value={inr(totalValuation)} />
          <Stat label="Total Net Weight" value={wt(totalWeight)} />
          <Stat label="Categories" value={valuation?.length ?? 0} />
        </div>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">Category</th><th className="pb-2">Metal</th><th className="pb-2 text-right">Pieces</th><th className="pb-2 text-right">Net Wt</th><th className="pb-2 text-right">Valuation</th></tr></thead>
          <tbody>
            {valuation?.map((r, i) => <tr key={i} className="border-t border-border"><td className="py-1.5">{r.category_name}</td><td className="py-1.5">{r.metal_name}</td><td className="py-1.5 text-right">{r.pieces}</td><td className="py-1.5 text-right">{wt(r.total_net_weight)}</td><td className="py-1.5 text-right">{inr(r.total_valuation)}</td></tr>)}
            {!valuation?.length && <tr><td colSpan={5} className="py-4 text-center text-ink-soft">No stock on hand</td></tr>}
          </tbody>
        </table>
      </Card>

      <Card title="Low Stock (≤ 2 pieces)">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">Item</th><th className="pb-2">Code</th><th className="pb-2 text-right">Pieces In Stock</th></tr></thead>
          <tbody>
            {lowStock?.map((r) => <tr key={r.id} className="border-t border-border"><td className="py-1.5">{r.name}</td><td className="py-1.5">{r.item_code}</td><td className="py-1.5 text-right">{r.pieces_in_stock}</td></tr>)}
            {!lowStock?.length && <tr><td colSpan={3} className="py-4 text-center text-ink-soft">Nothing low on stock</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

function FinancialReport() {
  const { from, to, setFrom, setTo, params } = useDateRange();
  const { data: custOut } = useQuery({ queryKey: ['rep-cust-outstanding'], queryFn: () => reportsApi.customerOutstanding() });
  const { data: suppOut } = useQuery({ queryKey: ['rep-supp-outstanding'], queryFn: () => reportsApi.supplierOutstanding() });
  const { data: expenses } = useQuery({ queryKey: ['rep-expenses', params], queryFn: () => reportsApi.expenseReport(params) });
  const { data: income } = useQuery({ queryKey: ['rep-income', params], queryFn: () => reportsApi.incomeReport(params) });
  const { data: pl } = useQuery({ queryKey: ['rep-pl', params], queryFn: () => reportsApi.profitLoss(params) });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <DateRangeBar from={from} to={to} setFrom={setFrom} setTo={setTo} />
        <div className="mb-1 text-sm font-semibold">Profit & Loss</div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Stat label="Sales" value={inr(pl?.sales)} />
          <Stat label="Cost of Goods Sold" value={inr(pl?.cost_of_goods_sold)} />
          <Stat label="Gross Profit" value={inr(pl?.gross_profit)} />
          <Stat label="Other Income" value={inr(pl?.other_income)} />
          <Stat label="Expenses" value={inr(pl?.expenses)} />
          <Stat label="Net Profit" value={inr(pl?.net_profit)} />
        </div>
      </Card>

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <Card title="Customer Outstanding">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-ink-soft"><th className="pb-2">Customer</th><th className="pb-2 text-right">Outstanding</th></tr></thead>
            <tbody>{custOut?.map((c) => <tr key={c.id} className="border-t border-border"><td className="py-1.5">{c.name} ({c.mobile})</td><td className="py-1.5 text-right">{inr(c.outstanding)}</td></tr>)}
              {!custOut?.length && <tr><td colSpan={2} className="py-4 text-center text-ink-soft">No outstanding dues</td></tr>}</tbody>
          </table>
        </Card>
        <Card title="Supplier Outstanding">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-ink-soft"><th className="pb-2">Supplier</th><th className="pb-2 text-right">Payable</th></tr></thead>
            <tbody>{suppOut?.map((s) => <tr key={s.id} className="border-t border-border"><td className="py-1.5">{s.name}</td><td className="py-1.5 text-right">{inr(s.payable)}</td></tr>)}
              {!suppOut?.length && <tr><td colSpan={2} className="py-4 text-center text-ink-soft">Nothing payable</td></tr>}</tbody>
          </table>
        </Card>
        <Card title="Expenses by Category">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-ink-soft"><th className="pb-2">Category</th><th className="pb-2 text-right">Total</th></tr></thead>
            <tbody>{expenses?.map((e, i) => <tr key={i} className="border-t border-border"><td className="py-1.5">{e.category}</td><td className="py-1.5 text-right">{inr(e.total)}</td></tr>)}
              {!expenses?.length && <tr><td colSpan={2} className="py-4 text-center text-ink-soft">No expenses in this range</td></tr>}</tbody>
          </table>
        </Card>
        <Card title="Other Income by Category">
          <table className="w-full text-sm">
            <thead><tr className="text-left text-ink-soft"><th className="pb-2">Category</th><th className="pb-2 text-right">Total</th></tr></thead>
            <tbody>{income?.map((e, i) => <tr key={i} className="border-t border-border"><td className="py-1.5">{e.category}</td><td className="py-1.5 text-right">{inr(e.total)}</td></tr>)}
              {!income?.length && <tr><td colSpan={2} className="py-4 text-center text-ink-soft">No other income in this range</td></tr>}</tbody>
          </table>
        </Card>
      </div>
    </div>
  );
}

function JewelleryReport() {
  const { from, to, setFrom, setTo, params } = useDateRange();
  const { data: movement } = useQuery({ queryKey: ['rep-metal-movement', params], queryFn: () => reportsApi.metalMovement(params) });
  const { data: oldGold } = useQuery({ queryKey: ['rep-old-gold', params], queryFn: () => reportsApi.oldGoldExchangeReport(params) });
  const { data: dayClosing } = useQuery({ queryKey: ['rep-day-closing', params], queryFn: () => reportsApi.dayClosingReport(params) });

  return (
    <div className="flex flex-col gap-4">
      <Card title="Gold / Silver Purchased vs Sold Weight">
        <DateRangeBar from={from} to={to} setFrom={setFrom} setTo={setTo} />
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <div className="mb-1 text-xs font-semibold uppercase text-ink-soft">Purchased</div>
            {movement?.purchased?.map((m, i) => <div key={i} className="flex justify-between text-sm"><span>{m.metal_name}</span><span>{wt(m.weight)}</span></div>)}
            {!movement?.purchased?.length && <p className="text-sm text-ink-soft">None</p>}
          </div>
          <div>
            <div className="mb-1 text-xs font-semibold uppercase text-ink-soft">Sold</div>
            {movement?.sold?.map((m, i) => <div key={i} className="flex justify-between text-sm"><span>{m.metal_name}</span><span>{wt(m.weight)}</span></div>)}
            {!movement?.sold?.length && <p className="text-sm text-ink-soft">None</p>}
          </div>
        </div>
      </Card>

      <Card title="Old Gold Exchange Report">
        <div className="mb-2 flex gap-4 text-sm">
          <span>Total Fine Weight: <strong>{wt(oldGold?.total_fine_weight)}</strong></span>
          <span>Total Valuation: <strong>{inr(oldGold?.total_valuation)}</strong></span>
        </div>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">No.</th><th className="pb-2">Customer</th><th className="pb-2 text-right">Fine Wt</th><th className="pb-2 text-right">Valuation</th><th className="pb-2">Status</th></tr></thead>
          <tbody>
            {oldGold?.rows?.map((r) => <tr key={r.id} className="border-t border-border"><td className="py-1.5">{r.exchange_no}</td><td className="py-1.5">{r.customer_name}</td><td className="py-1.5 text-right">{wt(r.fine_weight)}</td><td className="py-1.5 text-right">{inr(r.valuation_amount)}</td><td className="py-1.5">{r.status}</td></tr>)}
            {!oldGold?.rows?.length && <tr><td colSpan={5} className="py-4 text-center text-ink-soft">None in this range</td></tr>}
          </tbody>
        </table>
      </Card>

      <Card title="Daily Metal Rate / Cash Day-Closing History">
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">Date</th><th className="pb-2 text-right">Opening</th><th className="pb-2 text-right">Expected</th><th className="pb-2 text-right">Actual</th><th className="pb-2 text-right">Variance</th></tr></thead>
          <tbody>
            {dayClosing?.map((d) => <tr key={d.id} className="border-t border-border"><td className="py-1.5">{d.session_date}</td><td className="py-1.5 text-right">{inr(d.opening_balance)}</td><td className="py-1.5 text-right">{inr(d.expected_balance)}</td><td className="py-1.5 text-right">{inr(d.actual_balance)}</td><td className="py-1.5 text-right">{inr(d.variance)}</td></tr>)}
            {!dayClosing?.length && <tr><td colSpan={5} className="py-4 text-center text-ink-soft">No sessions in this range</td></tr>}
          </tbody>
        </table>
      </Card>
    </div>
  );
}

export default function Reports() {
  const [tab, setTab] = useState('sales');
  return (
    <div className="flex flex-col gap-4">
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
