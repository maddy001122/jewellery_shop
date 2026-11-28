import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw, TrendingUp, History, Search } from 'lucide-react';
import { metalRatesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getErrorMessage, inr, toArray } from '../utils/format.js';

export default function MetalRates() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [manualValue, setManualValue] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [historyPage, setHistoryPage] = useState(1);
  const [historySearch, setHistorySearch] = useState('');

  const ratesQ = useQuery({ queryKey: ['metal-rates'], queryFn: metalRatesApi.list });
  const historyQ = useQuery({
    queryKey: ['metal-rate-history', historyPage, historySearch],
    queryFn: () => metalRatesApi.history({ page: historyPage, limit: 10, search: historySearch || undefined }),
  });

  const rates = toArray(ratesQ.data);
  const history = toArray(historyQ.data);

  const refresh = async () => {
    setRefreshing(true);
    try {
      const res = await metalRatesApi.refresh(true);
      if (res.fetch_failed) toast('Bullion API unreachable — kept last known rates.', 'warning');
      else toast(res.cached ? 'Already fresh (cached).' : 'Rates refreshed from the live API.');
      qc.invalidateQueries({ queryKey: ['metal-rates'] });
      qc.invalidateQueries({ queryKey: ['metal-rate-history'] });
    } catch (e) {
      toast(getErrorMessage(e, 'Refresh failed'), 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const saveManual = async (purityId) => {
    const val = parseFloat(manualValue);
    if (!Number.isFinite(val) || val <= 0) {
      toast('Enter a valid rate greater than 0', 'warning');
      return;
    }
    try {
      await metalRatesApi.setManual(purityId, val);
      toast('Manual rate saved');
      setEditing(null);
      qc.invalidateQueries({ queryKey: ['metal-rates'] });
      qc.invalidateQueries({ queryKey: ['metal-rate-history'] });
    } catch (e) {
      toast(getErrorMessage(e, 'Failed to save rate'), 'error');
    }
  };

  const toggleMode = async (purityId, mode) => {
    try {
      await metalRatesApi.setMode(purityId, mode);
      toast(`Switched purity to ${mode.toUpperCase()} mode`);
      qc.invalidateQueries({ queryKey: ['metal-rates'] });
    } catch (e) {
      toast(getErrorMessage(e, 'Failed to switch mode'), 'error');
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        icon={TrendingUp}
        title="Gold & Silver Live Rate Management"
        subtitle="Manage daily bullion rates, API auto-sync & manual showroom overrides"
        actions={
          can('rates.refresh') && (
            <Button size="sm" icon={<RefreshCw size={14} />} loading={refreshing} onClick={refresh}>
              Refresh Live Rates
            </Button>
          )
        }
      />

      {ratesQ.isError && <ErrorBanner error={ratesQ.error} onRetry={ratesQ.refetch} />}

      <Card title="Current Active Rates" subtitle="Rates locked permanently on each completed invoice">
        {ratesQ.isLoading ? (
          <LoadingBlock label="Loading metal rates…" />
        ) : rates.length === 0 ? (
          <EmptyState icon={TrendingUp} title="No rates configured" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Metal / Purity</th>
                  <th>Fineness</th>
                  <th>Mode</th>
                  <th className="text-right">Current Rate (₹/g)</th>
                  <th>Last API Fetch</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rates.map((r) => (
                  <tr key={r.id}>
                    <td className="font-semibold text-ink">{r.metal_name} — {r.karat_label}</td>
                    <td className="font-mono text-xs text-ink-soft">{r.fineness_permille}‰</td>
                    <td>
                      <Badge variant={r.mode === 'api' ? 'info' : 'warning'}>{r.mode}</Badge>
                    </td>
                    <td className="text-right font-mono font-semibold">
                      {editing === r.id ? (
                        <div className="flex justify-end">
                          <input
                            autoFocus
                            type="number"
                            step="0.0001"
                            value={manualValue}
                            onChange={(e) => setManualValue(e.target.value)}
                            onKeyDown={(e) => e.key === 'Enter' && saveManual(r.purity_id)}
                            className="form-input w-32 text-right font-mono"
                          />
                        </div>
                      ) : Number(r.current_rate_per_gram) > 0 ? (
                        <span className="text-gold-dark">{inr(r.current_rate_per_gram)}</span>
                      ) : (
                        <span className="text-xs font-medium text-danger">Not set</span>
                      )}
                    </td>
                    <td className="text-xs text-ink-soft">{r.last_api_fetched_at || '—'}</td>
                    <td className="text-right">
                      {can('rates.manual_override') && (
                        editing === r.id ? (
                          <div className="flex justify-end gap-1.5">
                            <Button size="xs" onClick={() => saveManual(r.purity_id)}>Save</Button>
                            <Button size="xs" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                          </div>
                        ) : (
                          <div className="flex justify-end gap-1.5">
                            <Button
                              size="xs"
                              variant="secondary"
                              onClick={() => {
                                setEditing(r.id);
                                setManualValue(r.current_rate_per_gram);
                              }}
                            >
                              Set Manual
                            </Button>
                            {r.mode === 'manual' && (
                              <Button size="xs" variant="ghost" onClick={() => toggleMode(r.purity_id, 'api')}>
                                Use API
                              </Button>
                            )}
                          </div>
                        )
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-4 rounded-xl bg-surface-alt px-3.5 py-2.5 text-xs text-ink-soft">
          Rates marked &ldquo;derived&rdquo; in history are computed from a purity the live API returns directly for the same metal
          (via fineness ratio) — never from a karat-specific rate applied twice.
        </p>
      </Card>

      <Card title="Recent Rate History" icon={History}>
        <div className="mb-3 max-w-xs relative">
          <Search size={14} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
          <input
            placeholder="Filter by metal, purity, source…"
            value={historySearch}
            onChange={(e) => { setHistorySearch(e.target.value); setHistoryPage(1); }}
            className="form-input pl-8 py-1.5 text-xs"
          />
        </div>
        {historyQ.isLoading ? (
          <LoadingBlock label="Loading rate history…" />
        ) : history.length === 0 ? (
          <EmptyState icon={History} title="No rate changes logged yet" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Date</th>
                  <th>Metal / Purity</th>
                  <th>Source</th>
                  <th className="text-right">Rate (₹/g)</th>
                </tr>
              </thead>
              <tbody>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="text-xs text-ink-soft">{h.rate_date || h.fetched_at}</td>
                    <td className="text-xs font-medium">{h.metal_name ? `${h.metal_name} — ${h.karat_label}` : `Purity #${h.purity_id}`}</td>
                    <td><Badge variant={h.source === 'manual' ? 'warning' : 'info'}>{h.source}</Badge></td>
                    <td className="text-right font-mono font-semibold">{inr(h.rate_per_gram)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4">
          <Pagination page={historyPage} totalPages={historyQ.data?.total_pages || 1} total={historyQ.data?.total} limit={10} onPageChange={setHistoryPage} />
        </div>
      </Card>
    </div>
  );
}
