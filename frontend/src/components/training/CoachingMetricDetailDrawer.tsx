'use client';

import { Check, ArrowRight } from 'lucide-react';
import { OwnerSideDrawer } from '@/features/owner-portfolio/overview/OwnerSideDrawer';
import { cn } from '@/lib/utils';
import type { CoachingMetricDetailContent } from '@/features/training/coachingMetricDetail';
import { scoreBarColor, scoreTone } from '@/components/training/practiceAnalysisShared';

export function CoachingMetricDetailDrawer({
  open,
  onClose,
  detail,
}: {
  open: boolean;
  onClose: () => void;
  detail: CoachingMetricDetailContent | null;
}) {
  if (!detail) return null;

  return (
    <OwnerSideDrawer
      open={open}
      onClose={onClose}
      title={detail.label}
      subtitle={`${detail.score} / 100 · dimension detail`}
      widthClassName="max-w-xl"
    >
      <div className="space-y-6">
        <div>
          <div className="mb-2 flex items-center justify-between gap-3">
            <span className="text-[11px] font-semibold uppercase tracking-[0.08em] text-[color:var(--t2)]">
              Your score
            </span>
            <span className={cn('text-[22px] font-bold tabular-nums', scoreTone(detail.score))}>
              {detail.score}
            </span>
          </div>
          <div className="h-2.5 overflow-hidden rounded-full bg-[color:var(--s2)]">
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.max(0, Math.min(100, detail.score))}%`,
                background: scoreBarColor(detail.score),
              }}
            />
          </div>
          <p className="mt-3 text-[13px] leading-relaxed text-[color:var(--t2)]">{detail.summary}</p>
        </div>

        {detail.sections.map((section) => (
          <section key={section.title} className="space-y-2.5">
            <div>
              <h3 className="text-[12px] font-semibold text-[color:var(--t1)]">{section.title}</h3>
              {section.subtitle ? (
                <p className="mt-0.5 text-[11px] text-[color:var(--t3)]">{section.subtitle}</p>
              ) : null}
            </div>
            <ul className="space-y-2">
              {section.items.map((item, idx) => (
                <li
                  key={idx}
                  className={cn(
                    'rounded-xl border border-[color:var(--line2)] px-3.5 py-3 text-[13px] leading-relaxed text-[color:var(--t1)]',
                    section.variant === 'strength' && 'border-emerald-500/20 bg-emerald-500/[0.06]',
                    section.variant === 'growth' && 'border-amber-500/20 bg-amber-500/[0.06]',
                    section.variant === 'quote' && 'bg-[color:var(--s2)]/60',
                  )}
                >
                  {section.variant === 'strength' ? (
                    <span className="flex items-start gap-2.5">
                      <Check className="mt-0.5 size-4 shrink-0 text-emerald-400" aria-hidden />
                      <span className="whitespace-pre-wrap">{item}</span>
                    </span>
                  ) : section.variant === 'growth' ? (
                    <span className="flex items-start gap-2.5">
                      <ArrowRight className="mt-0.5 size-4 shrink-0 text-amber-400" aria-hidden />
                      <span className="whitespace-pre-wrap">{item}</span>
                    </span>
                  ) : (
                    <span className="whitespace-pre-wrap">{item}</span>
                  )}
                </li>
              ))}
            </ul>
          </section>
        ))}
      </div>
    </OwnerSideDrawer>
  );
}
