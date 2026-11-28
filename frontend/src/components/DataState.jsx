import { AlertCircle, RefreshCw, Inbox } from 'lucide-react';
import { Button } from './Button.jsx';
import { getErrorMessage } from '../utils/format.js';

export function LoadingBlock({ label = 'Loading data…' }) {
  return (
    <div className="flex flex-col items-center justify-center gap-2.5 py-12 text-ink-soft">
      <div className="h-7 w-7 animate-spin rounded-full border-2 border-gold border-t-transparent" />
      <span className="text-xs font-medium">{label}</span>
    </div>
  );
}

export function ErrorBanner({ error, onRetry, title = 'Unable to load data' }) {
  if (!error) return null;
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-danger/30 bg-danger/5 p-4 text-sm sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-start gap-3">
        <AlertCircle className="mt-0.5 shrink-0 text-danger" size={18} />
        <div>
          <div className="font-semibold text-danger">{title}</div>
          <div className="text-xs text-ink-soft">{getErrorMessage(error)}</div>
        </div>
      </div>
      {onRetry && (
        <Button size="sm" variant="secondary" icon={<RefreshCw size={14} />} onClick={onRetry}>
          Retry
        </Button>
      )}
    </div>
  );
}

export function EmptyState({ icon: Icon = Inbox, title = 'No records yet', description, action }) {
  return (
    <div className="flex flex-col items-center justify-center py-10 text-center">
      <div className="mb-2.5 flex h-11 w-11 items-center justify-center rounded-full bg-surface-alt text-ink-soft">
        <Icon size={20} />
      </div>
      <div className="text-sm font-medium text-ink">{title}</div>
      {description && <p className="mt-0.5 max-w-sm text-xs text-ink-soft">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}
