import type { ReactNode } from 'react';
import { aqiBands } from '@/lib/aqi';

/** Sign-in and registration beside the scale every reading in the app is measured on. */
export function AuthLayout({ children }: { children: ReactNode }) {
  return <main className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
    <div className="flex items-center justify-center px-4 py-10 sm:px-8">{children}</div>
    <aside className="hidden flex-col border-l border-line bg-sunken p-10 lg:flex xl:p-16">
      <h2 className="text-base font-medium text-ink">How to read the air</h2>
      <p className="mt-1 text-sm text-ink-2">India’s National Air Quality Index, set by the CPCB</p>
      <ol className="mt-8 flex max-h-[640px] flex-1 flex-col gap-1">{[...aqiBands].reverse().map((band) => <li key={band.label} className="flex min-h-[72px] flex-1 items-stretch gap-5"><i aria-hidden="true" className="w-2 rounded-[2px]" style={{ background: band.color }}/><div className="grid flex-1 grid-cols-[88px_1fr] items-center gap-4 border-b border-line"><span className="font-mono text-sm tabular-nums text-ink-2">{band.range}</span><span><span className="block text-lg font-medium leading-6 text-ink">{band.label}</span><span className="block text-[13px] leading-5 text-ink-2">{band.impact}</span></span></div></li>)}</ol>
    </aside>
  </main>;
}
