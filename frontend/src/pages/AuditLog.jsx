import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { auditLogApi } from '../api/resources.js';
import { Card } from '../components/Card.jsx';
import { Pagination } from '../components/Pagination.jsx';

export default function AuditLog() {
  const [page, setPage] = useState(1);
  const [action, setAction] = useState('');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  const { data: actions } = useQuery({ queryKey: ['audit-actions'], queryFn: auditLogApi.actions });
  const { data } = useQuery({
    queryKey: ['audit-logs', page, action, dateFrom, dateTo],
    queryFn: () => auditLogApi.list({ page, action: action || undefined, date_from: dateFrom || undefined, date_to: dateTo || undefined }),
  });

  return (
    <div className="flex flex-col gap-4">
      <Card>
        <div className="flex flex-wrap items-end gap-2">
          <div><label className="text-xs font-medium text-ink-soft">Action</label>
            <select value={action} onChange={(e) => { setAction(e.target.value); setPage(1); }} className="mt-1 block rounded-lg border border-border px-2 py-1.5 text-sm">
              <option value="">All actions</option>
              {actions?.map((a) => <option key={a} value={a}>{a}</option>)}
            </select></div>
          <div><label className="text-xs font-medium text-ink-soft">From</label>
            <input type="date" value={dateFrom} onChange={(e) => { setDateFrom(e.target.value); setPage(1); }} className="mt-1 block rounded-lg border border-border px-2 py-1.5 text-sm" /></div>
          <div><label className="text-xs font-medium text-ink-soft">To</label>
            <input type="date" value={dateTo} onChange={(e) => { setDateTo(e.target.value); setPage(1); }} className="mt-1 block rounded-lg border border-border px-2 py-1.5 text-sm" /></div>
        </div>
      </Card>

      <Card>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-ink-soft">
              <th className="pb-2">When</th><th className="pb-2">User</th><th className="pb-2">Action</th><th className="pb-2">Entity</th><th className="pb-2">Details</th>
            </tr>
          </thead>
          <tbody>
            {data?.data?.map((row) => (
              <tr key={row.id} className="border-t border-border align-top">
                <td className="py-2 whitespace-nowrap">{row.created_at}</td>
                <td className="py-2">{row.user_name || '—'}</td>
                <td className="py-2 font-mono text-xs">{row.action}</td>
                <td className="py-2 text-xs">{row.entity_table ? `${row.entity_table}#${row.entity_id}` : '—'}</td>
                <td className="py-2 max-w-xs truncate text-xs text-ink-soft" title={row.details}>{row.details}</td>
              </tr>
            ))}
            {!data?.data?.length && <tr><td colSpan={5} className="py-6 text-center text-ink-soft">No audit entries match these filters</td></tr>}
          </tbody>
        </table>
        <div className="mt-3 flex justify-end"><Pagination page={page} totalPages={data?.total_pages || 1} onPageChange={setPage} /></div>
      </Card>
    </div>
  );
}
