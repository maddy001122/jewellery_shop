const variants = {
  primary: 'bg-gradient-to-b from-gold to-gold-dark text-white shadow-sm hover:brightness-105 active:scale-[0.99]',
  secondary: 'bg-surface-alt text-ink border border-border hover:bg-border/50 active:scale-[0.99]',
  danger: 'bg-danger text-white shadow-sm hover:opacity-90 active:scale-[0.99]',
  ghost: 'bg-transparent text-ink-soft hover:bg-surface-alt hover:text-ink',
  outline: 'bg-transparent border border-gold/50 text-gold-dark hover:bg-gold/10',
};
const sizes = {
  xs: 'px-2 py-1 text-xs rounded-lg',
  sm: 'px-3 py-1.5 text-xs rounded-lg',
  md: 'px-4 py-2 text-sm rounded-xl',
  lg: 'px-5 py-2.5 text-sm rounded-xl',
};

export function Button({
  variant = 'primary',
  size = 'md',
  icon,
  loading,
  disabled,
  className = '',
  children,
  ...props
}) {
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 font-medium transition-all focus:outline-none focus:ring-2 focus:ring-gold/30 disabled:cursor-not-allowed disabled:opacity-50 ${variants[variant] || variants.primary} ${sizes[size] || sizes.md} ${className}`}
      {...props}
    >
      {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : icon}
      {children}
    </button>
  );
}
