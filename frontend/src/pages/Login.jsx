import { tr } from '../i18n/tr';
import { useEffect, useState } from 'react';
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useLanguage } from '../context/LanguageContext';
import { parseError } from '../api/client';
import { authApi } from '../api/services';
import ThemeSelect from '../components/ui/ThemeSelect';
import CarAssembly from '../components/ui/CarAssembly';
import FormField from '../components/ui/FormField';
import { BUSINESS } from '../utils/business';

export default function Login() {
  const { login, isAuthenticated, user } = useAuth();
  const { lang, setLang, t } = useLanguage();
  const navigate = useNavigate();
  const location = useLocation();

  const [form, setForm] = useState({ identifier: '', password: '', workstation: '', remember: false });
  const [errors, setErrors] = useState({});
  const [serverError, setServerError] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [showPw, setShowPw] = useState(false);
  const [workstations, setWorkstations] = useState([]);
  const [wsError, setWsError] = useState(false);

  useEffect(() => {
    authApi.workstations().then((list) => {
      setWorkstations(list);
      setForm((f) => ({ ...f, workstation: f.workstation || list[0]?.id || '' }));
    }).catch(() => setWsError(true));
  }, []);

  if (isAuthenticated) {
    return <Navigate to={user.mustChangePassword ? '/change-password' : location.state?.from || '/dashboard'} replace />;
  }

  const set = (k) => (e) => {
    setForm((f) => ({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value }));
    setErrors((er) => ({ ...er, [k]: undefined }));
  };

  const validate = () => {
    const er = {};
    if (!form.identifier.trim()) er.identifier = tr('Enter your username or email.');
    if (!form.password) er.password = tr('Enter your password.');
    setErrors(er);
    return Object.keys(er).length === 0;
  };

  const onSubmit = async (e) => {
    e.preventDefault();
    setServerError(null);
    if (!validate()) return;
    setSubmitting(true);
    try {
      const u = await login(form);
      navigate(u.mustChangePassword ? '/change-password' : location.state?.from || '/dashboard', { replace: true });
    } catch (err) {
      setServerError(parseError(err).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex min-h-screen flex-col bg-canvas animate-page">
      <main className="flex flex-1 items-center justify-center p-2 sm:p-4 md:p-8">
        <div className="grid w-full max-w-[1160px] overflow-hidden rounded-2xl border border-line bg-panel shadow-modal md:min-h-[620px] md:grid-cols-[6fr_5fr]">
          <section aria-label={tr('Brand')} className="studio login-brand">
            <div className="brand-copy">
              <p className="brand-owner"><span className="racing-mark" aria-hidden="true" />{tr('by {v0}', { v0: BUSINESS.proprietor })}</p>
              <h2>{BUSINESS.name}</h2>
              <p className="text-body-lg text-[#c5d9fa]">{tr(BUSINESS.tagline)}</p>
            </div>
            <CarAssembly />
          </section>

          {/* Login form */}
          <section aria-label={tr('Login')} className="flex flex-col justify-center p-5 sm:p-6 lg:p-10">
            <div className="mb-4 flex flex-wrap items-center justify-end gap-3">
            <ThemeSelect className="w-32" />
            <div role="group" aria-label={tr('Language')} className="flex items-center gap-1 text-label-lg text-muted">
              <button onClick={() => setLang('en')} aria-pressed={lang === 'en'} className={lang === 'en' ? 'font-semibold text-ink' : ''}>English</button>
              <span>/</span>
              <button onClick={() => setLang('ur')} aria-pressed={lang === 'ur'} className={lang === 'ur' ? 'font-semibold text-ink' : ''}>اردو</button>
            </div>
            </div>
            <h1 className="text-headline-lg-mobile text-ink md:text-headline-lg">{t('login.title')}</h1>
            <p className="mt-1 text-body-md text-muted md:text-body-lg">{t('login.subtitle')}</p>

            <form onSubmit={onSubmit} noValidate className="mt-5 space-y-4 md:mt-7 md:space-y-5">
              {serverError && (
                <div role="alert" className="flex items-start gap-2 rounded-lg border border-bad-line bg-bad-bg p-3 text-body-sm text-bad-fg">
                  <span className="material-symbols-outlined icon-fill">error</span><span>{serverError}</span>
                </div>
              )}

              <FormField label={t('login.identifier')} error={errors.identifier} required>
                {(p) => (
                  <div className="relative">
                    <span className="material-symbols-outlined pointer-events-none absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2 text-faint">person</span>
                    <input {...p} className={`input !h-12 !ps-10 ${errors.identifier ? 'input-error' : ''}`} value={form.identifier} onChange={set('identifier')}
                      autoComplete="username" placeholder={tr('Your username')} autoFocus={window.matchMedia?.('(min-width: 768px) and (pointer: fine)').matches} />
                  </div>
                )}
              </FormField>

              <FormField label={t('login.password')} error={errors.password} required
                trailing={<Link to="/forgot-password" className="text-label-md text-primary hover:underline">{t('login.forgot')}</Link>}>
                {(p) => (
                  <div className="relative">
                    <span className="material-symbols-outlined pointer-events-none absolute left-3 rtl:left-auto rtl:right-3 top-1/2 -translate-y-1/2 text-faint">lock</span>
                    <input {...p} type={showPw ? 'text' : 'password'} className={`input !h-12 !ps-10 !pe-11 ${errors.password ? 'input-error' : ''}`} value={form.password}
                      onChange={set('password')} autoComplete="current-password" />
                    <button type="button" onClick={() => setShowPw((s) => !s)} aria-label={showPw ? tr('Hide password') : tr('Show password')}
                      className="absolute end-3 top-1/2 -translate-y-1/2 text-faint hover:text-ink">
                      <span className="material-symbols-outlined">{showPw ? 'visibility_off' : 'visibility'}</span>
                    </button>
                  </div>
                )}
              </FormField>

              <div className="space-y-4">
                <FormField label={t('login.workstation')} hint={wsError ? tr('Could not load the counters. Please check your connection.') : undefined}>
                  {(p) => (
                    <select {...p} className="input" value={form.workstation} onChange={set('workstation')} disabled={!workstations.length}>
                      {workstations.length === 0 && <option value="">{wsError ? tr('Not available') : tr('Loading…')}</option>}
                      {workstations.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}
                    </select>
                  )}
                </FormField>
                <label className="flex items-center gap-2 text-body-md text-ink-2">
                  <input type="checkbox" checked={form.remember} onChange={set('remember')} className="h-5 w-5 rounded border-field accent-primary-container" />
                  {t('login.remember')}
                </label>
              </div>

              <button type="submit" disabled={submitting} className="btn-primary !h-[52px] w-full text-body-lg">
                {submitting ? t('login.submitting') : t('login.submit')}
                {!submitting && <span className="material-symbols-outlined rtl:rotate-180">arrow_forward</span>}
              </button>

            </form>

          </section>
        </div>
      </main>

      <footer className="px-4 py-4 text-center text-body-sm text-muted">
        {tr('© {v0} {v1}. All rights reserved.', { v0: new Date().getFullYear(), v1: BUSINESS.name })}
      </footer>
    </div>
  );
}
