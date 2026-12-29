'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { AuthLayout } from '@/components/auth-layout';
import { Logo } from '@/components/logo';
import { ErrorNote } from '@/components/ui';
import { landingPageForRole, type AccountRole } from '@/lib/auth';
import { apiClient } from '@/lib/api-client';
import { useLabels } from '@/lib/labels';

type PublicRole = Exclude<AccountRole, 'ADMIN'>;

const roles: { value: PublicRole; label: string; description: string }[] = [
  { value: 'CITIZEN', label: 'Citizen', description: 'Send reports, get local alerts' },
  { value: 'AUTHORITY', label: 'Authority', description: 'Run incidents and response' },
  { value: 'RESEARCHER', label: 'Researcher', description: 'Study risk and forecast data' },
];

export default function RegisterPage() {
  const { t } = useLabels();
  const router = useRouter();
  const [role, setRole] = useState<PublicRole>('CITIZEN');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    if (form.get('password') !== form.get('confirm_password')) {
      setError('Passwords do not match');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const result = await apiClient.request<{ access_token: string }>('/auth/register', {
        method: 'POST',
        body: JSON.stringify({
          full_name: form.get('full_name'),
          email: form.get('email'),
          password: form.get('password'),
          role,
          authority_registration_code: role === 'AUTHORITY' ? form.get('authority_registration_code') : undefined,
        }),
      });
      if (!result.data?.access_token) throw new Error('No access token returned');
      window.localStorage.setItem('climax_access_token', result.data.access_token);
      window.dispatchEvent(new Event('climax-auth'));
      router.replace(landingPageForRole(role));
      router.refresh();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Account creation failed');
    } finally {
      setLoading(false);
    }
  }

  return <AuthLayout><form onSubmit={submit} className="w-full max-w-lg">
    <Link href="/login" className="inline-block"><Logo/></Link>
    <h1 className="page-title mt-10">{t('Create an account')}</h1>
    <fieldset className="mt-8"><legend className="mb-2 text-[13px] font-medium text-ink-2">{t('I am a')}</legend><div className="grid gap-2 sm:grid-cols-3">{roles.map((item) => <button key={item.value} type="button" aria-pressed={role === item.value} onClick={() => setRole(item.value)} className={`rounded-xl border p-4 text-left transition-colors ${role === item.value ? 'border-accent bg-raised' : 'border-line-strong hover:border-ink-3'}`}><span className="block text-sm font-medium text-ink">{t(item.label)}</span><span className="mt-1 block text-[13px] leading-5 text-ink-2">{t(item.description)}</span></button>)}</div></fieldset>
    <div className="mt-6 grid gap-4 sm:grid-cols-2"><label className="field-label">{t('Full name')}<input required name="full_name" autoComplete="name" className="input"/></label><label className="field-label">{t('Email')}<input required type="email" name="email" autoComplete="email" className="input"/></label>
      <label className="field-label">{t('Password')}<input required minLength={12} maxLength={72} type="password" name="password" autoComplete="new-password" className="input" placeholder={t('At least 12 characters')}/></label><label className="field-label">{t('Confirm password')}<input required minLength={12} maxLength={72} type="password" name="confirm_password" autoComplete="new-password" className="input"/></label></div>
    {role === 'AUTHORITY' && <label className="field-label mt-4">{t('Authority registration code')}<input required maxLength={255} type="password" name="authority_registration_code" className="input" placeholder={t('From your platform administrator')}/></label>}
    <button disabled={loading} className="primary-button mt-6 w-full">{t(loading ? 'Creating account…' : `Create ${roles.find((item) => item.value === role)?.label.toLowerCase()} account`)}</button>
    {error && <ErrorNote>{error}</ErrorNote>}
    <p className="mt-4 text-[13px] leading-5 text-ink-3">{t('Administrator accounts are set up by an existing administrator')}</p>
    <p className="mt-4 text-sm text-ink-2">{t('Already registered?')} <Link href="/login" className="text-ink underline decoration-line-strong underline-offset-4 hover:decoration-ink">{t('Sign in')}</Link></p>
  </form></AuthLayout>;
}
