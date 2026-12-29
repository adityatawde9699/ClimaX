'use client';

import { useState } from 'react';
import { SeverityIndicator, TierBadge } from '@/components/ui';
import { humanize } from '@/lib/format';
import { useLabels } from '@/lib/labels';

export type AIAnalysis = { category: string; confidence: number; severity: string; reasoningSteps: string[]; disclaimer: string; plumeBbox?: [number, number, number, number] };

export function AIAnalysisCard({ analysis }: { analysis: AIAnalysis }) {
  const { t } = useLabels();
  const [expanded, setExpanded] = useState(false);
  return <section className="panel p-5">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div><TierBadge tier="INFERRED"/><p className="panel-title mt-3">{t(humanize(analysis.category))}</p><p className="text-[13px] text-ink-2">{t('{percent}% confidence', { percent: Math.round(analysis.confidence * 100) })}</p></div>
      <SeverityIndicator severity={analysis.severity}/>
    </div>
    {analysis.plumeBbox && <div className="relative mt-4 h-28 overflow-hidden rounded-lg border border-line bg-sunken"><div className="absolute border border-accent" style={{ left: `${analysis.plumeBbox[0] * 100}%`, top: `${analysis.plumeBbox[1] * 100}%`, width: `${(analysis.plumeBbox[2] - analysis.plumeBbox[0]) * 100}%`, height: `${(analysis.plumeBbox[3] - analysis.plumeBbox[1]) * 100}%` }}/></div>}
    <button type="button" aria-expanded={expanded} onClick={() => setExpanded(!expanded)} className="text-link mt-4">{t(expanded ? 'Hide evidence' : 'Show evidence')}</button>
    {expanded && <ul className="mt-3 list-disc space-y-1 pl-5 text-sm text-ink-2">{analysis.reasoningSteps.map((step) => <li key={step}>{step}</li>)}</ul>}
    <p className="mt-4 text-xs leading-4 text-ink-3">{t(analysis.disclaimer)}</p>
  </section>;
}
