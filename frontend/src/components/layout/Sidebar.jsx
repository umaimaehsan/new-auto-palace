import useSelection from '../../hooks/useSelection';
import { tr } from '../../i18n/tr';
import { NavLink, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import { useLanguage } from '../../context/LanguageContext';
import { NAV_SECTIONS } from './navConfig';

/** Dark sidebar, 260px desktop, 72px icon rail when collapsed, off-canvas drawer on mobile. */
export default function Sidebar({ collapsed, mobileOpen, onCloseMobile, online }) {
  const { pathname } = useLocation();
  const menu = useSelection(pathname);
  const { can } = useAuth();
  const { t } = useLanguage();
  const rail = collapsed && !mobileOpen;

  const base = 'group flex items-center gap-3 rounded-lg px-3 h-11 text-label-lg transition';
  return (
    <>
      {mobileOpen && <div className="fixed inset-0 z-30 bg-chrome/50 backdrop-blur-sm md:hidden" onClick={onCloseMobile} aria-hidden="true" />}
      <aside
        aria-label={tr('Main menu')}
        className={`fixed inset-y-0 start-0 z-40 flex flex-col bg-chrome text-chrome-text transition-all duration-200
          ${mobileOpen ? 'translate-x-0' : 'max-md:-translate-x-full max-md:rtl:translate-x-full'}
          ${rail ? 'w-[260px] md:w-[72px]' : 'w-[260px]'}`}
      >
        <div className="flex h-16 items-center gap-3 border-b border-white/10 px-4">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary-container text-white">
            <span className="material-symbols-outlined icon-fill">build</span>
          </span>
          {!rail && (
            <div className="min-w-0 leading-tight">
              <p className="truncate text-headline-sm text-white">New Auto Palace</p>
              <p className="truncate text-label-md text-chrome-text">{tr('Spare Parts Store')}</p>
            </div>
          )}
        </div>

        <nav ref={menu} className="selection-track flex-1 overflow-y-auto px-3 py-4">
          {NAV_SECTIONS.map((section) => {
            const items = section.items.filter((i) => i.built && (i.anyPerms ? i.anyPerms.some((code) => can(code)) : can(i.perm)));
            if (!items.length) return null;
            return (
              <div key={section.titleKey} className="mb-5">
                {!rail && <p className="mb-2 px-3 text-label-md text-[#8A8F98]">{t(section.titleKey)}</p>}
                <ul className="space-y-1">
                  {items.map((item) => (
                    <li key={item.key}>
                      {item.built ? (
                        <NavLink
                          to={item.to}
                          onClick={onCloseMobile}
                          title={rail ? t(item.labelKey) : undefined}
                          className={({ isActive }) =>
                            `${base} ${isActive ? 'bg-accent text-chrome' : 'hover:bg-chrome-active hover:text-white'} ${rail ? 'justify-center px-0' : ''}`
                          }
                        >
                          <span className="material-symbols-outlined">{item.icon}</span>
                          {!rail && <span className="truncate">{t(item.labelKey)}</span>}
                        </NavLink>
                      ) : (
                        <span
                          aria-disabled="true"
                          title={tr('Coming soon')}
                          className={`${base} cursor-not-allowed opacity-45 ${rail ? 'justify-center px-0' : ''}`}
                        >
                          <span className="material-symbols-outlined">{item.icon}</span>
                          {!rail && (
                            <>
                              <span className="flex-1 truncate">{t(item.labelKey)}</span>
                              <span className="material-symbols-outlined text-[16px]" aria-label={tr('Coming soon')}>schedule</span>
                            </>
                          )}
                        </span>
                      )}
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </nav>

        <div className="flex items-center justify-between border-t border-white/10 px-4 py-3 text-label-md">
          {!rail && <span>New Auto Palace</span>}
          <span className="flex items-center gap-1.5" title={online ? tr('Connected') : tr('Not connected')}>
            <span className={`h-2 w-2 rounded-full ${online ? 'bg-success' : 'bg-danger'}`} />
            {!rail && <span className="text-[12px] font-semibold">{online ? tr('Online') : tr('Offline')}</span>}
          </span>
        </div>
      </aside>
    </>
  );
}
