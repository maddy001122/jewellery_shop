import { useState } from 'react';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Plus, ClipboardCheck, ScanLine, Search } from 'lucide-react';
import { stockVerificationApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Button } from '../components/Button.jsx';
import { Badge } from '../components/Badge.jsx';
import { Modal } from '../components/Modal.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { getErrorMessage, toArray } from '../utils/format.js';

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

  const sessionQ = useQuery({
    queryKey: ['stock-verification', sessionId],
    queryFn: () => stockVerificationApi.get(sessionId),
  });
  const session = sessionQ.data;

  const refresh = () => {
    sessionQ.refetch();
    qc.invalidateQueries({ queryKey: ['stock-verifications'] });
    qc.invalidateQueries({ queryKey: ['pieces'] });
  };

  const scan = async (e) => {
    e.preventDefault();
    if (!barcode.trim()) return;
    setScanning(true);
    try {
      const res = await stockVerificationApi.scan(sessionId, { barcode: barcode.trim(), counted_weight: countedWeight || null });
      toast(res.result === 'found' ? `Found — variance ${res.variance_weight}g` : 'Recorded as unrecognized item');
      setBarcode('');
      setCountedWeight('');
      refresh();
    } catch (err) {
      toast(getErrorMessage(err, 'Scan failed'), 'error');
    } finally {
      setScanning(false);
    }
  };

  const submit = async () => {
    try {
      await stockVerificationApi.submit(sessionId);
      toast('Submitted — unscanned in-stock pieces marked missing');
      refresh();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to submit'), 'error');
    }
  };

  const approve = async () => {
    try {
      await stockVerificationApi.approve(sessionId);
      toast('Approved — stock adjustments applied');
      refresh();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to approve'), 'error');
    }
  };

  const reject = async () => {
    try {
      await stockVerificationApi.reject(sessionId, { notes: rejectNotes });
      toast('Session rejected — no stock changes applied');
      refresh();
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to reject'), 'error');
    }
  };

  return (
    <Modal
      title={session ? `Verification Session — ${session.session_date}` : 'Verification Session'}
      subtitle={session ? `Status: ${session.status}` : undefined}
      onClose={onClose}
      maxWidth="max-w-3xl"
    >
      {sessionQ.isLoading ? (
        <LoadingBlock label="Loading verification details…" />
      ) : sessionQ.isError ? (
        <ErrorBanner error={sessionQ.error} onRetry={sessionQ.refetch} />
      ) : session ? (
        <div className="space-y-4">
          {session.status === 'draft' && (
            <form onSubmit={scan} className="flex flex-wrap gap-2">
              <input
                autoFocus
                placeholder="Scan barcode…"
                value={barcode}
                onChange={(e) => setBarcode(e.target.value)}
                className="form-input flex-1 min-w-[180px]"
              />
              <input
                placeholder="Counted wt (g)"
                type="number"
                step="0.001"
                value={countedWeight}
                onChange={(e) => setCountedWeight(e.target.value)}
                className="form-input w-36 font-mono"
              />
              <Button type="submit" loading={scanning} icon={<ScanLine size={15} />}>Scan</Button>
            </form>
          )}

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Item</th>
                  <th className="text-right">Expected</th>
                  <th className="text-right">Counted</th>
                  <th className="text-right">Variance</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {toArray(session.lines).map((l) => (
                  <tr key={l.id}>
                    <td className="text-xs font-medium">{l.item_name ? `${l.item_name} (${l.barcode})` : (l.remarks || '—')}</td>
                    <td className="text-right font-mono text-xs">{l.expected_weight ? Number(l.expected_weight).toFixed(3) : '—'}</td>
                    <td className="text-right font-mono text-xs">{l.counted_weight ? Number(l.counted_weight).toFixed(3) : '—'}</td>
                    <td className="text-right font-mono text-xs">{Number(l.variance_weight).toFixed(3)}</td>
                    <td><Badge variant={RESULT_VARIANT[l.counted_result] || 'neutral'}>{l.counted_result}</Badge></td>
                  </tr>
                ))}
                {!toArray(session.lines).length && (
                  <tr>
                    <td colSpan={5} className="py-6 text-center text-xs text-ink-soft">No pieces scanned yet</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {toArray(session.adjustments).length > 0 && (
            <div className="rounded-xl border border-border bg-surface-alt/60 p-3">
              <div className="mb-1.5 text-xs font-semibold uppercase tracking-wider text-ink-soft">Stock Adjustments Applied</div>
              {session.adjustments.map((a) => (
                <div key={a.id} className="flex justify-between text-xs">
                  <span>{a.adjustment_type}</span>
                  <span className="font-mono font-semibold">{Number(a.weight_change).toFixed(3)}g</span>
                </div>
              ))}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
            <Button variant="secondary" onClick={onClose}>Close</Button>
            <div className="flex flex-wrap gap-2">
              {session.status === 'draft' && can('inventory.manage_verification') && (
                <Button onClick={submit}>Submit for Approval</Button>
              )}
              {session.status === 'submitted' && can('inventory.approve_adjustment') && (
                <>
                  <input
                    placeholder="Rejection note (optional)"
                    value={rejectNotes}
                    onChange={(e) => setRejectNotes(e.target.value)}
                    className="form-input w-48"
                  />
                  <Button variant="danger" onClick={reject}>Reject</Button>
                  <Button onClick={approve}>Approve & Apply</Button>
                </>
              )}
            </div>
          </div>
        </div>
      ) : null}
    </Modal>
  );
}

export default function StockVerification() {
  const toast = useToast();
  const qc = useQueryClient();
  const [openId, setOpenId] = useState(null);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const sessionsQ = useQuery({
    queryKey: ['stock-verifications', page, search, statusFilter],
    queryFn: () =>
      stockVerificationApi.list({
        page,
        limit: 10,
        search: search || undefined,
        status: statusFilter !== 'all' ? statusFilter : undefined,
      }),
  });
  const sessions = toArray(sessionsQ.data);

  const startSession = async () => {
    try {
      const res = await stockVerificationApi.create({ notes: '' });
      toast('Verification session started');
      qc.invalidateQueries({ queryKey: ['stock-verifications'] });
      setOpenId(res.id);
    } catch (err) {
      toast(getErrorMessage(err, 'Failed to start session'), 'error');
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={ClipboardCheck}
        title="Physical Stock Verification"
        subtitle="Audit showcase pieces by barcode scan; missing pieces require approval before stock adjustment"
        actions={<Button icon={<Plus size={16} />} onClick={startSession}>Start Verification Session</Button>}
      />

      {sessionsQ.isError && <ErrorBanner error={sessionsQ.error} onRetry={sessionsQ.refetch} />}

      <Card title="Audit Sessions">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap gap-1.5">
            {['all', 'draft', 'submitted', 'approved', 'rejected'].map((st) => (
              <Button
                key={st}
                size="sm"
                variant={statusFilter === st ? 'primary' : 'secondary'}
                onClick={() => { setStatusFilter(st); setPage(1); }}
              >
                {st === 'all' ? 'All' : st}
              </Button>
            ))}
          </div>
          <div className="relative w-full sm:w-64">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
            <input
              placeholder="Search date or notes…"
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              className="form-input pl-9"
            />
          </div>
        </div>
        {sessionsQ.isLoading ? (
          <LoadingBlock label="Loading verification sessions…" />
        ) : sessions.length === 0 ? (
          <EmptyState icon={ClipboardCheck} title="No verification sessions yet" description="Start a session to scan and verify physical showcase inventory." />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Session Date</th>
                  <th className="text-right">Scanned Lines</th>
                  <th>Status</th>
                  <th className="text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {sessions.map((s) => (
                  <tr key={s.id}>
                    <td className="font-mono text-xs font-semibold">{s.session_date}</td>
                    <td className="text-right font-mono">{s.line_count}</td>
                    <td><Badge variant={STATUS_VARIANT[s.status] || 'neutral'}>{s.status}</Badge></td>
                    <td className="text-right">
                      <Button size="xs" variant="secondary" onClick={() => setOpenId(s.id)}>Open Session</Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <div className="mt-4">
          <Pagination page={page} totalPages={sessionsQ.data?.total_pages || 1} total={sessionsQ.data?.total} limit={10} onPageChange={setPage} />
        </div>
      </Card>

      {openId && <SessionDetail sessionId={openId} onClose={() => setOpenId(null)} />}
    </div>
  );
}
