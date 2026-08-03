'use client';

import { X, Bot } from 'lucide-react';
import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip as RechartsTooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Button } from '@/components/ui/button';
import { skillMatrixScoreClass } from '@/features/hatch-admin/lib/skillMatrixScoreClass';
import type { RepDetail } from '@/features/hatch-admin/types/commandCenterTypes';
import { SKILL_RADAR_DIMENSIONS } from '@/features/hatch-admin/types/commandCenterTypes';
import { cn } from '@/lib/utils';
import { humanizeDisplayText } from '@/lib/copy/humanize';

export type RepDetailDrawerProps = {
  rep: RepDetail | null;
  onClose: () => void;
};

export function RepDetailDrawer({ rep, onClose }: RepDetailDrawerProps) {
  const open = rep != null;

  return (
    <>
      {open ? (
        <button
          type="button"
          className="fixed inset-0 z-40 bg-black/50 backdrop-blur-md"
          aria-label="Close panel"
          onClick={onClose}
        />
      ) : null}
      <div
        className={cn(
          'fixed right-0 top-0 z-50 flex h-full w-full max-w-[480px] flex-col border-l border-border bg-card shadow-2xl transition-transform duration-300',
          open ? 'translate-x-0' : 'translate-x-full pointer-events-none',
        )}
        aria-hidden={!open}
      >
        {rep ? (
          <>
            <div className="flex items-start justify-between gap-3 border-b border-border px-5 py-4">
              <div className="flex min-w-0 items-center gap-3">
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-muted text-sm font-bold text-foreground">
                  {rep.initials}
                </div>
                <div className="min-w-0">
                  <h2 className="truncate text-xl font-bold text-foreground">{rep.name}</h2>
                  <p className="mt-0.5 text-xs text-[color:var(--t2)]">
                    {rep.role} · {rep.moduleLabel} · {rep.sessionsCount} sessions
                  </p>
                </div>
              </div>
              <Button type="button" variant="ghost" size="icon" className="shrink-0 rounded-full" onClick={onClose}>
                <X className="h-4 w-4" />
              </Button>
            </div>

            <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">
              <section>
                <h3 className="text-xs font-bold uppercase tracking-widest text-[color:var(--t2)]">Skill scores</h3>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  {SKILL_RADAR_DIMENSIONS.map((d) => {
                    const v = rep.dimensions[d];
                    return (
                      <div key={d} className="rounded-lg border border-border bg-muted/30 px-2 py-2">
                        <p className="text-[10px] font-medium text-[color:var(--t2)]">{d}</p>
                        <span className={cn('mt-1 inline-flex rounded-md px-2 py-0.5 text-xs font-bold', skillMatrixScoreClass(v))}>
                          {v}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </section>

              <section className="mt-8">
                <h3 className="text-xs font-bold uppercase tracking-widest text-[color:var(--t2)]">Performance trend</h3>
                <div className="mt-3 h-36 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={rep.session_history.map((s, i) => ({ ...s, i }))}>
                      <XAxis dataKey="label" tick={{ fontSize: 10 }} stroke="hsl(var(--muted-foreground))" />
                      <YAxis hide domain={[0, 100]} />
                      <RechartsTooltip
                        contentStyle={{
                          background: 'hsl(var(--popover))',
                          border: '1px solid hsl(var(--border))',
                          borderRadius: 8,
                          fontSize: 12,
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="score"
                        stroke="hsl(var(--primary))"
                        fill="hsl(var(--primary))"
                        fillOpacity={0.15}
                        strokeWidth={2}
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </section>

              <section className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-nestGreen">
                    <span className="h-1.5 w-1.5 rounded-full bg-nestGreen" aria-hidden />
                    Strengths
                  </h3>
                  <ul className="space-y-2 text-sm text-[color:var(--t1)]">
                    {rep.strengths.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
                <div>
                  <h3 className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-destructive">
                    <span className="h-1.5 w-1.5 rounded-full bg-destructive" aria-hidden />
                    Gaps
                  </h3>
                  <ul className="space-y-2 text-sm text-[color:var(--t1)]">
                    {rep.gaps.map((s) => (
                      <li key={s}>{s}</li>
                    ))}
                  </ul>
                </div>
              </section>

              <section className="mt-8">
                <h3 className="text-xs font-bold uppercase tracking-widest text-muted-foreground">Recent sessions</h3>
                <ul className="mt-3 space-y-2">
                  {rep.recent_sessions.map((s) => (
                    <li
                      key={`${s.title}-${s.date}`}
                      className="flex flex-col gap-1 rounded-lg border border-border bg-muted/20 px-3 py-2 text-sm sm:flex-row sm:items-center sm:justify-between"
                    >
                      <span className="min-w-0 truncate font-medium text-foreground">{s.title}</span>
                      <div className="flex items-center justify-between gap-2 sm:justify-end">
                      <span className="shrink-0 text-xs text-muted-foreground">{s.date}</span>
                        <span
                          className={cn(
                            'shrink-0 rounded-md px-2 py-0.5 text-xs font-bold',
                            skillMatrixScoreClass(s.score),
                          )}
                        >
                          {s.score}
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              </section>

              <section className="mt-8 rounded-xl border border-border bg-muted/20 p-4">
                <div className="mb-2 flex items-center gap-2 text-xs font-bold uppercase tracking-widest text-muted-foreground">
                  <Bot className="h-4 w-4 text-primary" aria-hidden />
                  Hatch coaching notes
                </div>
                <p className="text-sm italic leading-relaxed text-muted-foreground">{humanizeDisplayText(rep.ai_coaching_notes)}</p>
              </section>
            </div>
          </>
        ) : null}
      </div>
    </>
  );
}
