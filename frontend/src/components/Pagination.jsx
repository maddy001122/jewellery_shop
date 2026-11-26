export function Pagination({ page, totalPages, onPageChange }) {
  if (totalPages <= 1) return null;
  const pages = Array.from({ length: totalPages }, (_, i) => i + 1).filter(
    (p) => p === 1 || p === totalPages || Math.abs(p - page) <= 1
  );
  return (
    <div className="flex items-center gap-1 text-sm">
      {pages.map((p, i) => (
        <span key={p} className="flex items-center gap-1">
          {i > 0 && pages[i - 1] !== p - 1 && <span className="px-1 text-ink-soft">…</span>}
          <button
            onClick={() => onPageChange(p)}
            className={`h-8 w-8 rounded-lg ${p === page ? 'bg-gold text-white' : 'hover:bg-surface-alt'}`}
          >
            {p}
          </button>
        </span>
      ))}
    </div>
  );
}
