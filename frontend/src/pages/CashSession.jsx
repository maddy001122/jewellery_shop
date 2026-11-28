import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Wallet, Lock, Unlock } from 'lucide-react';
import { cashSessionApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { getErrorMessage, inr, toArray } from '../utils/format.js';

export default function CashSession() {
  const toast = useToast();
  const qc = useQueryClient();
  const [opening, setOpening] = useState('0');
  const [actual, setActual] = useState('');
  const [reason, setReason] = useState('');
  const [busy, setBusy] = useState(false);

  const sessionQ = useQuery({ queryKey: ['cash-session'], queryFn: () => cashSessionApi.current({}) });
  const session = sessionQ.data;
  const movements = toArray(session?.movements);
  const expected = movements.reduce((s, m) => s + Number(m.amount), 0);

  const open = async (e) => {
    e?.preventDefault();
    setBusy(true);
    try {
      await cashSessionApi.open({ opening_balance: Number(opening) || 0 });
      toast('Cash session opened for today');
      qc.invalidateQueries({ queryKey: ['cash-session'] });
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to open session'), 'error');
    } finally {
      setBusy(false);
    }
  };

  const close = async () => {
    setBusy(true);
    try {
      const res = await cashSessionApi.close(session.id, { actual_balance: Number(actual), variance_reason: reason });
      toast(`Session closed — variance ${inr(res.variance)}`);
      qc.invalidateQueries({ queryKey: ['cash-session'] });
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to close session'), 'error');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHeader
        icon={Wallet}
        title="Cash Drawer & Day Closing"
        subtitle="Track opening float, cash sales movements & end-of-day variance reconciliation"
        badge={session && <Badge variant={session.status === 'open' ? 'success' : 'neutral'}>{session.status}</Badge>}
      />

      {sessionQ.isError && <ErrorBanner error={sessionQ.error} onRetry={sessionQ.refetch} />}

      {sessionQ.isLoading ? (
        <LoadingBlock label="Checking today's cash session…" />
      ) : !session ? (
        <Card title="Open Today's Cash Session" icon={Unlock}>
          <form onSubmit={open} className="flex flex-wrap items-end gap-3">
            <div>
              <label className="form-label">Opening Cash Float ₹</label>
              <input
                type="number"
                step="0.01"
                min="0"
                value={opening}
                onChange={(e) => setOpening(e.target.value)}
                className="form-input w-48 font-mono"
              />
            </div>
            <Button type="submit" loading={busy} icon={<Unlock size={15} />}>Open Session</Button>
          </form>
        </Card>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
              <div className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Opening Balance</div>
              <div className="mt-1 font-mono text-xl font-bold text-ink">{inr(session.opening_balance)}</div>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
              <div className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Expected Drawer Balance</div>
              <div className="mt-1 font-mono text-xl font-bold text-gold-dark">{inr(expected)}</div>
            </div>
            <div className="rounded-2xl border border-border bg-surface p-4 shadow-card">
              <div className="text-xs font-semibold uppercase tracking-wider text-ink-soft">Session Date</div>
              <div className="mt-1 flex items-center gap-2 font-mono text-xl font-bold text-ink">
                {session.session_date}
              </div>
            </div>
          </div>

          <Card title="Cash Movements">
            {movements.length === 0 ? (
              <EmptyState icon={Wallet} title="No cash movements recorded yet" />
            ) : (
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Movement Type</th>
                      <th>Reference</th>
                      <th className="text-right">Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {movements.map((m) => (
                      <tr key={m.id}>
                        <td className="font-medium capitalize">{String(m.movement_type || '').replace(/_/g, ' ')}</td>
                        <td className="font-mono text-xs text-ink-soft">
                          {m.reference_table ? `${m.reference_table}#${m.reference_id}` : 'Opening Float'}
                        </td>
                        <td className="text-right font-mono font-semibold">{inr(m.amount)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </Card>

          {session.status === 'open' ? (
            <Card title="Day Closing Reconciliation" icon={Lock}>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="form-label">Actual Counted Cash ₹ *</label>
                  <input
                    type="number"
                    step="0.01"
                    value={actual}
                    onChange={(e) => setActual(e.target.value)}
                    className="form-input font-mono"
                    placeholder="Enter counted drawer total"
                  />
                </div>
                <div>
                  <label className="form-label">Variance Reason (if any)</label>
                  <input value={reason} onChange={(e) => setReason(e.target.value)} className="form-input" placeholder="Optional note" />
                </div>
              </div>
              {actual !== '' && (
                <div className="mt-3 flex items-center gap-2 text-sm">
                  <span className="text-ink-soft">Calculated Variance:</span>
                  <Badge variant={Number(actual) - expected === 0 ? 'success' : Number(actual) - expected > 0 ? 'info' : 'danger'}>
                    {inr(Number(actual) - expected)}
                  </Badge>
                </div>
              )}
              <Button className="mt-4" variant="danger" loading={busy} onClick={close} disabled={actual === ''} icon={<Lock size={15} />}>
                Close Day Session
              </Button>
            </Card>
          ) : (
            <Card title="Closed Session Summary" icon={Lock}>
              <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-3">
                <div className="rounded-xl bg-surface-alt p-3">
                  <div className="text-xs text-ink-soft">Expected</div>
                  <div className="mt-1 font-mono font-bold">{inr(session.expected_balance)}</div>
                </div>
                <div className="rounded-xl bg-surface-alt p-3">
                  <div className="text-xs text-ink-soft">Actual Counted</div>
                  <div className="mt-1 font-mono font-bold">{inr(session.actual_balance)}</div>
                </div>
                <div className="rounded-xl bg-surface-alt p-3">
                  <div className="text-xs text-ink-soft">Variance</div>
                  <div className="mt-1 font-mono font-bold">{inr(session.variance)}</div>
                </div>
              </div>
            </Card>
          )}
        </>
      )}
    </div>
  );
}
