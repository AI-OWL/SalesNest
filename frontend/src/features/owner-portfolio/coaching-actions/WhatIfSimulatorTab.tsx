'use client';

import { useEffect, useMemo, useState } from 'react';
import { CircleDollarSign, Clock3, FlaskConical, Save, Trash2, TrendingUp } from 'lucide-react';
import { CardHeading } from '@/components/analytics/analyticsUi';
import {
  OWNER_TABLE_SHELL_CLASS,
  PeopleKpiRow,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import {
  AnimatedTableRow,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/animated-table';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { SETTINGS_PRIMARY_BUTTON } from '@/components/settings/settingsFormTokens';
import { cn } from '@/lib/utils';
import { OwnerSelect } from '@/features/owner-portfolio/OwnerSelect';
import {
  formatMoneyShort,
  projectWhatIf,
  type CoachingActionsModel,
  type SavedWhatIfScenario,
} from '@/features/owner-portfolio/coaching-actions/model';

const LS_KEY = 'owner-coaching-whatif-scenarios';
const HOUR_PRESETS = [0, 2, 4, 6, 8, 12] as const;

function loadSaved(): SavedWhatIfScenario[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as SavedWhatIfScenario[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function persistSaved(rows: SavedWhatIfScenario[]) {
  try {
    localStorage.setItem(LS_KEY, JSON.stringify(rows));
  } catch {
    /* ignore quota */
  }
}

function hoursLabel(h: number) {
  return Number.isInteger(h) ? String(h) : h.toFixed(1);
}

export function WhatIfSimulatorTab({ model }: { model: CoachingActionsModel }) {
  const defaultStoreId = model.stores[0]?.id ?? '';
  const [storeId, setStoreId] = useState(defaultStoreId);
  const [hours, setHours] = useState(2);
  const [saved, setSaved] = useState<SavedWhatIfScenario[]>([]);

  useEffect(() => {
    setSaved(loadSaved());
  }, []);

  const activeStoreId = storeId || defaultStoreId;

  const projection = useMemo(
    () =>
      projectWhatIf(model, {
        storeId: activeStoreId,
        coachingHoursPerWeek: hours,
      }),
    [model, activeStoreId, hours],
  );

  const storeName = model.stores.find((s) => s.id === activeStoreId)?.name ?? 'Store';
  const hypothetical = `Add ${hoursLabel(hours)} hours/week coaching at ${storeName}`;

  const saveScenario = () => {
    const next: SavedWhatIfScenario = {
      id: `sc-${Date.now()}`,
      label: hypothetical,
      store: storeName,
      coachingHoursPerWeek: hours,
      projection,
      savedAt: new Date().toISOString().slice(0, 10),
    };
    const rows = [next, ...saved].slice(0, 8);
    setSaved(rows);
    persistSaved(rows);
  };

  const removeScenario = (id: string) => {
    const rows = saved.filter((s) => s.id !== id);
    setSaved(rows);
    persistSaved(rows);
  };

  const loadScenario = (sc: SavedWhatIfScenario) => {
    const match = model.stores.find((s) => s.name === sc.store);
    if (match) setStoreId(match.id);
    setHours(sc.coachingHoursPerWeek);
  };

  if (model.stores.length === 0) {
    return (
      <PeopleEmptyState
        icon={FlaskConical}
        title="No stores to simulate"
        detail="Add rooftops to the portfolio, then run a coaching what if here."
      />
    );
  }

  return (
    <div className="space-y-8">
      <div className="min-w-0 max-w-2xl">
        <p className="text-[12px] font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]">
          Simulator
        </p>
        <h2 className="mt-1 text-[20px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
          What if you add coaching hours?
        </h2>
        <p className="mt-1.5 text-[14px] leading-relaxed text-[color:var(--t2)]">
          Pick a store and hours. See projected readiness, revenue, and timeframe — then save
          scenarios to compare.
        </p>
      </div>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Readiness improvement',
            value:
              projection.readinessLiftPct != null
                ? `+${projection.readinessLiftPct}%`
                : '—',
            caption: 'Projected lift from added coaching',
            icon: TrendingUp,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
            valueClassName:
              projection.readinessLiftPct != null ? 'text-[color:var(--blue)]' : undefined,
          },
          {
            title: 'Revenue impact',
            value:
              projection.revenueImpact != null
                ? formatMoneyShort(projection.revenueImpact)
                : '—',
            caption:
              projection.revenueImpact != null
                ? 'Projected monthly · not a guarantee'
                : 'Needs a connected revenue feed',
            icon: CircleDollarSign,
            iconShell: WORKSPACE_KPI_ICON_SHELL.amber,
          },
          {
            title: 'Timeframe',
            value:
              projection.timeframeWeeks != null
                ? `~${projection.timeframeWeeks} wk`
                : '—',
            caption: 'Estimate to realize most of the lift',
            icon: Clock3,
            iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
          },
        ]}
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-[13px] text-[color:var(--t2)]">
          Running:{' '}
          <span className="font-semibold text-[color:var(--t1)]">{hypothetical}</span>
        </p>
        <button
          type="button"
          onClick={saveScenario}
          className={cn(SETTINGS_PRIMARY_BUTTON, 'inline-flex shrink-0 items-center gap-1.5')}
        >
          <Save className="size-3.5" aria-hidden />
          Save scenario
        </button>
      </div>

      <section
        aria-label="Simulator controls"
        className="grid gap-6 border-b border-[color:var(--line2)] pb-7 sm:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] sm:items-end"
      >
        <div className="min-w-0">
          <label className="mb-1.5 block text-[12px] font-semibold text-[color:var(--t2)]">
            Store
          </label>
          <OwnerSelect
            value={activeStoreId}
            onValueChange={setStoreId}
            options={model.stores.map((s) => ({ value: s.id, label: s.name }))}
            placeholder="Select store"
            searchPlaceholder="Search stores…"
            className="w-full"
            ariaLabel="Store for what-if"
          />
        </div>

        <div className="min-w-0">
          <div className="mb-2 flex items-baseline justify-between gap-2">
            <label className="text-[12px] font-semibold text-[color:var(--t2)]">
              Coaching hours / week
            </label>
            <span className="text-[22px] font-bold tabular-nums tracking-[-0.03em] text-[color:var(--blue)]">
              {hoursLabel(hours)}
              <span className="ml-0.5 text-[13px] font-semibold text-[color:var(--t2)]">h</span>
            </span>
          </div>
          <input
            type="range"
            min={0}
            max={12}
            step={0.5}
            value={hours}
            onChange={(e) => setHours(Number(e.target.value))}
            className="h-2 w-full cursor-pointer accent-[color:var(--blue)]"
            aria-label="Coaching hours per week"
          />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {HOUR_PRESETS.map((h) => (
              <button
                key={h}
                type="button"
                onClick={() => setHours(h)}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-[12px] font-semibold tabular-nums transition-colors',
                  hours === h
                    ? 'border-[color:var(--blue)] bg-[color:var(--blue)] text-white'
                    : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {h}h
              </button>
            ))}
          </div>
        </div>
      </section>

      <p className="max-w-3xl text-[14px] leading-relaxed text-[color:var(--t1)]/85">
        {projection.narrative}
      </p>

      <div className="space-y-3 border-t border-[color:var(--line2)] pt-6">
        <CardHeading
          icon={Save}
          iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
          title="Saved scenarios"
          subtitle="Compare side by side. Click a row to reload it into the simulator."
        />

        {saved.length === 0 ? (
          <PeopleEmptyState
            icon={Save}
            title="No saved scenarios"
            detail="Save the current what if to compare it with others."
          />
        ) : (
          <div className={OWNER_TABLE_SHELL_CLASS}>
            <div className="overflow-x-auto">
              <Table
                className="min-w-[720px] text-left"
                containerClassName="overflow-visible"
              >
                <TableHeader>
                  <TableRow className="hover:bg-transparent">
                    <TableHead className="h-12 min-w-[220px] px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      Hypothetical
                    </TableHead>
                    <TableHead className="h-12 px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      Readiness
                    </TableHead>
                    <TableHead className="h-12 px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      Revenue
                    </TableHead>
                    <TableHead className="h-12 px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      Timeframe
                    </TableHead>
                    <TableHead className="h-12 px-4 text-[13px] font-semibold text-[color:var(--t1)]">
                      Saved
                    </TableHead>
                    <TableHead className="h-12 w-12 px-2">
                      <span className="sr-only">Remove</span>
                    </TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody key={saved.length}>
                  {saved.map((sc, i) => (
                    <AnimatedTableRow
                      key={sc.id}
                      index={i}
                      className="cursor-pointer"
                      onClick={() => loadScenario(sc)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          loadScenario(sc);
                        }
                      }}
                      tabIndex={0}
                      role="button"
                      aria-label={`Load ${sc.label}`}
                    >
                      <TableCell className="px-4 py-3.5">
                        <p className="max-w-[320px] truncate text-[15px] font-semibold text-[color:var(--t1)]">
                          {sc.label}
                        </p>
                        <p className="mt-0.5 truncate text-[13px] text-[color:var(--t1)]/75">
                          {sc.store} · {hoursLabel(sc.coachingHoursPerWeek)}h / week
                        </p>
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-[15px] font-semibold tabular-nums text-[color:var(--blue)]">
                        {sc.projection.readinessLiftPct != null
                          ? `+${sc.projection.readinessLiftPct}%`
                          : '—'}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-[15px] font-semibold tabular-nums text-[color:var(--t1)]">
                        {sc.projection.revenueImpact != null
                          ? formatMoneyShort(sc.projection.revenueImpact)
                          : '—'}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-[15px] tabular-nums text-[color:var(--t1)]">
                        {sc.projection.timeframeWeeks != null
                          ? `~${sc.projection.timeframeWeeks}w`
                          : '—'}
                      </TableCell>
                      <TableCell className="px-4 py-3.5 text-[15px] tabular-nums text-[color:var(--t1)]/75">
                        {sc.savedAt}
                      </TableCell>
                      <TableCell className="px-2 py-3.5">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            removeScenario(sc.id);
                          }}
                          className="rounded-lg p-2 text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                          aria-label={`Remove ${sc.label}`}
                        >
                          <Trash2 className="size-4" aria-hidden />
                        </button>
                      </TableCell>
                    </AnimatedTableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
            <p className="border-t border-[color:var(--line2)] px-4 py-3.5 text-[14px] text-muted-foreground sm:px-5">
              Showing{' '}
              <span className="font-medium tabular-nums text-foreground">{saved.length}</span> of{' '}
              <span className="font-medium tabular-nums text-foreground">{saved.length}</span>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
