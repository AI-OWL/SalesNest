'use client';

import { Users, MapPin, Swords, Rocket, AlertCircle, Mic2 } from 'lucide-react';
import { cn } from '@/lib/utils';
import { ResearchMindMap } from './ResearchMindMap';

function str(v: unknown): string {
  if (typeof v === 'string') return v;
  if (v == null) return '';
  return JSON.stringify(v);
}

function arrObj(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? (v as Record<string, unknown>[]) : [];
}

function arrStr(v: unknown): string[] {
  return Array.isArray(v) ? (v as string[]) : [];
}

export function ResearchLocalSalesPanel({
  local,
  locationLabel,
}: {
  local: Record<string, unknown>;
  locationLabel?: string;
}) {
  if (local.error) {
    return (
      <div
        className="flex gap-3 rounded-2xl border border-amber-500/35 bg-amber-500/10 px-4 py-3 text-sm text-amber-950 dark:text-amber-100"
        role="alert"
      >
        <AlertCircle className="mt-0.5 h-5 w-5 shrink-0" aria-hidden />
        <div>
          <p className="font-semibold">Local intelligence layer incomplete</p>
          <p className="mt-1 text-amber-950/90 dark:text-amber-100/90">{str(local.error)}</p>
          <p className="mt-2 text-xs opacity-90">
            Try again — large models can time out. Ensure <code className="rounded bg-black/5 px-1">OPENAI_API_KEY</code>{' '}
            is set and consider retrying &quot;Run intelligence&quot;.
          </p>
        </div>
      </div>
    );
  }

  const label = locationLabel || str(local.local_market_label) || 'Your market';

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
        <MapPin className="h-4 w-4 text-sky-600 dark:text-sky-400" aria-hidden />
        <span>
          Local lens: <strong className="text-foreground">{label}</strong>
        </span>
      </div>

      {local.local_market_summary ? (
        <div
          className={cn(
            'rounded-2xl border border-sky-500/25 bg-gradient-to-br from-sky-500/10 to-transparent p-5',
            'dark:from-sky-500/14',
          )}
        >
          <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-sky-800 dark:text-sky-300">
            Local market — how demand works here
          </h3>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-relaxed text-foreground/90">{str(local.local_market_summary)}</p>
        </div>
      ) : null}

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-emerald-500/25 bg-emerald-500/[0.06] p-5 dark:bg-emerald-950/20">
          <h3 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-emerald-800 dark:text-emerald-300">
            <Rocket className="h-4 w-4" aria-hidden />
            What to push on the floor
          </h3>
          <ul className="mt-3 space-y-2">
            {arrStr(local.what_to_sell_and_why).map((x) => (
              <li
                key={x}
                className="flex gap-2 rounded-lg border border-emerald-500/15 bg-background/60 px-3 py-2 text-sm text-foreground/95 dark:bg-background/20"
              >
                <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500" />
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-violet-500/25 bg-violet-500/[0.06] p-5 dark:bg-violet-950/25">
          <h3 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-violet-800 dark:text-violet-300">
            <Users className="h-4 w-4" aria-hidden />
            Who to target
          </h3>
          <ul className="mt-3 space-y-3">
            {arrObj(local.ideal_buyer_personas).map((row, i) => (
              <li key={i} className="rounded-xl border border-violet-500/20 bg-background/50 p-3 text-sm dark:bg-background/15">
                <p className="font-semibold text-foreground">{str(row.persona_name)}</p>
                <p className="mt-1 text-xs leading-relaxed text-muted-foreground">{str(row.who_they_are)}</p>
                <p className="mt-1 text-xs text-foreground/85">
                  <span className="font-medium">Models:</span> {str(row.likely_models)}
                </p>
                <p className="mt-0.5 text-xs text-foreground/85">
                  <span className="font-medium">Message:</span> {str(row.messaging_hooks)}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">{str(row.where_to_find_them)}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <div className="rounded-2xl border border-border/70 bg-card p-5 shadow-sm">
          <h3 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-foreground">
            <Swords className="h-4 w-4 text-rose-600 dark:text-rose-400" aria-hidden />
            Established competitors (local)
          </h3>
          <ul className="mt-3 space-y-3">
            {arrObj(local.established_local_competitors).map((row, i) => (
              <li key={i} className="rounded-xl border border-border/60 bg-muted/20 p-3 text-sm dark:bg-muted/10">
                <p className="font-semibold text-foreground">{str(row.brand)}</p>
                <p className="mt-1 text-xs text-muted-foreground">{str(row.showroom_threat)}</p>
                <p className="mt-1 text-xs">{str(row.typical_cross_shop)}</p>
                <p className="mt-1 text-xs font-medium text-primary">{str(row.counter_positioning)}</p>
              </li>
            ))}
          </ul>
        </div>

        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/[0.05] p-5 dark:bg-amber-950/15">
          <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-amber-900 dark:text-amber-200">
            Emerging & new entrants
          </h3>
          <ul className="mt-3 space-y-3">
            {arrObj(local.emerging_local_competitors).map((row, i) => (
              <li key={i} className="rounded-xl border border-amber-500/25 bg-background/60 p-3 text-sm dark:bg-background/10">
                <p className="font-semibold text-foreground">{str(row.brand_or_model)}</p>
                <p className="mt-1 text-xs text-muted-foreground">{str(row.why_emerging_here)}</p>
                <p className="mt-1 text-xs">{str(row.local_signal)}</p>
                <p className="mt-1 text-xs font-medium text-foreground">{str(row.recommended_response)}</p>
              </li>
            ))}
          </ul>
        </div>
      </div>

      {arrObj(local.operational_improvements).length > 0 ? (
        <div className="rounded-2xl border border-cyan-500/25 bg-cyan-500/[0.05] p-5 dark:bg-cyan-950/20">
          <h3 className="text-[11px] font-bold uppercase tracking-[0.12em] text-cyan-800 dark:text-cyan-300">
            What to improve (operations)
          </h3>
          <ul className="mt-3 space-y-2">
            {arrObj(local.operational_improvements).map((row, i) => (
              <li key={i} className="rounded-lg border border-cyan-500/20 bg-background/50 px-3 py-2 text-sm dark:bg-background/15">
                <span className="font-semibold">{str(row.area)}</span>
                <span className="text-muted-foreground"> — {str(row.observation)}</span>
                <p className="mt-1 text-xs">
                  <span className="font-medium text-foreground">Fix:</span> {str(row.recommended_fix)}
                </p>
                <p className="text-xs text-muted-foreground">{str(row.expected_uplift)}</p>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {arrStr(local.coaching_and_huddles).length > 0 ? (
        <div className="rounded-2xl border border-primary/25 bg-primary/5 p-5">
          <h3 className="flex items-center gap-2 text-[11px] font-bold uppercase tracking-[0.12em] text-primary">
            <Mic2 className="h-4 w-4" aria-hidden />
            Floor coaching & huddles
          </h3>
          <ul className="mt-3 space-y-2">
            {arrStr(local.coaching_and_huddles).map((x) => (
              <li key={x} className="flex gap-2 text-sm text-foreground/90">
                <span className="text-primary">•</span>
                <span>{x}</span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      {arrStr(local.risks_blind_spots_local).length > 0 ? (
        <div className="rounded-xl border border-destructive/20 bg-destructive/5 px-4 py-3 text-sm text-destructive">
          <p className="font-semibold">Local risks & blind spots</p>
          <ul className="mt-2 list-disc space-y-1 pl-5">
            {arrStr(local.risks_blind_spots_local).map((x) => (
              <li key={x}>{x}</li>
            ))}
          </ul>
        </div>
      ) : null}

      <ResearchMindMap mindMap={local.mind_map} />
    </div>
  );
}
