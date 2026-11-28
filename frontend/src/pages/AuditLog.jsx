import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ScrollText, Eye, Search } from 'lucide-react';
import { auditLogApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Badge } from '../components/Badge.jsx';
import { Button } from '../components/Button.jsx';
import { Modal } from '../components/Modal.jsx';
import { Pagination } from '../components/Pagination.jsx';
import { PageHeader } from '../components/PageHeader.jsx';
import { ErrorBanner, LoadingBlock, EmptyState } from '../components/DataState.jsx';
import { toArray } from '../utils/format.js';

export default function AuditLog() {
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [action, setAction] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [detailRow, setDetailRow] = useState(null);

  const actionsQ = useQuery({ queryKey: ['audit-actions'], queryFn: auditLogApi.actions });
  const logsQ = useQuery({
    queryKey: ['audit-logs', page, search, action, dateFrom, dateTo],
    queryFn: () =>
      auditLogApi.list({
        page,
        limit: 10,
        search: search || undefined,
        action: action || undefined,
        date_from: dateFrom || undefined,
        date_to: dateTo || undefined,
      }),
  });

  const actions = toArray(actionsQ.data);
  const rows = toArray(logsQ.data);

  return (
    <div className="flex flex-col gap-4">
      <PageHeader
        icon={ScrollText}
        title="Security & Audit Trail"
        subtitle="Immutable log of sensitive showroom operations, rate overrides, approvals & cancellations"
      />

      {logsQ.isError && <ErrorBanner error={logsQ.error} onRetry={logsQ.refetch} />}

      <Card>
        <div className="mb-4 flex flex-wrap items-end gap-3">
          <div className="min-w-[200px] flex-1 max-w-xs">
            <label className="form-label">Search</label>
            <div className="relative">
              <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-ink-soft" />
              <input
                placeholder="User, action, entity, details…"
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
                className="form-input pl-9"
              />
            </div>
          </div>
          <div>
            <label className="form-label">Action</label>
            <select value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} className="form-input w-56">
              <option value="">All actions</option>
              {actions.map((a) => <option key={a} value={a}>{a}</option>)}
            </select>
          </div>
          <div>
            <label className="form-label">From</label>
            <input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="form-input w-40" />
          </div>
          <div>
            <label className="form-label">To</label>
            <input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="form-input w-40" />
          </div>
          {(search || action || dateFrom || dateTo) && (
            <Button size="sm" variant="ghost" onClick={() => { setSearch(''); setAction(''); setDateFrom(''); setDateTo(''); setPage(1); }}>
              Reset Filters
            </Button>
          )}
        </div>

        {logsQ.isLoading ? (
          <LoadingBlock label="Loading audit entries…" />
        ) : rows.length === 0 ? (
          <EmptyState icon={ScrollText} title="No audit entries match these filters" />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Timestamp</th>
                  <th>User</th>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Details</th>
                  <th className="text-right">Inspect</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => (
                  <tr key={row.id}>
                    <td className="whitespace-nowrap font-mono text-xs text-ink-soft">{row.created_at}</td>
                    <td className="text-xs font-medium">{row.user_name || '—'}</td>
                    <td><Badge variant="info">{row.action}</Badge></td>
                    <td className="font-mono text-xs text-ink-soft">{row.entity_table ? `${row.entity_table}#${row.entity_id}` : '—'}</td>
                    <td className="max-w-xs truncate font-mono text-xs text-ink-soft">{row.details || '—'}</td>
                    <td className="text-right">
                      <Button size="xs" variant="ghost" icon={<Eye size={13} />} onClick={() => setDetailRow(row)}>
                        View
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        <div className="mt-4">
          <Pagination page={page} totalPages={logsQ.data?.total_pages || 1} total={logsQ.data?.total} limit={10} onPageChange={setPage} />
        </div>
      </Card>

      {detailRow && (
        <Modal
          title={`Audit Event #${detailRow.id}`}
          subtitle={`${detailRow.action} · ${detailRow.created_at}`}
          onClose={() => setDetailRow(null)}
        >
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-2 gap-2 rounded-xl bg-surface-alt p-3">
              <div><span className="text-ink-soft">User:</span> <strong>{detailRow.user_name || '—'}</strong></div>
              <div><span className="text-ink-soft">Entity:</span> <strong className="font-mono">{detailRow.entity_table ? `${detailRow.entity_table}#${detailRow.entity_id}` : '—'}</strong></div>
            </div>
            <div>
              <div className="form-label">Payload Details</div>
              <pre className="max-h-72 overflow-auto rounded-xl border border-border bg-surface-alt p-3 font-mono text-xs text-ink">
                {(() => {
                  try {
                    return JSON.stringify(typeof detailRow.details === 'string' ? JSON.parse(detailRow.details) : detailRow.details, null, 2);
                  } catch {
                    return detailRow.details || '—';
                  }
                })()}
              </pre>
            </div>
          </div>
        </Modal>
      )}
    </div>
  );
}
