const variants = {
  success: 'bg-success/12 text-success ring-1 ring-success/20',
  danger: 'bg-danger/12 text-danger ring-1 ring-danger/20',
  warning: 'bg-warning/12 text-warning ring-1 ring-warning/20',
  info: 'bg-info/12 text-info ring-1 ring-info/20',
  gold: 'bg-gold/15 text-gold-dark ring-1 ring-gold/25',
  neutral: 'bg-border/50 text-ink-soft ring-1 ring-border',
};

export function Badge({ variant = 'neutral', className = '', children }) {
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium capitalize ${variants[variant] || variants.neutral} ${className}`}
    >
      {children}
    </span>
  );
}
