import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { invoicesApi, itemsApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Tabs } from '../components/Tabs.jsx';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

function SalesReport() {
  const { data } = useQuery({ queryKey: ['invoices-report'], queryFn: () => invoicesApi.list({ status: 'completed', limit: 100 }) });
  const rows = data?.data || [];
  const totalSales = rows.reduce((s, r) => s + Number(r.grand_total), 0);
  const totalMaking = rows.reduce((s, r) => s + Number(r.subtotal_making_charges), 0);
  const totalWastage = rows.reduce((s, r) => s + Number(r.subtotal_wastage_value), 0);
  const totalTax = rows.reduce((s, r) => s + Number(r.cgst_amount) + Number(r.sgst_amount) + Number(r.igst_amount), 0);

  return (
    <Card title="Sales Report (completed invoices)">
      <div className="mb-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Stat label="Total Sales" value={inr(totalSales)} />
        <Stat label="Making Charge Collection" value={inr(totalMaking)} />
        <Stat label="Wastage Collection" value={inr(totalWastage)} />
        <Stat label="Total GST" value={inr(totalTax)} />
      </div>
      <table className="w-full text-sm">
        <thead><tr className="text-left text-ink-soft"><th className="pb-2">Invoice</th><th className="pb-2">Date</th><th className="pb-2 text-right">Total</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-border"><td className="py-1.5">{r.invoice_number}</td><td className="py-1.5">{r.invoice_date}</td><td className="py-1.5 text-right">{inr(r.grand_total)}</td></tr>
          ))}
          {!rows.length && <tr><td colSpan={3} className="py-6 text-center text-ink-soft">No completed sales yet</td></tr>}
        </tbody>
      </table>
    </Card>
  );
}

function StockValuationReport() {
  const { data } = useQuery({ queryKey: ['items-report'], queryFn: () => itemsApi.list({ limit: 200 }) });
  const rows = data?.data || [];
  const totalWeight = rows.reduce((s, r) => s + Number(r.net_weight_in_stock || 0), 0);

  return (
    <Card title="Current Stock — Item-wise">
      <div className="mb-3"><Stat label="Total Net Weight In Stock" value={`${totalWeight.toFixed(3)} g`} /></div>
      <table className="w-full text-sm">
        <thead><tr className="text-left text-ink-soft"><th className="pb-2">Item</th><th className="pb-2">Category</th><th className="pb-2 text-right">Pieces</th><th className="pb-2 text-right">Net Wt (g)</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id} className="border-t border-border"><td className="py-1.5">{r.name}</td><td className="py-1.5">{r.category_name}</td>
              <td className="py-1.5 text-right">{r.pieces_in_stock}</td><td className="py-1.5 text-right">{Number(r.net_weight_in_stock).toFixed(3)}</td></tr>
          ))}
        </tbody>
      </table>
    </Card>
  );
}

function Stat({ label, value }) {
  return (
    <div className="rounded-lg bg-surface-alt p-3">
      <div className="text-xs text-ink-soft">{label}</div>
      <div className="mt-1 font-semibold">{value}</div>
    </div>
  );
}

export default function Reports() {
  const [tab, setTab] = useState('sales');
  return (
    <div className="flex flex-col gap-4">
      <Tabs
        tabs={[{ key: 'sales', label: 'Sales' }, { key: 'stock', label: 'Stock Valuation' }]}
        active={tab}
        onChange={setTab}
      />
      {tab === 'sales' ? <SalesReport /> : <StockValuationReport />}
    </div>
  );
}
