import ThemeSelect from './ui/ThemeSelect';
import { useLanguage } from '../context/LanguageContext';

/** Centred card for the signed-out password pages. */
export default function AuthCard({ title, subtitle, children }) {
  const { lang, setLang } = useLanguage();
  return (
    <main className="flex min-h-screen items-center justify-center bg-canvas p-4">
      <div className="card w-full max-w-md p-6 sm:p-8">
        <div className="mb-5 flex items-center justify-between gap-3">
          <ThemeSelect className="w-32" />
          <button type="button" className="text-label-lg text-muted hover:text-ink" onClick={() => setLang(lang === 'en' ? 'ur' : 'en')}>{lang === 'en' ? 'اردو' : 'English'}</button>
        </div>
        <h1 className="text-headline-lg-mobile text-ink">{title}</h1>
        {subtitle && <p className="mt-1 text-body-md text-muted">{subtitle}</p>}
        <div className="mt-5">{children}</div>
      </div>
    </main>
  );
}
