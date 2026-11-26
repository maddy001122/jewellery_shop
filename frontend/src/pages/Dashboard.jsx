import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { dashboardApi, metalRatesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { useToast } from '../components/Toast.jsx';
import { useState } from 'react';

function StatTile({ label, value, sub }) {
  return (
    <Card className="min-w-[180px]">
      <div className="text-xs font-medium uppercase tracking-wide text-ink-soft">{label}</div>
      <div className="mt-1 text-2xl font-semibold text-ink">{value}</div>
      {sub && <div className="mt-0.5 text-xs text-ink-soft">{sub}</div>}
    </Card>
  );
}

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function Dashboard() {
  const { t } = useI18n();
  const toast = useToast();
  const qc = useQueryClient();
  const [refreshing, setRefreshing] = useState(false);

  const { data: summary } = useQuery({ queryKey: ['dashboard-summary'], queryFn: () => dashboardApi.summary() });
  const { data: rates } = useQuery({ queryKey: ['metal-rates'], queryFn: metalRatesApi.list });

  const refreshRates = async () => {
    setRefreshing(true);
    try {
      const res = await metalRatesApi.refresh(true);
      if (res.fetch_failed) {
        toast('Could not reach the rate API — keeping the last known rates.', 'warning');
      } else if (res.cached) {
        toast('Rates were refreshed recently; showing cached values.', 'info');
      } else {
        toast('Rates refreshed.');
      }
      qc.invalidateQueries({ queryKey: ['metal-rates'] });
      qc.invalidateQueries({ queryKey: ['dashboard-summary'] });
    } catch (e) {
      toast(e.response?.data?.error || 'Failed to refresh rates', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const headline = (karat) => rates?.find((r) => r.karat_label === karat);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-3">
        <StatTile label={t('today_sales')} value={inr(summary?.today_sales_total)} sub={`${summary?.today_sales_count ?? 0} bills`} />
        <StatTile label={t('today_collection')} value={inr(summary?.today_collection)} />
        <StatTile label={t('gold_stock')} value={`${Number(summary?.gold_stock_grams || 0).toFixed(3)} g`} />
        <StatTile label={t('silver_stock')} value={`${Number(summary?.silver_stock_grams || 0).toFixed(3)} g`} />
        <StatTile label={t('customer_outstanding')} value={inr(summary?.customer_outstanding)} />
        <StatTile label={t('supplier_outstanding')} value={inr(summary?.supplier_outstanding)} />
      </div>

      <Card
        title={t('metal_rates')}
        actions={
          <Button size="sm" variant="secondary" onClick={refreshRates} loading={refreshing} icon={<RefreshCw size={14} />}>
            {t('refresh_rates')}
          </Button>
        }
      >
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {['24K', '22K', '18K', '999 Silver'].map((karat) => {
            const r = headline(karat);
            return (
              <div key={karat} className="rounded-lg bg-surface-alt p-3 text-center">
                <div className="text-xs font-medium text-ink-soft">{karat}</div>
                <div className="mt-1 font-semibold text-gold-dark">{r ? inr(r.current_rate_per_gram) : '—'}/g</div>
              </div>
            );
          })}
        </div>
        {rates?.[0]?.last_api_fetched_at && (
          <div className="mt-3 text-xs text-ink-soft">{t('last_updated')}: {rates[0].last_api_fetched_at}</div>
        )}
      </Card>

      <Card title="Recent Sales">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-ink-soft">
              <th className="pb-2">Invoice #</th>
              <th className="pb-2">Date</th>
              <th className="pb-2 text-right">Amount</th>
            </tr>
          </thead>
          <tbody>
            {(summary?.recent_sales || []).map((s) => (
              <tr key={s.id} className="border-t border-border">
                <td className="py-1.5">{s.invoice_number}</td>
                <td className="py-1.5">{s.invoice_date}</td>
                <td className="py-1.5 text-right">{inr(s.grand_total)}</td>
              </tr>
            ))}
            {!summary?.recent_sales?.length && (
              <tr><td colSpan={3} className="py-4 text-center text-ink-soft">No sales yet</td></tr>
            )}
          </tbody>
        </table>
      </Card>
    </div>
  );
}
