import { tr } from '../../i18n/tr';
import { useEffect, useState } from 'react';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from './Sidebar';
import './navigation.css';
import Header from './Header';
import { api } from '../../api/client';

/** Persistent shell: sidebar + header + routed page. Pings /health so the LIVE dot is real. */
export default function AppLayout() {
  const [collapsed, setCollapsed] = useState(() => localStorage.getItem('nap.sidebar') === 'collapsed');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [online, setOnline] = useState(true);
  const { pathname } = useLocation();

  useEffect(() => {
    localStorage.setItem('nap.sidebar', collapsed ? 'collapsed' : 'open');
  }, [collapsed]);

  useEffect(() => {
    let alive = true;
    const ping = () => api.get('/health').then(() => alive && setOnline(true)).catch(() => alive && setOnline(false));
    ping();
    const id = setInterval(ping, 30000);
    return () => { alive = false; clearInterval(id); };
  }, []);

  return (
    <div className="min-h-full bg-canvas">
      <a href="#main" className="sr-only focus:not-sr-only focus:fixed focus:start-2 focus:top-2 focus:z-[200] focus:rounded focus:bg-panel focus:px-3 focus:py-2">{tr('Skip to content')}</a>
      <Sidebar collapsed={collapsed} mobileOpen={mobileOpen} onCloseMobile={() => setMobileOpen(false)} online={online} />
      <div className={`flex min-h-screen flex-col transition-all duration-200 ${collapsed ? 'md:ps-[72px]' : 'md:ps-[260px]'}`}>
        <Header onToggleSidebar={() => setCollapsed((c) => !c)} onOpenMobile={() => setMobileOpen(true)} />
        {!online && (
          <div role="alert" className="flex items-center gap-2 border-b border-warn-line bg-warn-bg px-6 py-2 text-body-sm text-warn-fg">
            <span className="material-symbols-outlined">cloud_off</span>{' '}{tr('Server unreachable — changes cannot be saved until the connection returns.')}
          </div>
        )}
        <main id="main" className="mx-auto w-full max-w-canvas flex-1 p-4 md:p-6 lg:p-8">
          <div key={pathname} className="route-content"><Outlet /></div>
        </main>
      </div>
    </div>
  );
}
