const variants = {
  primary: 'bg-gold text-white hover:bg-gold-dark',
  secondary: 'bg-surface-alt text-ink border border-border hover:bg-border/40',
  danger: 'bg-danger text-white hover:opacity-90',
  ghost: 'bg-transparent text-ink hover:bg-surface-alt',
};
const sizes = { sm: 'px-2.5 py-1.5 text-sm', md: 'px-4 py-2 text-sm', lg: 'px-5 py-2.5 text-base' };

export function Button({ variant = 'primary', size = 'md', icon, loading, disabled, className = '', children, ...props }) {
  return (
    <button
      disabled={disabled || loading}
      className={`inline-flex items-center justify-center gap-2 rounded-xl font-medium transition-colors disabled:opacity-50 disabled:cursor-not-allowed ${variants[variant]} ${sizes[size]} ${className}`}
      {...props}
    >
      {loading ? <span className="h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : icon}
      {children}
    </button>
  );
}
