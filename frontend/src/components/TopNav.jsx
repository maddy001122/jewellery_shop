import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { Moon, Sun, Languages, LogOut, Menu, X, ChevronDown } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';

const PRIMARY_NAV_ITEMS = [
  { to: '/', key: 'dashboard' },
  { to: '/pos', key: 'billing' },
  { to: '/items', key: 'items' },
  { to: '/inventory', key: 'inventory' },
  { to: '/metal-rates', key: 'metal_rates' },
  { to: '/customers', key: 'customers' },
  { to: '/purchases', key: 'purchases' },
  { to: '/old-gold-exchange', key: 'old_gold_exchange' },
  { to: '/reports', key: 'reports' },
];

const MORE_NAV_ITEMS = [
  { to: '/suppliers', key: 'suppliers' },
  { to: '/manufacturing', key: 'manufacturing' },
  { to: '/returns', key: 'returns' },
  { to: '/repairs', key: 'repairs' },
  { to: '/cash-session', key: 'cash_session' },
  { to: '/stock-verification', key: 'stock_verification' },
  { to: '/settings', key: 'settings' },
  { to: '/users', key: 'users' },
  { to: '/audit-log', key: 'audit_log' },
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

  const isActive = (to) => (to === '/' ? location.pathname === '/' : location.pathname.startsWith(to));
  const isMoreActive = MORE_NAV_ITEMS.some((item) => isActive(item.to));

  const linkClass = (to) =>
    `whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
      isActive(to) ? 'bg-gold/10 text-gold-dark' : 'text-ink-soft hover:bg-surface-alt hover:text-ink'
    }`;

  return (
    <header className="sticky top-0 z-40 border-b border-border bg-surface">
      <div className="flex h-14 items-center gap-3 px-3 lg:px-5">
        <Link to="/" className="shrink-0 font-display text-lg font-semibold text-gold-dark">
          {t('app_name')}
        </Link>

        <nav className="hidden flex-1 items-center gap-1 lg:flex">
          {PRIMARY_NAV_ITEMS.map((item) => (
            <Link key={item.to} to={item.to} className={linkClass(item.to)}>
              {t(item.key)}
            </Link>
          ))}

          <div className="relative">
            <button
              onClick={() => setMoreOpen((v) => !v)}
              className={`flex items-center gap-1 whitespace-nowrap rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                isMoreActive ? 'bg-gold/10 text-gold-dark' : 'text-ink-soft hover:bg-surface-alt hover:text-ink'
              }`}
            >
              More <ChevronDown size={14} />
            </button>
            {moreOpen && (
              <>
                <div className="fixed inset-0 z-10" onClick={() => setMoreOpen(false)} />
                <div className="absolute left-0 z-20 mt-1 w-56 rounded-xl border border-border bg-surface p-1.5 shadow-lg">
                  {MORE_NAV_ITEMS.map((item) => (
                    <Link key={item.to} to={item.to} onClick={() => setMoreOpen(false)} className={`block ${linkClass(item.to)}`}>
                      {t(item.key)}
                    </Link>
                  ))}
                </div>
              </>
            )}
          </div>
        </nav>

        <div className="ml-auto flex items-center gap-1.5">
          <button
            onClick={() => setLang(language === 'en' ? 'ta' : 'en')}
            className="flex h-9 items-center gap-1 rounded-lg px-2 text-sm text-ink-soft hover:bg-surface-alt"
            title="Switch language"
          >
            <Languages size={16} /> {language === 'en' ? 'EN' : 'TA'}
          </button>
          <button onClick={toggleTheme} className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-surface-alt" title={t(theme === 'dark' ? 'light_mode' : 'dark_mode')}>
            {theme === 'dark' ? <Sun size={18} /> : <Moon size={18} />}
          </button>
          <div className="hidden text-right text-xs leading-tight sm:block">
            <div className="font-medium text-ink">{user?.name}</div>
          </div>
          <button
            onClick={() => { logout(); navigate('/login'); }}
            className="flex h-9 w-9 items-center justify-center rounded-lg text-ink-soft hover:bg-danger/10 hover:text-danger"
            title={t('logout')}
          >
            <LogOut size={18} />
          </button>
          <button className="flex h-9 w-9 items-center justify-center rounded-lg lg:hidden" onClick={() => setMobileOpen((v) => !v)}>
            {mobileOpen ? <X size={20} /> : <Menu size={20} />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav className="flex flex-col gap-1 border-t border-border px-3 py-2 lg:hidden">
          {ALL_NAV_ITEMS.map((item) => (
            <Link
              key={item.to}
              to={item.to}
              onClick={() => setMobileOpen(false)}
              className={`rounded-lg px-3 py-2 text-sm font-medium ${isActive(item.to) ? 'bg-gold/10 text-gold-dark' : 'text-ink-soft hover:bg-surface-alt'}`}
            >
              {t(item.key)}
            </Link>
          ))}
        </nav>
      )}
    </header>
  );
}

export function AppShell({ children }) {
  return (
    <div className="min-h-screen bg-surface-alt">
      <TopNav />
      <main className="mx-auto max-w-[1600px] p-3 lg:p-5">{children}</main>
    </div>
  );
}
