'use client';

import Script from 'next/script';
import Link from 'next/link';
import { FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowRight, Building2, FlaskConical, Users } from 'lucide-react';
import { AuthLayout } from '@/components/auth-layout';
import { ErrorNote } from '@/components/ui';
import { siteConfig } from '@/config/site';
import { apiClient } from '@/lib/api-client';
import { landingPageForRole, readTokenRole, type AccountRole } from '@/lib/auth';
import { chooseLanguage, useLabels } from '@/lib/labels';
import { useQueryClient } from '@tanstack/react-query';

const demoRoles: { role: Exclude<AccountRole, 'ADMIN'>; label: string; description: string; icon: typeof Users }[] = [
  { role: 'CITIZEN', label: 'Citizen', description: 'Reports and local alerts', icon: Users },
  { role: 'AUTHORITY', label: 'Authority', description: 'Incidents and response', icon: Building2 },
  { role: 'RESEARCHER', label: 'Researcher', description: 'Maps and analytics', icon: FlaskConical },
];

declare global {
  interface Window {
    google?: { accounts: { id: { initialize: (options: { client_id: string; callback: (response: { credential: string }) => void }) => void; renderButton: (element: HTMLElement, options: Record<string, string | number>) => void } } };
  }
}

export default function LoginPage() {
  const { language, t } = useLabels();
  const router = useRouter(); const [error, setError] = useState<string | null>(null); const [loading, setLoading] = useState(false);
  const queryClient = useQueryClient();
  const googleButton = useRef<HTMLDivElement>(null);
  const googleClientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID;
  const demoMode = process.env.NEXT_PUBLIC_DEMO_MODE === 'true';
  const finishLogin = useCallback((token: string) => { queryClient.clear(); window.localStorage.setItem('climax_access_token', token); window.dispatchEvent(new Event('climax-auth')); router.replace(landingPageForRole(readTokenRole(token))); router.refresh(); }, [queryClient, router]);
  const initializeGoogle = useCallback(() => {
    if (!googleClientId || !window.google || !googleButton.current) return;
    window.google.accounts.id.initialize({ client_id: googleClientId, callback: ({ credential }) => { setLoading(true); setError(null); void apiClient.request<{ access_token: string }>('/auth/google', { method: 'POST', body: JSON.stringify({ credential }) }).then((result) => { if (!result.data?.access_token) throw new Error('No access token returned'); finishLogin(result.data.access_token); }).catch((reason) => setError(reason instanceof Error ? reason.message : 'Google sign-in failed')).finally(() => setLoading(false)); } });
    googleButton.current.replaceChildren();
    window.google.accounts.id.renderButton(googleButton.current, { type: 'standard', theme: 'outline', size: 'large', text: 'continue_with', shape: 'rectangular', width: 344, locale: language });
  }, [finishLogin, googleClientId, language]);
  useEffect(() => { initializeGoogle(); }, [initializeGoogle]);
  async function submit(event: FormEvent<HTMLFormElement>) { event.preventDefault(); const form = new FormData(event.currentTarget); setLoading(true); setError(null); try { const result = await apiClient.request<{ access_token: string }>('/auth/login', { method: 'POST', body: JSON.stringify({ email: form.get('email'), password: form.get('password') }) }); if (!result.data?.access_token) throw new Error('No access token returned'); finishLogin(result.data.access_token); } catch (reason) { setError(reason instanceof Error ? reason.message : 'Sign-in failed'); } finally { setLoading(false); } }
  async function signInAsDemo(role: Exclude<AccountRole, 'ADMIN'>) {
    setLoading(true);
    setError(null);
    try {
      const result = await apiClient.request<{ access_token: string }>('/auth/demo', { method: 'POST', body: JSON.stringify({ role }) });
      if (!result.data?.access_token) throw new Error('No access token returned');
      // Visitors share these accounts, so one visitor's saved language must not reach the next.
      chooseLanguage(language);
      finishLogin(result.data.access_token);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Demo sign-in failed');
    } finally {
      setLoading(false);
    }
  }
  return <AuthLayout>{googleClientId && <Script src="https://accounts.google.com/gsi/client" strategy="afterInteractive" onLoad={initializeGoogle}/>}<form onSubmit={submit} className="w-full max-w-sm">
    <p className="text-lg font-semibold leading-6 text-ink">ClimaX</p>
    <h1 className="page-title mt-10">{t('Sign in')}</h1><p className="page-description">{t('Readings, forecasts and incident response for {city}', { city: t(siteConfig.city) })}</p>
    {demoMode && <section className="mt-8" aria-labelledby="demo-title"><h2 id="demo-title" className="mb-2 text-[13px] text-ink-2">{t('Try it with demo data as')}</h2><div className="panel divide-y divide-line overflow-hidden">{demoRoles.map(({ role, label, description, icon: Icon }) => <button key={role} type="button" disabled={loading} onClick={() => void signInAsDemo(role)} className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-raised disabled:opacity-50"><Icon size={18} className="text-ink-3"/><span className="flex-1"><span className="block text-sm font-medium leading-5 text-ink">{t(label)}</span><span className="block text-[13px] leading-5 text-ink-2">{t(description)}</span></span><ArrowRight size={16} className="text-ink-3"/></button>)}</div></section>}
    {googleClientId && <div className="mt-6 flex min-h-10 justify-center" ref={googleButton}/>}
    {(demoMode || googleClientId) && <div className="mt-6 flex items-center gap-3 text-[13px] text-ink-3"><i className="h-px flex-1 bg-line"/>{t('or use email')}<i className="h-px flex-1 bg-line"/></div>}
    <label className="field-label mt-6">{t('Email')}<input required type="email" name="email" autoComplete="email" className="input"/></label><label className="field-label mt-4">{t('Password')}<input required type="password" name="password" autoComplete="current-password" className="input"/></label>
    <button disabled={loading} className="primary-button mt-6 w-full">{t(loading ? 'Signing in…' : 'Sign in')}</button>
    {error && <ErrorNote>{error}</ErrorNote>}
    <p className="mt-6 text-sm text-ink-2">{t('New to ClimaX?')} <Link href="/register" className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">{t('Create an account')}</Link></p>
  </form></AuthLayout>;
}
