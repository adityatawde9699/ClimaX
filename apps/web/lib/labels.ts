'use client';

import { useSyncExternalStore } from 'react';
import { useCurrentUser } from '@/hooks/use-data';
import { count } from '@/lib/format';
import { hindi } from '@/lib/translations/hi';
import { marathi } from '@/lib/translations/mr';

export type Language = 'en' | 'hi' | 'mr';

export const languages: readonly { value: Language; label: string }[] = [
  { value: 'en', label: 'English' },
  { value: 'hi', label: 'हिन्दी' },
  { value: 'mr', label: 'मराठी' },
];

// Digits stay 0 to 9 in every language, so readings look the same everywhere.
const locales: Record<Language, string> = { en: 'en-GB', hi: 'hi-IN-u-nu-latn', mr: 'mr-IN-u-nu-latn' };
const dictionaries: Record<Language, Record<string, string>> = { en: {}, hi: hindi, mr: marathi };

/** A phrase in every language, so a search can match whichever one someone types. */
export const inEveryLanguage = (text: string) => languages.map(({ value }) => dictionaries[value][text] ?? text).join(' ');

const storageKey = 'climax_language';
const isLanguage = (value: unknown): value is Language => languages.some((item) => item.value === value);

function subscribe(callback: () => void) {
  window.addEventListener('storage', callback);
  window.addEventListener('climax-language', callback);
  return () => {
    window.removeEventListener('storage', callback);
    window.removeEventListener('climax-language', callback);
  };
}

/** Change the language on this device. It also works before anyone has signed in. */
export function chooseLanguage(language: string) {
  if (!isLanguage(language)) return;
  window.localStorage.setItem(storageKey, language);
  window.dispatchEvent(new Event('climax-language'));
}

/** Text in the language chosen on this device, or else the one saved in the account. */
export function useLabels() {
  const chosen = useSyncExternalStore(subscribe, () => window.localStorage.getItem(storageKey), () => null);
  const signedIn = typeof window !== 'undefined' && Boolean(window.localStorage.getItem('climax_access_token'));
  const saved = useCurrentUser(signedIn).data?.preferred_language;
  const language: Language = isLanguage(chosen) ? chosen : isLanguage(saved) ? saved : 'en';

  /** Text with no translation, such as a title someone typed, is returned unchanged. */
  const t = (text: string, values: Record<string, string | number> = {}) => (
    (dictionaries[language][text] ?? text).replace(/\{(\w+)\}/g, (match, name) => String(values[name] ?? match))
  );
  /** "1 station" or "3 stations" in English. Other languages use one phrase for both. */
  const counted = (value: number, noun: string) => language === 'en' ? count(value, noun) : t(`{count} ${noun}`, { count: value });
  const format = (value: string | Date, options: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat(locales[language], options).format(new Date(value));
  const date = (value: string) => format(value, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
  return { language, t, counted, format, date };
}
