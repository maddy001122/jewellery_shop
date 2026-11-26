import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { cashSessionApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { useToast } from '../components/Toast.jsx';

const inr = (n) => `₹${Number(n || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

export default function CashSession() {
  const toast = useToast();
  const qc = useQueryClient();
  const [opening, setOpening] = useState(0);
  const [actual, setActual] = useState('');
  const [reason, setReason] = useState('');

  const { data: session } = useQuery({ queryKey: ['cash-session'], queryFn: () => cashSessionApi.current({}) });

  const expected = (session?.movements || []).reduce((s, m) => s + Number(m.amount), 0);

  const open = async () => {
    try {
      await cashSessionApi.open({ opening_balance: opening });
      toast('Cash session opened for today');
      qc.invalidateQueries({ queryKey: ['cash-session'] });
    } catch (e) {
      toast(e.response?.data?.error || 'Failed to open session', 'error');
    }
  };

  const close = async () => {
    try {
      const res = await cashSessionApi.close(session.id, { actual_balance: actual, variance_reason: reason });
      toast(`Session closed — variance ${inr(res.variance)}`);
      qc.invalidateQueries({ queryKey: ['cash-session'] });
    } catch (e) {
      toast(e.response?.data?.error || 'Failed to close', 'error');
    }
  };

  if (!session) {
    return (
      <Card title="Open Today's Cash Session">
        <div className="flex items-end gap-3">
          <div>
            <label className="text-sm font-medium">Opening Balance</label>
            <input type="number" value={opening} onChange={(e) => setOpening(e.target.value)} className="mt-1 w-40 rounded-lg border border-border px-3 py-2 text-sm" />
          </div>
          <Button onClick={open}>Open Session</Button>
        </div>
      </Card>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <Card title={`Cash Session — ${session.session_date}`}>
        <div className="mb-3 flex items-center gap-3">
          <Badge variant={session.status === 'open' ? 'success' : 'neutral'}>{session.status}</Badge>
          <span className="text-sm text-ink-soft">Opening: {inr(session.opening_balance)}</span>
        </div>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">Type</th><th className="pb-2 text-right">Amount</th></tr></thead>
          <tbody>
            {session.movements?.map((m) => (
              <tr key={m.id} className="border-t border-border"><td className="py-1.5">{m.movement_type}</td><td className="py-1.5 text-right">{inr(m.amount)}</td></tr>
            ))}
          </tbody>
        </table>
        <div className="mt-2 flex justify-between border-t border-border pt-2 font-semibold"><span>Expected Balance</span><span>{inr(expected)}</span></div>
      </Card>

      {session.status === 'open' && (
        <Card title="Day Closing">
          <div className="grid grid-cols-2 gap-3">
            <div><label className="text-sm font-medium">Actual Counted Balance</label>
              <input type="number" value={actual} onChange={(e) => setActual(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
            <div><label className="text-sm font-medium">Variance Reason (if any)</label>
              <input value={reason} onChange={(e) => setReason(e.target.value)} className="mt-1 w-full rounded-lg border border-border px-3 py-2 text-sm" /></div>
          </div>
          {actual !== '' && (
            <div className="mt-2 text-sm">
              Variance: <Badge variant={Number(actual) - expected === 0 ? 'success' : Number(actual) - expected > 0 ? 'info' : 'danger'}>
                {inr(Number(actual) - expected)}
              </Badge>
            </div>
          )}
          <Button className="mt-3" variant="danger" onClick={close} disabled={actual === ''}>Close Day</Button>
        </Card>
      )}

      {session.status === 'closed' && (
        <Card title="Closed">
          <div className="grid grid-cols-3 gap-3 text-sm">
            <div>Expected: <strong>{inr(session.expected_balance)}</strong></div>
            <div>Actual: <strong>{inr(session.actual_balance)}</strong></div>
            <div>Variance: <strong>{inr(session.variance)}</strong></div>
          </div>
        </Card>
      )}
    </div>
  );
}
