import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus } from 'lucide-react';
import { stockVerificationApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';

const STATUS_VARIANT = { draft: 'info', submitted: 'warning', approved: 'success', rejected: 'danger' };
const RESULT_VARIANT = { found: 'success', missing: 'danger', extra: 'warning' };

function SessionDetail({ sessionId, onClose }) {
  const { can } = useAuth();
  const toast = useToast();
  const qc = useQueryClient();
  const [barcode, setBarcode] = useState('');
  const [countedWeight, setCountedWeight] = useState('');
  const [rejectNotes, setRejectNotes] = useState('');
  const [scanning, setScanning] = useState(false);

  const { data: session, refetch } = useQuery({ queryKey: ['stock-verification', sessionId], queryFn: () => stockVerificationApi.get(sessionId) });

  const refresh = () => { refetch(); qc.invalidateQueries({ queryKey: ['stock-verifications'] }); qc.invalidateQueries({ queryKey: ['pieces'] }); };

  const scan = async (e) => {
    e.preventDefault();
    setScanning(true);
    try {
      const res = await stockVerificationApi.scan(sessionId, { barcode, counted_weight: countedWeight || null });
      toast(res.result === 'found' ? `Found — variance ${res.variance_weight}g` : `Recorded as unrecognized item`);
      setBarcode(''); setCountedWeight('');
      refresh();
    } catch (err) {
      toast(err.response?.data?.error || 'Scan failed', 'error');
    } finally { setScanning(false); }
  };

  const submit = async () => {
    try {
      await stockVerificationApi.submit(sessionId);
      toast('Submitted — unscanned in-stock pieces marked missing');
      refresh();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to submit', 'error');
    }
  };

  const approve = async () => {
    try {
      await stockVerificationApi.approve(sessionId);
      toast('Approved — stock adjustments applied');
      refresh();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to approve', 'error');
    }
  };

  const reject = async () => {
    try {
      await stockVerificationApi.reject(sessionId, { notes: rejectNotes });
      toast('Session rejected — no stock changes applied');
      refresh();
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to reject', 'error');
    }
  };

  if (!session) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/40 p-4">
      <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-xl bg-surface p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="font-semibold">Verification Session — {session.session_date}</h3>
          <Badge variant={STATUS_VARIANT[session.status]}>{session.status}</Badge>
        </div>

        {session.status === 'draft' && (
          <form onSubmit={scan} className="mb-4 flex gap-2">
            <input autoFocus placeholder="Scan barcode…" value={barcode} onChange={(e) => setBarcode(e.target.value)} className="flex-1 rounded-lg border border-border px-3 py-2 text-sm" />
            <input placeholder="Counted wt (g)" type="number" step="0.001" value={countedWeight} onChange={(e) => setCountedWeight(e.target.value)} className="w-32 rounded-lg border border-border px-3 py-2 text-sm" />
            <Button type="submit" loading={scanning}>Scan</Button>
          </form>
        )}

        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">Item</th><th className="pb-2 text-right">Expected</th><th className="pb-2 text-right">Counted</th><th className="pb-2 text-right">Variance</th><th className="pb-2">Result</th></tr></thead>
          <tbody>
            {session.lines?.map((l) => (
              <tr key={l.id} className="border-t border-border">
                <td className="py-1.5">{l.item_name ? `${l.item_name} (${l.barcode})` : (l.remarks || '—')}</td>
                <td className="py-1.5 text-right">{l.expected_weight ? Number(l.expected_weight).toFixed(3) : '—'}</td>
                <td className="py-1.5 text-right">{l.counted_weight ? Number(l.counted_weight).toFixed(3) : '—'}</td>
                <td className="py-1.5 text-right">{Number(l.variance_weight).toFixed(3)}</td>
                <td className="py-1.5"><Badge variant={RESULT_VARIANT[l.counted_result]}>{l.counted_result}</Badge></td>
              </tr>
            ))}
            {!session.lines?.length && <tr><td colSpan={5} className="py-4 text-center text-ink-soft">No pieces scanned yet</td></tr>}
          </tbody>
        </table>

        {session.adjustments?.length > 0 && (
          <div className="mt-4">
            <div className="mb-1 text-xs font-semibold uppercase text-ink-soft">Stock Adjustments Applied</div>
            {session.adjustments.map((a) => (
              <div key={a.id} className="flex justify-between text-sm"><span>{a.adjustment_type}</span><span>{Number(a.weight_change).toFixed(3)}g</span></div>
            ))}
          </div>
        )}

        <div className="mt-5 flex justify-between gap-2">
          <Button variant="secondary" onClick={onClose}>Close</Button>
          <div className="flex gap-2">
            {session.status === 'draft' && can('inventory.manage_verification') && (
              <Button onClick={submit}>Submit for Approval</Button>
            )}
            {session.status === 'submitted' && can('inventory.approve_adjustment') && (
              <>
                <input placeholder="Rejection note (optional)" value={rejectNotes} onChange={(e) => setRejectNotes(e.target.value)} className="rounded-lg border border-border px-2 py-1.5 text-sm" />
                <Button variant="danger" onClick={reject}>Reject</Button>
                <Button onClick={approve}>Approve & Apply</Button>
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

export default function StockVerification() {
  const toast = useToast();
  const qc = useQueryClient();
  const [openId, setOpenId] = useState(null);
  const { data: sessions } = useQuery({ queryKey: ['stock-verifications'], queryFn: () => stockVerificationApi.list({}) });

  const startSession = async () => {
    try {
      const res = await stockVerificationApi.create({ notes: '' });
      toast('Verification session started');
      qc.invalidateQueries({ queryKey: ['stock-verifications'] });
      setOpenId(res.id);
    } catch (err) {
      toast(err.response?.data?.error || 'Failed to start session', 'error');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex justify-end"><Button icon={<Plus size={16} />} onClick={startSession}>Start Verification Session</Button></div>
      <Card title="Physical Stock Verification Sessions">
        <p className="mb-3 text-xs text-ink-soft">
          Scan every piece found in the showcase during a session. On submit, any in-stock piece never scanned is marked missing.
          Nothing changes in actual stock until an authorized user approves the session.
        </p>
        <table className="w-full text-sm">
          <thead><tr className="text-left text-ink-soft"><th className="pb-2">Date</th><th className="pb-2 text-right">Lines</th><th className="pb-2">Status</th><th className="pb-2 text-right">Actions</th></tr></thead>
          <tbody>
            {sessions?.map((s) => (
              <tr key={s.id} className="border-t border-border">
                <td className="py-2">{s.session_date}</td>
                <td className="py-2 text-right">{s.line_count}</td>
                <td className="py-2"><Badge variant={STATUS_VARIANT[s.status]}>{s.status}</Badge></td>
                <td className="py-2 text-right"><Button size="sm" variant="secondary" onClick={() => setOpenId(s.id)}>Open</Button></td>
              </tr>
            ))}
            {!sessions?.length && <tr><td colSpan={4} className="py-6 text-center text-ink-soft">No verification sessions yet</td></tr>}
          </tbody>
        </table>
      </Card>

      {openId && <SessionDetail sessionId={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}
