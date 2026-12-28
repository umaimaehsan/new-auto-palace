import { tr } from '../../i18n/tr';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { Avatar } from '../ui/Badges';
import { ALL_NAV_ITEMS } from './navConfig';
import NotificationBell from './NotificationBell';
import ThemeSelect from '../ui/ThemeSelect';

export default function Header({ onToggleSidebar, onOpenMobile }) {
  const { user, logout, can } = useAuth();
  const { lang, setLang, t } = useLanguage();
  const navigate = useNavigate();
  const [menuOpen, setMenuOpen] = useState(false);
  const [q, setQ] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const searchRef = useRef(null);
  const menuRef = useRef(null);

  // Ctrl+K focuses global search (DESIGN.md "Global Search Bar").
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        searchRef.current?.focus();
      }
    };
    const onClick = (e) => {
      if (menuRef.current && !menuRef.current.contains(e.target)) setMenuOpen(false);
    };
    document.addEventListener('keydown', onKey);
    document.addEventListener('mousedown', onClick);
    return () => {
      document.removeEventListener('keydown', onKey);
      document.removeEventListener('mousedown', onClick);
    };
  }, []);

  const results = useMemo(() => {
    const term = q.trim().toLowerCase();
    if (!term) return [];
    return ALL_NAV_ITEMS.filter((i) => (i.anyPerms ? i.anyPerms.some((code) => can(code)) : can(i.perm)) && i.built && t(i.labelKey).toLowerCase().includes(term));
  }, [q, can, t]);

  const go = (to) => {
    setQ('');
    setSearchOpen(false);
    navigate(to);
  };

  return (
    <header className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-panel px-4 md:px-6">
      <button className="btn-ghost !px-2 md:hidden" onClick={onOpenMobile} aria-label={tr('Open navigation menu')}>
        <span className="material-symbols-outlined">menu</span>
      </button>
      <button className="btn-ghost hidden !px-2 md:inline-flex" onClick={onToggleSidebar} aria-label={tr('Collapse or expand sidebar')}>
        <span className="material-symbols-outlined">menu_open</span>
      </button>

      <div className="relative min-w-0 flex-1 md:max-w-xl">
        <span className="material-symbols-outlined pointer-events-none absolute start-3 top-1/2 -translate-y-1/2 text-faint">search</span>
        <input
          ref={searchRef}
          type="search"
          value={q}
          onChange={(e) => { setQ(e.target.value); setSearchOpen(true); }}
          onFocus={() => setSearchOpen(true)}
          onBlur={() => setTimeout(() => setSearchOpen(false), 150)}
          onKeyDown={(e) => e.key === 'Enter' && results[0] && go(results[0].to)}
          placeholder={t('header.search')}
          aria-label={tr('Quick navigation search')}
          className="input !h-11 !ps-10 !pe-16"
        />
        <kbd className="pointer-events-none absolute end-3 top-1/2 hidden -translate-y-1/2 rounded border border-line bg-subtle px-1.5 py-0.5 text-[11px] font-semibold text-muted sm:block">Ctrl + K</kbd>
        {searchOpen && q.trim() && (
          <ul className="absolute inset-x-0 top-12 z-30 overflow-hidden rounded-lg border border-line bg-panel shadow-hover">
            {results.length === 0 && <li className="px-4 py-3 text-body-sm text-muted">{tr('No matching page')}</li>}
            {results.map((r) => (
              <li key={r.key}>
                <button onMouseDown={() => go(r.to)} className="flex w-full items-center gap-3 px-4 py-2.5 text-start text-body-md hover:bg-line-soft">
                  <span className="material-symbols-outlined text-muted">{r.icon}</span> {t(r.labelKey)}
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="ms-auto flex items-center gap-2 sm:gap-3">
        <div role="group" aria-label={tr('Language')} className="hidden h-8 items-center rounded-full bg-line-soft p-0.5 sm:flex">
          {[['en', 'English'], ['ur', 'اردو']].map(([code, label]) => (
            <button key={code} onClick={() => setLang(code)} aria-pressed={lang === code}
              className={`h-7 rounded-full px-3 text-label-md transition ${lang === code ? 'bg-panel text-ink shadow-card' : 'text-muted'}`}>
              {label}
            </button>
          ))}
        </div>

        <ThemeSelect className="hidden lg:flex" />

        <NotificationBell />

        <div className="relative" ref={menuRef}>
          <button onClick={() => setMenuOpen((o) => !o)} aria-haspopup="menu" aria-expanded={menuOpen}
            className="flex items-center gap-2 rounded-full border border-line py-1 pe-2 ps-1 hover:bg-subtle">
            <Avatar name={user?.fullName} />
            <span className="hidden text-start leading-tight sm:block">
              <span className="block max-w-[140px] truncate text-label-md text-ink">{user?.fullName}</span>
              <span className="block text-label-sm text-muted">{user?.role?.displayName}</span>
            </span>
            <span className="material-symbols-outlined text-muted">expand_more</span>
          </button>
          {menuOpen && (
            <div role="menu" className="absolute end-0 top-12 z-30 w-56 overflow-hidden rounded-lg border border-line bg-panel shadow-hover">
              <div className="border-b border-line px-4 py-3 sm:hidden">
                <p className="text-label-lg text-ink">{user?.fullName}</p>
                <p className="text-body-sm text-muted">{user?.role?.displayName}</p>
              </div>
              <Link role="menuitem" to="/profile" onClick={() => setMenuOpen(false)} className="flex items-center gap-3 px-4 py-2.5 text-body-md hover:bg-line-soft">
                <span className="material-symbols-outlined text-muted">person</span> {t('header.profile')}
              </Link>
              <div className="flex gap-2 border-t border-line px-4 py-2.5 sm:hidden">
                <button className={`flex-1 ${lang === 'en' ? 'btn-primary' : 'btn-secondary'} !h-8`} onClick={() => setLang('en')}>EN</button>
                <button className={`flex-1 ${lang === 'ur' ? 'btn-primary' : 'btn-secondary'} !h-8`} onClick={() => setLang('ur')}>اردو</button>
              </div>
              <div className="border-t border-line px-4 py-2.5 lg:hidden"><ThemeSelect /></div>
              <button role="menuitem" onClick={logout} className="flex w-full items-center gap-3 border-t border-line px-4 py-2.5 text-start text-body-md text-danger hover:bg-bad-bg">
                <span className="material-symbols-outlined">logout</span> {t('header.signOut')}
              </button>
            </div>
          )}
        </div>
      </div>
    </header>
  );
}
