export function Card({ title, subtitle, icon: Icon, actions, children, className = '', noPadding = false }) {
  return (
    <div className={`rounded-2xl border border-border/80 bg-surface shadow-card ${className}`}>
      {(title || actions) && (
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border/70 px-5 py-3.5">
          <div className="flex items-center gap-2.5">
            {Icon && (
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-gold/10 text-gold-dark">
                <Icon size={16} />
              </div>
            )}
            <div>
              {title && <h3 className="text-sm font-semibold tracking-tight text-ink">{title}</h3>}
              {subtitle && <p className="text-xs text-ink-soft">{subtitle}</p>}
            </div>
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </div>
      )}
      <div className={noPadding ? '' : 'p-5'}>{children}</div>
    </div>
  );
}
