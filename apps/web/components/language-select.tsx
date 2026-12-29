'use client';

import { Languages } from 'lucide-react';
import { chooseLanguage, languages, useLabels } from '@/lib/labels';

/** Each language is listed in its own script, so people can find theirs whatever is showing now. */
export function LanguageSelect() {
  const { language, t } = useLabels();
  return <label className="flex h-9 items-center gap-1.5 rounded-lg pl-2 text-ink-2 transition-colors focus-within:bg-raised hover:bg-raised hover:text-ink"><Languages aria-hidden="true" size={16} className="shrink-0"/><span className="sr-only">{t('Language')}</span><select value={language} onChange={(event) => chooseLanguage(event.target.value)} className="h-full cursor-pointer rounded-lg bg-transparent pr-1 text-[13px]">{languages.map((item) => <option key={item.value} value={item.value} lang={item.value} className="bg-card text-ink">{item.label}</option>)}</select></label>;
}
