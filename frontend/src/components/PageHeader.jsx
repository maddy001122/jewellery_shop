export function PageHeader({ icon: Icon, title, subtitle, actions, badge }) {
  return (
    <div className="flex flex-col gap-3 rounded-2xl border border-border/80 bg-surface px-5 py-4 shadow-card sm:flex-row sm:items-center sm:justify-between">
      <div className="flex items-center gap-3.5">
        {Icon && (
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gold/12 text-gold-dark ring-1 ring-gold/25">
            <Icon size={20} />
          </div>
        )}
        <div>
          <div className="flex items-center gap-2">
            <h1 className="font-display text-xl font-semibold tracking-tight text-ink">{title}</h1>
            {badge}
          </div>
          {subtitle && <p className="mt-0.5 text-xs text-ink-soft">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}
