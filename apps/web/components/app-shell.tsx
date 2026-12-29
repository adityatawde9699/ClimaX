'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import {
  BarChart3,
  Bell,
  CalendarDays,
  CircleHelp,
  ClipboardList,
  Database,
  Flame,
  Globe2,
  HeartPulse,
  Home,
  LogOut,
  Map,
  Menu,
  RadioTower,
  Search,
  Settings,
  TrendingUp,
  X,
} from 'lucide-react';
import { useEffect, useState, useSyncExternalStore, type ReactNode } from 'react';
import { useAlerts, useCurrentUser } from '@/hooks/use-data';
import { readTokenRole } from '@/lib/auth';
import { languages, useLabels } from '@/lib/labels';
import { useQueryClient } from '@tanstack/react-query';

const navigation = [
  { href: '/dashboard', label: 'Live overview', icon: Home, roles: ['AUTHORITY', 'ADMIN'] },
  { href: '/map', label: 'Risk map', icon: Map, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  { href: '/hotspots', label: 'Hotspots', icon: Flame, roles: ['AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  { href: '/predictions', label: 'Forecast', icon: TrendingUp, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  { href: '/alerts', label: 'Alerts', icon: Bell, roles: ['CITIZEN', 'AUTHORITY', 'ADMIN'] },
  { href: '/reports', label: 'Reports', icon: ClipboardList, roles: ['CITIZEN', 'AUTHORITY', 'ADMIN'] },
  { href: '/calendar', label: 'AQI calendar', icon: CalendarDays, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  { href: '/stations', label: 'Stations', icon: RadioTower, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  { href: '/health', label: 'Health impact', icon: HeartPulse, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  { href: '/cross-border', label: 'Cross-border view', icon: Globe2, roles: ['AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  { href: '/analytics', label: 'Analytics', icon: BarChart3, roles: ['AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  { href: '/data-explorer', label: 'Data explorer', icon: Database, roles: ['AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  { href: '/faq', label: 'FAQ', icon: CircleHelp, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  { href: '/settings', label: 'Settings', icon: Settings, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
];

function Brand() {
  return <Link href="/dashboard" className="text-lg font-semibold leading-6 text-ink">ClimaX</Link>;
}

function subscribeToAuth(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener('climax-auth', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('climax-auth', callback);
  };
}

const getAuthToken = () => window.localStorage.getItem('climax_access_token');
const getServerAuthToken = () => null;

export function AppShell({ children }: { children: ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState('');
  const token = useSyncExternalStore(subscribeToAuth, getAuthToken, getServerAuthToken);
  const authenticated = Boolean(token);
  const role = token ? readTokenRole(token) : 'CITIZEN';
  const user = useCurrentUser(authenticated);
  const alerts = useAlerts(authenticated);
  const { language, t } = useLabels();

  useEffect(() => { document.documentElement.lang = language === 'mr' ? 'mr' : 'en'; }, [language]);

  useEffect(() => {
    if (!['/login', '/register'].includes(pathname) && !window.localStorage.getItem('climax_access_token')) router.replace('/login');
  }, [pathname, router]);

  if (['/login', '/register'].includes(pathname)) return <>{children}</>;
  const visibleNavigation = navigation.filter((item) => item.roles.includes(role));
  const active = (href: string) => {
    const [path, query = ''] = href.split('?');
    return pathname === path && !query;
  };

  const alertCount = alerts.data?.length ?? 0;
  const signOut = () => { queryClient.clear(); window.localStorage.removeItem('climax_access_token'); window.dispatchEvent(new Event('climax-auth')); router.replace('/login'); };

  const sidebar = (
    <>
      <div className="flex h-14 shrink-0 items-center px-6"><Brand/></div>
      <nav aria-label="Main" className="flex-1 space-y-0.5 overflow-y-auto px-3 py-2">
        {visibleNavigation.map(({ href, label, icon: Icon }) => <Link onClick={() => setMenuOpen(false)} key={href} href={href} aria-current={active(href) ? 'page' : undefined} className={`flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors ${active(href) ? 'bg-raised text-ink shadow-[inset_0_1px_0_rgba(255,255,255,.08)]' : 'text-ink-2 hover:bg-raised/50 hover:text-ink'}`}><Icon size={18}/><span className="flex-1">{t(label)}</span>{href === '/alerts' && alertCount > 0 && <span className="font-mono text-xs tabular-nums text-ink-2">{alertCount}</span>}</Link>)}
      </nav>
      <div className="flex items-center gap-2.5 border-t border-line px-4 py-3">
        <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-raised text-[13px] font-medium text-ink">{user.data?.full_name?.[0] || '?'}</span>
        <span className="min-w-0 flex-1"><span className="block truncate text-[13px] leading-5 text-ink">{user.data?.full_name || 'Signed in'}</span><span className="block truncate text-xs text-ink-3">{user.data?.email || 'Loading profile'}</span></span>
        <button type="button" title={t('Sign out')} aria-label={t('Sign out')} onClick={signOut} className="rounded-lg p-2 text-ink-3 transition-colors hover:bg-raised hover:text-ink"><LogOut size={16}/></button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-line bg-sunken lg:flex">{sidebar}</aside>
      {menuOpen && <div className="fixed inset-0 z-[1050] lg:hidden"><button type="button" className="absolute inset-0 bg-black/60" aria-label="Close navigation" onClick={() => setMenuOpen(false)}/><aside className="relative flex h-full w-[272px] flex-col border-r border-line bg-sunken"><button type="button" aria-label="Close navigation" onClick={() => setMenuOpen(false)} className="absolute right-3 top-3 rounded-lg p-2 text-ink-2 hover:bg-raised"><X size={18}/></button>{sidebar}</aside></div>}

      <div className="lg:ml-60">
        <header className="sticky top-0 z-[1010] flex h-14 items-center gap-3 border-b border-line bg-canvas px-4 sm:px-6 lg:px-8">
          <button type="button" onClick={() => setMenuOpen(true)} className="-ml-2 rounded-lg p-2 text-ink-2 hover:bg-raised lg:hidden" aria-label="Open navigation"><Menu size={18}/></button>
          <form role="search" onSubmit={(event) => { event.preventDefault(); if (search.trim()) router.push(`/map?q=${encodeURIComponent(search.trim())}`); }} className="relative min-w-0 max-w-sm flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" size={16}/><input value={search} onChange={(event) => setSearch(event.target.value)} aria-label={t('Search stations and incidents')} placeholder={t('Search stations and incidents')} className="h-9 w-full rounded-lg border border-line bg-sunken pl-9 pr-3 text-sm text-ink transition-colors placeholder:text-ink-3 hover:border-line-strong"/></form>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {process.env.NEXT_PUBLIC_DEMO_MODE === 'true' && <span className="mr-2 hidden text-[13px] text-ink-3 sm:block">{t('Demo data')}</span>}
            <Link href="/settings" className="hidden h-9 items-center rounded-lg px-3 text-[13px] text-ink-2 transition-colors hover:bg-raised hover:text-ink sm:flex">{languages.find((item) => item.value === language)?.own ?? 'English'}</Link>
            <Link href="/alerts" className="relative rounded-lg p-2 text-ink-2 transition-colors hover:bg-raised hover:text-ink" aria-label={`Alerts, ${alertCount} active`}><Bell size={18}/>{alertCount > 0 && <i className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#e5484d] ring-2 ring-canvas"/>}</Link>
          </div>
        </header>
        <main>{children}</main>
      </div>

      <nav aria-label="Quick" className="fixed inset-x-0 bottom-0 z-[1010] flex justify-around border-t border-line bg-sunken px-2 py-2 lg:hidden">
        {visibleNavigation.slice(0, 5).map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined} className={`flex min-w-0 flex-col items-center gap-1 px-1 text-[11px] leading-4 ${active(href) ? 'text-ink' : 'text-ink-3'}`}><Icon size={18}/><span className="whitespace-nowrap">{t(label.replace('Live overview', 'Overview'))}</span></Link>)}
      </nav>
    </div>
  );
}
