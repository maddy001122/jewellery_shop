import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import {
  Moon, Sun, Languages, LogOut, Menu, X, ChevronDown,
  LayoutDashboard, Receipt, FileText, Tags, Boxes, TrendingUp, Users, ShoppingBag,
  Coins, BarChart3, Truck, Hammer, RotateCcw, Wrench, Wallet, ClipboardCheck,
  Settings as SettingsIcon, ShieldCheck, ScrollText, QrCode, Keyboard,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { ErrorBoundary } from './ErrorBoundary.jsx';
import { SLJLogo } from './SLJLogo.jsx';
import { ShortcutsModal } from './ShortcutsModal.jsx';

const PRIMARY_NAV_ITEMS = [
  { to: '/', key: 'dashboard', icon: LayoutDashboard },
  { to: '/pos', key: 'billing', icon: Receipt },
  { to: '/invoices', key: 'invoices', icon: FileText },
  { to: '/items', key: 'items', icon: Tags },
  { to: '/inventory', key: 'inventory', icon: Boxes },
  { to: '/metal-rates', key: 'metal_rates', icon: TrendingUp },
  { to: '/old-gold-exchange', key: 'old_gold_exchange', icon: Coins },
  { to: '/reports', key: 'reports', icon: BarChart3 },
];

const MORE_NAV_ITEMS = [
  { to: '/customers', key: 'customers', icon: Users, desc: 'Customer profiles & dues' },
  { to: '/purchases', key: 'purchases', icon: ShoppingBag, desc: 'Stock purchase & qty' },
  { to: '/suppliers', key: 'suppliers', icon: Truck, desc: 'Vendor & bullion ledger' },
  { to: '/manufacturing', key: 'manufacturing', icon: Hammer, desc: 'Goldsmith orders & wastage' },
  { to: '/barcodes', key: 'barcode_management', icon: QrCode, desc: 'Generate, preview & print labels' },
  { to: '/returns', key: 'returns', icon: RotateCcw, desc: 'Sales & purchase returns' },
  { to: '/repairs', key: 'repairs', icon: Wrench, desc: 'Customer repair jobs' },
  { to: '/cash-session', key: 'cash_session', icon: Wallet, desc: 'Drawer & day closing' },
  { to: '/stock-verification', key: 'stock_verification', icon: ClipboardCheck, desc: 'Physical audit scans' },
  { to: '/settings', key: 'settings', icon: SettingsIcon, desc: 'Shop, GST & billing defaults' },
  { to: '/users', key: 'users', icon: ShieldCheck, desc: 'Staff & role permissions' },
  { to: '/audit-log', key: 'audit_log', icon: ScrollText, desc: 'Security & action trail' },
];

const ALL_NAV_ITEMS = [...PRIMARY_NAV_ITEMS, ...MORE_NAV_ITEMS];

/** The ONE permanent shell — top navigation only, no sidebar (per the project's layout requirement). */
export function TopNav() {
  const { user, logout } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const { language, setLang, t } = useI18n();
  const location = useLocation();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);

  useEffect(() => {
    setMobileOpen(false);
    setMoreOpen(false);
  }, [location.pathname]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === 'Escape') {
        setMoreOpen(false);
        setMobileOpen(false);
        setShortcutsOpen(false);
      } else if (e.key === 'F1' || (e.altKey && e.key.toLowerCase() === 's')) {
        e.preventDefault();
        setShortcutsOpen((v) => !v);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, []);

  const isActive = (to) => (to === '/' ? location.pathname === '/' : location.pathname.startsWith(to));
  const isMoreActive = MORE_NAV_ITEMS.some((item) => isActive(item.to));

  const linkClass = (to) =>
    `inline-flex items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-medium transition-all ${
      isActive(to)
        ? 'bg-gold/15 text-gold-dark ring-1 ring-gold/25 shadow-sm'
        : 'text-ink-soft hover:bg-surface-alt hover:text-ink'
    }`;

  return (
    <header className="sticky top-0 z-40 w-full border-b border-border/80 bg-surface/95 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-[1600px] items-center justify-between gap-2 px-3 py-2 lg:px-5">
        <Link to="/" className="flex shrink-0 items-center gap-2.5 group">
          <div className="flex h-10 w-12 items-center justify-center rounded-xl bg-gradient-to-br from-[#234882] to-[#0F2342] p-1 text-white shadow-sm ring-1 ring-white/15 transition-transform group-hover:scale-105">
            <SLJLogo variant="badge" className="h-full w-full" />
          </div>
          <div className="hidden leading-tight sm:block">
            <div className="font-display text-sm font-bold tracking-tight text-ink">
              {t('app_name')}
            </div>
            <div className="text-[10px] font-semibold uppercase tracking-widest text-gold-dark">
              Jewellery · Surandai
            </div>
          </div>
        </Link>

        {/* IMPORTANT: No overflow-x-auto here so the More dropdown is never clipped, and flex-wrap prevents overflow in Tamil */}
        <nav className="hidden min-w-0 flex-1 flex-wrap items-center justify-center gap-1 px-2 lg:flex">
          {PRIMARY_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link key={item.to} to={item.to} className={linkClass(item.to)}>
                <Icon size={14} className="shrink-0" />
                <span>{t(item.key)}</span>
              </Link>
            );
          })}

          <div className="relative">
            <button
              type="button"
              onClick={() => setMoreOpen((v) => !v)}
              aria-expanded={moreOpen}
              className={`inline-flex items-center gap-1 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-medium transition-all ${
                isMoreActive || moreOpen
                  ? 'bg-gold/15 text-gold-dark ring-1 ring-gold/25'
                  : 'text-ink-soft hover:bg-surface-alt hover:text-ink'
              }`}
            >
              <span>{t('more')}</span>
              <ChevronDown size={13} className={`transition-transform ${moreOpen ? 'rotate-180' : ''}`} />
            </button>
            {moreOpen && (
              <>
                <div className="fixed inset-0 z-40" onClick={() => setMoreOpen(false)} />
                <div className="absolute right-0 top-full z-50 mt-2 grid w-[460px] max-w-[92vw] grid-cols-2 gap-1.5 rounded-2xl border border-border bg-surface p-2.5 shadow-elevated">
                  {MORE_NAV_ITEMS.map((item) => {
                    const Icon = item.icon;
                    const active = isActive(item.to);
                    return (
                      <Link
                        key={item.to}
                        to={item.to}
                        onClick={() => setMoreOpen(false)}
                        className={`flex items-start gap-2.5 rounded-xl p-2.5 transition-colors ${
                          active ? 'bg-gold/12 text-gold-dark' : 'text-ink hover:bg-surface-alt'
                        }`}
                      >
                        <div className={`mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg ${active ? 'bg-gold text-white' : 'bg-surface-alt text-ink-soft'}`}>
                          <Icon size={14} />
                        </div>
                        <div className="min-w-0">
                          <div className="truncate text-xs font-semibold">{t(item.key)}</div>
                          <div className="truncate text-[11px] text-ink-soft">{item.desc}</div>
                        </div>
                      </Link>
                    );
                  })}
                </div>
              </>
            )}
          </div>
        </nav>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShortcutsOpen(true)}
            className="flex h-8 items-center gap-1 rounded-xl border border-border/80 bg-surface-alt/60 px-2 text-xs font-medium text-ink-soft transition-colors hover:border-gold/40 hover:text-ink"
            title="Keyboard Shortcuts (F1)"
          >
            <Keyboard size={14} /> <span className="hidden xl:inline">Shortcuts</span>
          </button>
          <button
            type="button"
            onClick={() => setLang(language === 'en' ? 'ta' : 'en')}
            className="flex h-8 items-center gap-1 rounded-xl border border-border/80 bg-surface-alt/60 px-2 text-xs font-medium text-ink-soft transition-colors hover:border-gold/40 hover:text-ink"
            title="Switch language"
          >
            <Languages size={14} /> <span>{language === 'en' ? 'EN' : 'தமிழ்'}</span>
          </button>
          <button
            type="button"
            onClick={toggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-border/80 bg-surface-alt/60 text-ink-soft transition-colors hover:border-gold/40 hover:text-ink"
            title={t(theme === 'dark' ? 'light_mode' : 'dark_mode')}
          >
            {theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
          </button>

          <div className="hidden items-center gap-2 rounded-xl border border-border/80 bg-surface-alt/60 px-2 py-1 md:flex">
            <div className="flex h-6 w-6 items-center justify-center rounded-full bg-gold/20 text-[11px] font-bold text-gold-dark">
              {(user?.name || 'U').slice(0, 1).toUpperCase()}
            </div>
            <div className="max-w-[96px] truncate text-xs font-semibold text-ink">{user?.name}</div>
          </div>

          <button
            type="button"
            onClick={() => {
              logout();
              navigate('/login');
            }}
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-border/80 text-ink-soft transition-colors hover:border-danger/30 hover:bg-danger/10 hover:text-danger"
            title={t('logout')}
          >
            <LogOut size={15} />
          </button>

          <button
            type="button"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-border/80 text-ink lg:hidden"
            onClick={() => setMobileOpen((v) => !v)}
            aria-label="Toggle navigation"
          >
            {mobileOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav className="grid max-h-[75vh] grid-cols-2 gap-1.5 overflow-y-auto border-t border-border bg-surface p-3 sm:grid-cols-3 lg:hidden">
          {ALL_NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.to}
                to={item.to}
                onClick={() => setMobileOpen(false)}
                className={`flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-medium ${
                  isActive(item.to) ? 'bg-gold/15 text-gold-dark ring-1 ring-gold/25' : 'text-ink-soft hover:bg-surface-alt hover:text-ink'
                }`}
              >
                <Icon size={14} className="shrink-0" />
                <span className="truncate">{t(item.key)}</span>
              </Link>
            );
          })}
        </nav>
      )}
      {shortcutsOpen && (
        <ShortcutsModal
          onClose={() => setShortcutsOpen(false)}
          onGoBilling={() => {
            setShortcutsOpen(false);
            navigate('/pos');
          }}
        />
      )}
    </header>
  );
}

export function AppShell({ children, compact = false }) {
  return (
    <div className="min-h-screen w-full overflow-x-clip bg-surface-alt">
      <TopNav />
      <main className={compact ? 'mx-auto w-full max-w-[1600px] p-2 sm:p-3' : 'mx-auto w-full max-w-[1600px] p-3 sm:p-4 lg:p-6'}>
        <ErrorBoundary>{children}</ErrorBoundary>
      </main>
    </div>
  );
}
