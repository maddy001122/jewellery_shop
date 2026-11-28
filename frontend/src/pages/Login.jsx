import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Eye, EyeOff, Sun, Moon, Languages, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext.jsx';
import { useI18n } from '../context/I18nContext.jsx';
import { useTheme } from '../context/ThemeContext.jsx';
import { Button } from '../components/Button.jsx';
import { SLJLogo } from '../components/SLJLogo.jsx';
import { getErrorMessage } from '../utils/format.js';

export default function Login() {
  const { login } = useAuth();
  const { t, language, setLang } = useI18n();
  const { theme, toggleTheme } = useTheme();
  const navigate = useNavigate();
  const [email, setEmail] = useState('admin@jewellerypos.local');
  const [password, setPassword] = useState('');
  const [showPwd, setShowPwd] = useState(false);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      await login(email, password);
      navigate('/');
    } catch (err) {
      setError(getErrorMessage(err, 'Invalid email or password'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="relative flex min-h-screen items-center justify-center overflow-hidden bg-surface-alt px-4 py-10">
      <div className="pointer-events-none absolute -top-40 left-1/2 h-[440px] w-[440px] -translate-x-1/2 rounded-full bg-gold/12 blur-3xl" />

      {/* Standalone Peacock Feathers framing Left & Right sides */}
      <img
        src="/peacock-feather.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed left-2 top-1/2 z-0 hidden h-[250px] w-[250px] -translate-y-1/2 -rotate-12 select-none object-contain opacity-80 mix-blend-multiply md:block xl:left-8 xl:h-[340px] xl:w-[340px]"
      />
      <img
        src="/peacock-feather.jpg"
        alt=""
        aria-hidden="true"
        className="pointer-events-none fixed right-2 top-1/2 z-0 hidden h-[250px] w-[250px] -translate-y-1/2 rotate-12 -scale-x-100 select-none object-contain opacity-80 mix-blend-multiply md:block xl:right-8 xl:h-[340px] xl:w-[340px]"
      />

      <div className="absolute right-4 top-4 z-10 flex items-center gap-2">
        <button
          type="button"
          onClick={() => setLang(language === 'en' ? 'ta' : 'en')}
          className="flex h-9 items-center gap-1.5 rounded-xl border border-border bg-surface px-3 text-xs font-medium text-ink-soft hover:text-ink"
        >
          <Languages size={14} /> {language === 'en' ? 'EN' : 'தமிழ்'}
        </button>
        <button
          type="button"
          onClick={toggleTheme}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-border bg-surface text-ink-soft hover:text-ink"
        >
          {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
        </button>
      </div>

      <div className="relative grid w-full max-w-3xl overflow-hidden rounded-2xl border border-border/80 bg-surface shadow-elevated md:grid-cols-12">
        {/* Left Auspicious Showroom Showcase: SLJ Logo + Amman Image */}
        <div className="relative flex flex-col items-center justify-between overflow-hidden bg-gradient-to-b from-[#0F2140] via-[#183666] to-[#102548] p-6 text-center text-white md:col-span-5">
          <div className="pointer-events-none absolute -left-10 -top-10 h-36 w-36 rounded-full bg-sky-400/15 blur-2xl" />
          <div className="relative z-10 flex w-full flex-col items-center">
            <SLJLogo variant="badge" className="h-16 w-28" />
            <h2 className="mt-1 font-serif text-base font-extrabold uppercase tracking-[0.08em] text-white">
              SRI SUBBULAKSHMI
            </h2>
            <div className="text-[10px] font-semibold tracking-[0.3em] text-sky-200">JEWELLERY</div>
          </div>

          <div className="relative z-10 my-4 overflow-hidden rounded-2xl border-2 border-[#C6923A] bg-white/10 p-1 shadow-lg">
            <img
              src="/uploads/amman.jpg"
              alt="ஸ்ரீ சுபலக்ஷ்மி அம்மன்"
              className="h-44 w-44 rounded-xl object-cover object-center"
            />
          </div>

          <div className="relative z-10 space-y-0.5 text-[10.5px] leading-snug text-sky-100/90">
            <p className="font-medium">14-7-46/க.எண்-10, அதிபன் காம்ப்ளக்ஸ்,</p>
            <p>IOB பேங்க் எதிரில், சுரண்டை - 627 859</p>
            <p className="pt-1 font-mono text-[10px] text-amber-200">GSTIN: 33CXUPS2161P2ZL · Cell: 98422 52283</p>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="flex flex-col justify-center md:col-span-7">
          <div className="h-1.5 w-full bg-gradient-to-r from-gold-dark via-gold to-gold-dark md:hidden" />
          <form onSubmit={submit} className="p-7 sm:p-8">
            <div className="mb-6 flex items-center gap-3">
              <div className="flex h-11 w-14 items-center justify-center rounded-xl bg-gradient-to-br from-[#234882] to-[#0F2342] p-1 text-white shadow-sm">
                <SLJLogo variant="badge" className="h-full w-full" />
              </div>
              <div>
                <h1 className="font-display text-xl font-bold tracking-tight text-ink">Showroom Sign In</h1>
                <p className="text-xs text-ink-soft">916 BIS Hallmarked Retail &amp; Bullion Suite</p>
              </div>
            </div>

            {error && (
              <div className="mb-4 rounded-xl border border-danger/30 bg-danger/10 px-3.5 py-2.5 text-xs font-medium text-danger">
                {error}
              </div>
            )}

            <div className="space-y-4">
              <div>
                <label className="form-label">{t('email')}</label>
                <input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="staff@jewellerypos.local"
                  className="form-input"
                  required
                />
              </div>

              <div>
                <label className="form-label">{t('password')}</label>
                <div className="relative">
                  <input
                    type={showPwd ? 'text' : 'password'}
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="form-input pr-10"
                    required
                  />
                  <button
                    type="button"
                    onClick={() => setShowPwd((v) => !v)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-lg p-1 text-ink-soft hover:text-ink"
                    aria-label="Toggle password visibility"
                  >
                    {showPwd ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                </div>
              </div>
            </div>

            <Button type="submit" size="lg" className="mt-6 w-full" loading={loading}>
              {t('login')}
            </Button>

            <div className="mt-5 flex items-center justify-center gap-1.5 text-[11px] text-ink-soft">
              <ShieldCheck size={13} className="text-gold-dark" />
              <span>Protected JWT Session · Branch-Isolated Ledger</span>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
}
