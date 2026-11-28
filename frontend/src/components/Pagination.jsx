import { ChevronLeft, ChevronRight } from 'lucide-react';

export function Pagination({ page, totalPages, total, limit = 10, onPageChange }) {
  const showPages = totalPages && totalPages > 1;
  const hasTotal = typeof total === 'number' && total > 0;
  if (!showPages && !hasTotal) return null;

  const start = hasTotal ? (page - 1) * limit + 1 : 0;
  const end = hasTotal ? Math.min(total, page * limit) : 0;

  const pages = showPages
    ? Array.from({ length: totalPages }, (_, i) => i + 1).filter(
        (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1
      )
    : [];

  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs font-medium">
      {hasTotal ? (
        <span className="text-ink-soft">
          Showing <strong className="font-mono text-ink">{start}–{end}</strong> of{' '}
          <strong className="font-mono text-ink">{total}</strong>
        </span>
      ) : (
        <span />
      )}
      {showPages && (
        <div className="flex items-center gap-1">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-ink-soft hover:bg-surface-alt disabled:opacity-40"
            aria-label="Previous page"
          >
            <ChevronLeft size={14} />
          </button>
          {pages.map((p, i) => (
            <span key={p} className="flex items-center gap-1">
              {i > 0 && pages[i - 1] !== p - 1 && <span className="px-1 text-ink-soft">…</span>}
              <button
                type="button"
                onClick={() => onPageChange(p)}
                className={`h-8 min-w-[2rem] rounded-lg px-2 transition-colors ${
                  p === page ? 'bg-gold text-white shadow-sm' : 'text-ink-soft hover:bg-surface-alt hover:text-ink'
                }`}
              >
                {p}
              </button>
            </span>
          ))}
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="flex h-8 w-8 items-center justify-center rounded-lg border border-border text-ink-soft hover:bg-surface-alt disabled:opacity-40"
            aria-label="Next page"
          >
            <ChevronRight size={14} />
          </button>
        </div>
      )}
    </div>
  );
}
