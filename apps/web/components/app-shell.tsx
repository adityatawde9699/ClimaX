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
import { readTokenRole, type AccountRole } from '@/lib/auth';
import { useLabels } from '@/lib/labels';
import { LanguageSelect } from '@/components/language-select';
import { useQueryClient } from '@tanstack/react-query';

const navigation = [
  { title: 'Respond', items: [
    { href: '/dashboard', label: 'Live overview', icon: Home, roles: ['AUTHORITY', 'ADMIN'] },
    { href: '/reports', label: 'Reports', icon: ClipboardList, roles: ['CITIZEN', 'AUTHORITY', 'ADMIN'] },
    { href: '/alerts', label: 'Alerts', icon: Bell, roles: ['CITIZEN', 'AUTHORITY', 'ADMIN'] },
    { href: '/hotspots', label: 'Hotspots', icon: Flame, roles: ['AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  ] },
  { title: 'Air quality', items: [
    { href: '/map', label: 'Risk map', icon: Map, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
    { href: '/predictions', label: 'Forecast', icon: TrendingUp, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
    { href: '/calendar', label: 'AQI calendar', icon: CalendarDays, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
    { href: '/stations', label: 'Stations', icon: RadioTower, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
    { href: '/health', label: 'Health impact', icon: HeartPulse, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  ] },
  { title: 'Data', items: [
    { href: '/analytics', label: 'Analytics', icon: BarChart3, roles: ['AUTHORITY', 'RESEARCHER', 'ADMIN'] },
    { href: '/data-explorer', label: 'Data explorer', icon: Database, roles: ['AUTHORITY', 'RESEARCHER', 'ADMIN'] },
    { href: '/cross-border', label: 'Cross-border view', icon: Globe2, roles: ['AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  ] },
  { title: 'Help', items: [
    { href: '/faq', label: 'FAQ', icon: CircleHelp, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
    { href: '/settings', label: 'Settings', icon: Settings, roles: ['CITIZEN', 'AUTHORITY', 'RESEARCHER', 'ADMIN'] },
  ] },
];

/** The five places each role needs most on a phone. The rest are in the menu. */
const quickLinks: Record<AccountRole, string[]> = {
  CITIZEN: ['/reports', '/map', '/predictions', '/alerts', '/health'],
  AUTHORITY: ['/dashboard', '/reports', '/alerts', '/map', '/predictions'],
  ADMIN: ['/dashboard', '/reports', '/alerts', '/map', '/predictions'],
  RESEARCHER: ['/map', '/predictions', '/hotspots', '/analytics', '/calendar'],
};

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

  useEffect(() => { document.documentElement.lang = language; }, [language]);

  useEffect(() => {
    if (!['/login', '/register'].includes(pathname) && !window.localStorage.getItem('climax_access_token')) router.replace('/login');
  }, [pathname, router]);

  if (['/login', '/register'].includes(pathname)) return <>{children}</>;
  const groups = navigation.map(({ title, items }) => ({ title, items: items.filter((item) => item.roles.includes(role)) })).filter(({ items }) => items.length);
  const quick = quickLinks[role].flatMap((href) => groups.flatMap(({ items }) => items).filter((item) => item.href === href));
  const active = (href: string) => {
    const [path, query = ''] = href.split('?');
    return pathname === path && !query;
  };

  const alertCount = alerts.data?.length ?? 0;
  const signOut = () => { queryClient.clear(); window.localStorage.removeItem('climax_access_token'); window.dispatchEvent(new Event('climax-auth')); router.replace('/login'); };

  const sidebar = (
    <>
      <div className="flex h-14 shrink-0 items-center px-6"><Brand/></div>
      <nav aria-label={t('Main')} className="flex-1 space-y-4 overflow-y-auto px-3 py-2">
        {groups.map(({ title, items }) => <div key={title} role="group" aria-label={t(title)} className="space-y-0.5"><p aria-hidden="true" className="px-3 pb-1 text-xs leading-5 text-ink-3">{t(title)}</p>{items.map(({ href, label, icon: Icon }) => <Link onClick={() => setMenuOpen(false)} key={href} href={href} aria-current={active(href) ? 'page' : undefined} className={`flex h-9 items-center gap-2.5 rounded-lg px-3 text-sm transition-colors max-lg:h-11 ${active(href) ? 'bg-raised text-ink shadow-[inset_0_1px_0_rgba(255,255,255,.08)]' : 'text-ink-2 hover:bg-raised/50 hover:text-ink'}`}><Icon size={18}/><span className="flex-1">{t(label)}</span>{href === '/alerts' && alertCount > 0 && <span className="font-mono text-xs tabular-nums text-ink-2">{alertCount}</span>}</Link>)}</div>)}
      </nav>
      <div className="flex items-center gap-2.5 border-t border-line px-4 py-3">
        <span aria-hidden="true" className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-raised text-[13px] font-medium text-ink">{user.data?.full_name?.[0] || '?'}</span>
        <span className="min-w-0 flex-1"><span className="block truncate text-[13px] leading-5 text-ink">{user.data?.full_name || t('Signed in')}</span><span className="block truncate text-xs text-ink-3">{user.data?.email || t('Loading profile')}</span></span>
        <button type="button" title={t('Sign out')} aria-label={t('Sign out')} onClick={signOut} className="rounded-lg p-2 text-ink-3 transition-colors hover:bg-raised hover:text-ink"><LogOut size={16}/></button>
      </div>
    </>
  );

  return (
    <div className="min-h-screen">
      <aside className="fixed inset-y-0 left-0 z-40 hidden w-60 flex-col border-r border-line bg-sunken lg:flex">{sidebar}</aside>
      {menuOpen && <div className="fixed inset-0 z-[1050] lg:hidden"><button type="button" className="absolute inset-0 bg-black/60" aria-label={t('Close navigation')} onClick={() => setMenuOpen(false)}/><aside className="relative flex h-full w-[272px] flex-col border-r border-line bg-sunken"><button type="button" aria-label={t('Close navigation')} onClick={() => setMenuOpen(false)} className="absolute right-3 top-3 rounded-lg p-2 text-ink-2 hover:bg-raised"><X size={18}/></button>{sidebar}</aside></div>}

      <div className="lg:ml-60">
        <header className="sticky top-0 z-[1010] flex h-14 items-center gap-3 border-b border-line bg-canvas px-4 sm:px-6 lg:px-8">
          <button type="button" onClick={() => setMenuOpen(true)} className="-ml-2 rounded-lg p-2 text-ink-2 hover:bg-raised lg:hidden" aria-label={t('Open navigation')}><Menu size={18}/></button>
          <form role="search" onSubmit={(event) => { event.preventDefault(); if (search.trim()) router.push(`/map?q=${encodeURIComponent(search.trim())}`); }} className="relative min-w-0 max-w-sm flex-1"><Search className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-3" size={16}/><input value={search} onChange={(event) => setSearch(event.target.value)} aria-label={t('Search stations and incidents')} placeholder={t('Search stations and incidents')} className="h-9 w-full rounded-lg border border-line bg-sunken pl-9 pr-3 text-sm text-ink transition-colors placeholder:text-ink-3 hover:border-line-strong"/></form>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            {process.env.NEXT_PUBLIC_DEMO_MODE === 'true' && <span className="mr-2 hidden text-[13px] text-ink-3 sm:block">{t('Demo data')}</span>}
            <LanguageSelect/>
            <Link href="/alerts" className="relative rounded-lg p-2 text-ink-2 transition-colors hover:bg-raised hover:text-ink" aria-label={t('Alerts, {count} active', { count: alertCount })}><Bell size={18}/>{alertCount > 0 && <i className="absolute right-2 top-2 h-2 w-2 rounded-full bg-[#e5484d] ring-2 ring-canvas"/>}</Link>
          </div>
        </header>
        <main>{children}</main>
      </div>

      <nav aria-label={t('Quick')} className="fixed inset-x-0 bottom-0 z-[1010] flex justify-around border-t border-line bg-sunken px-2 py-2 lg:hidden">
        {quick.map(({ href, label, icon: Icon }) => <Link key={href} href={href} aria-current={active(href) ? 'page' : undefined} className={`flex min-w-0 flex-col items-center gap-1 px-1 text-[11px] leading-4 ${active(href) ? 'text-ink' : 'text-ink-3'}`}><Icon size={18}/><span className="whitespace-nowrap">{t({ 'Live overview': 'Overview', 'Health impact': 'Health' }[label] ?? label)}</span></Link>)}
      </nav>
    </div>
  );
}
