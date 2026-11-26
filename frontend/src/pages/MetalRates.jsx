import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { RefreshCw } from 'lucide-react';
import { metalRatesApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';

export default function MetalRates() {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [editing, setEditing] = useState(null);
  const [manualValue, setManualValue] = useState('');
  const [refreshing, setRefreshing] = useState(false);

  const { data: rates } = useQuery({ queryKey: ['metal-rates'], queryFn: metalRatesApi.list });

  const refresh = async () => {
    setRefreshing(true);
    try {
      const res = await metalRatesApi.refresh(true);
      if (res.fetch_failed) toast('Bullion API unreachable — kept last known rates.', 'warning');
      else toast(res.cached ? 'Already fresh (cached).' : 'Rates refreshed from the live API.');
      qc.invalidateQueries({ queryKey: ['metal-rates'] });
    } catch (e) {
      toast(e.response?.data?.error || 'Refresh failed', 'error');
    } finally {
      setRefreshing(false);
    }
  };

  const saveManual = async (purityId) => {
    try {
      await metalRatesApi.setManual(purityId, parseFloat(manualValue));
      toast('Manual rate saved');
      setEditing(null);
      qc.invalidateQueries({ queryKey: ['metal-rates'] });
    } catch (e) {
      toast(e.response?.data?.error || 'Failed to save', 'error');
    }
  };

  const toggleMode = async (purityId, mode) => {
    await metalRatesApi.setMode(purityId, mode);
    qc.invalidateQueries({ queryKey: ['metal-rates'] });
  };

  return (
    <Card
      title="Gold & Silver Live Rate Management"
      actions={can('rates.refresh') && (
        <Button size="sm" variant="secondary" icon={<RefreshCw size={14} />} loading={refreshing} onClick={refresh}>
          Refresh Rate
        </Button>
      )}
    >
      <table className="w-full text-sm">
        <thead>
          <tr className="text-left text-ink-soft">
            <th className="pb-2">Metal / Purity</th>
            <th className="pb-2">Mode</th>
            <th className="pb-2 text-right">Current Rate (₹/g)</th>
            <th className="pb-2">Last API Fetch</th>
            <th className="pb-2 text-right">Actions</th>
          </tr>
        </thead>
        <tbody>
          {rates?.map((r) => (
            <tr key={r.id} className="border-t border-border">
              <td className="py-2">{r.metal_name} — {r.karat_label}</td>
              <td className="py-2">
                <Badge variant={r.mode === 'api' ? 'info' : 'warning'}>{r.mode}</Badge>
              </td>
              <td className="py-2 text-right font-medium">
                {editing === r.id ? (
                  <div className="flex justify-end gap-1">
                    <input
                      autoFocus
                      type="number"
                      step="0.0001"
                      value={manualValue}
                      onChange={(e) => setManualValue(e.target.value)}
                      className="w-28 rounded-lg border border-border px-2 py-1 text-right text-sm"
                    />
                  </div>
                ) : (
                  Number(r.current_rate_per_gram) > 0 ? `₹${Number(r.current_rate_per_gram).toFixed(2)}` : <span className="text-danger">Not set</span>
                )}
              </td>
              <td className="py-2 text-xs text-ink-soft">{r.last_api_fetched_at || '—'}</td>
              <td className="py-2 text-right">
                {can('rates.manual_override') && (
                  editing === r.id ? (
                    <div className="flex justify-end gap-1">
                      <Button size="sm" onClick={() => saveManual(r.purity_id)}>Save</Button>
                      <Button size="sm" variant="secondary" onClick={() => setEditing(null)}>Cancel</Button>
                    </div>
                  ) : (
                    <div className="flex justify-end gap-1">
                      <Button size="sm" variant="secondary" onClick={() => { setEditing(r.id); setManualValue(r.current_rate_per_gram); }}>
                        Set Manual
                      </Button>
                      {r.mode === 'manual' && (
                        <Button size="sm" variant="ghost" onClick={() => toggleMode(r.purity_id, 'api')}>Use API</Button>
                      )}
                    </div>
                  )
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-xs text-ink-soft">
        Rates marked "derived" in history are computed from a purity the live API returns directly for the same metal
        (via an explicit fineness ratio) — never from a karat-specific rate applied twice. A rate change never alters
        any invoice already completed; each invoice stores the rate it used permanently.
      </p>
    </Card>
  );
}
