'use client';

import Link from 'next/link';
import { Sparkle } from '@phosphor-icons/react';
import type { AIRecommendation, AIRecommendationSeverity } from '@/lib/types/lab';
import { cn } from '@/lib/utils';

function severityStyle(s: AIRecommendationSeverity): {
  borderLeft: string;
  border: string;
  bg: string;
  accent: string;
  iconBg: string;
} {
  if (s === 'signal') {
    return {
      borderLeft: '3px solid var(--signal)',
      border: '1px solid var(--signal-border)',
      bg: 'var(--signal-05)',
      accent: 'var(--signal)',
      iconBg: 'var(--signal-10)',
    };
  }
  if (s === 'pivot') {
    return {
      borderLeft: '3px solid var(--pivot)',
      border: '1px solid var(--pivot-border)',
      bg: 'var(--pivot-05)',
      accent: 'var(--pivot)',
      iconBg: 'var(--pivot-10)',
    };
  }
  return {
    borderLeft: '3px solid var(--info)',
    border: '1px solid var(--info-border)',
    bg: 'var(--info-10)',
    accent: 'var(--info)',
    iconBg: 'var(--info-20)',
  };
}

export function AIRecommendations({ recommendations }: { recommendations: AIRecommendation[] }) {
  return (
    <section
      className="flex flex-col rounded-[13px] border"
      style={{ background: 'var(--bg-1)', borderColor: 'var(--lab-bdr-1)' }}
    >
      <div className="flex flex-col gap-2 border-b border-border px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
        <div>
          <h2 className="font-[family-name:var(--font-display)] text-base font-bold text-foreground">What to build next</h2>
          <p className="text-[13px] text-muted-foreground">AI recommendations from your Company DNA</p>
        </div>
        <span
          className="inline-flex w-fit items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wide"
          style={{ background: 'var(--lab-sig-10)', color: 'var(--lab-sig)', border: '1px solid var(--lab-sig-border)' }}
        >
          <Sparkle className="h-3.5 w-3.5" weight="fill" aria-hidden />
          AI
        </span>
      </div>
      <div className="flex flex-col gap-2 p-4 sm:p-5">
        {recommendations.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">No recommendations right now — refresh Company DNA for new signals.</p>
        ) : (
          recommendations.map((r) => {
            const st = severityStyle(r.severity);
            return (
              <article
                key={r.id}
                className={cn('lab-ai-rec-card rounded-r-xl p-3 sm:p-3.5')}
                style={{
                  borderLeft: st.borderLeft,
                  borderTop: st.border,
                  borderRight: st.border,
                  borderBottom: st.border,
                  background: st.bg,
                  borderTopLeftRadius: 0,
                  borderBottomLeftRadius: 0,
                }}
              >
                <div className="flex gap-3">
                  <div
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full"
                    style={{ background: st.iconBg, color: st.accent }}
                  >
                    <Sparkle className="h-4 w-4" weight="duotone" aria-hidden />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-bold text-foreground">{r.title}</p>
                    <p className="mt-1 text-[13px] leading-snug text-muted-foreground">{r.body}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground">{r.source}</p>
                    <Link
                      href={r.ctaHref}
                      className="mt-2 inline-flex items-center gap-1 text-sm font-bold focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2 focus-visible:ring-offset-background focus-visible:ring-[var(--lab-sig)]"
                      style={{ color: st.accent }}
                    >
                      {r.ctaLabel} →
                    </Link>
                  </div>
                </div>
              </article>
            );
          })
        )}
      </div>
    </section>
  );
}
