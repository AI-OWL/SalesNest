'use client';

import { useEffect, useMemo, useState } from 'react';
import { Clock3, FlaskConical, Save, Sparkles, Trash2, TrendingUp } from 'lucide-react';
import { CardHeading } from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import {
  OWNER_TABLE_SHELL_CLASS,
  TeamTableCell,
  TeamTableDataRow,
  TeamTableHeadCell,
  TeamTableHeadRow,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import {
  Table,
  TableBody,
  TableHeader,
} from '@/components/ui/animated-table';
import { PeopleEmptyState } from '@/features/owner-portfolio/people-readiness/peopleUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { cn } from '@/lib/utils';
import {
  formatMoneyShort,
  projectWhatIf,
  type CoachingActionsModel,
  type SavedWhatIfScenario,
} from '@/features/owner-portfolio/coaching-actions/model';

const LS_KEY = 'owner-coaching-whatif-scenarios';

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

function ResultTile({
  icon: Icon,
  label,
  value,
  note,
  emphasize,
}: {
  icon: typeof TrendingUp;
  label: string;
  value: string;
  note: string;
  emphasize?: boolean;
}) {
  return (
    <div className="rounded-[11px] border border-[color:var(--line2)] bg-[color:var(--s2)]/55 px-4 py-4">
      <div className="flex items-center gap-2">
        <span
          className={cn(
            'inline-flex size-7 items-center justify-center rounded-[7px]',
            emphasize
              ? 'bg-[color:color-mix(in_oklab,var(--blue)_14%,transparent)] text-[color:var(--blue)]'
              : 'bg-[color:var(--s4)] text-[color:var(--t2)]',
          )}
        >
          <Icon className="size-3.5" aria-hidden />
        </span>
        <p className="text-[12px] font-semibold text-[color:var(--t2)]">{label}</p>
      </div>
      <p
        className={cn(
          'mt-3 text-[28px] font-bold tabular-nums leading-none tracking-[-0.03em]',
          emphasize ? 'text-[color:var(--blue)]' : 'text-[color:var(--t1)]',
        )}
      >
        {value}
      </p>
      <p className="mt-2 text-[12px] leading-snug text-[color:var(--t2)]">{note}</p>
    </div>
  );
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
      <PeoplePanel>
        <PeopleEmptyState
          icon={FlaskConical}
          title="No stores to simulate"
          detail="Add rooftops to the portfolio, then run a coaching what if here."
        />
      </PeoplePanel>
    );
  }

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="max-w-2xl text-[13px] leading-relaxed text-[color:var(--t2)]">
        Model a coaching change for one store: projected readiness, revenue, and timeframe. Save
        scenarios to compare them.
      </p>

      <PeoplePanel>
        <CardHeading
          icon={FlaskConical}
          iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
          title="What If Simulator"
          action={
            <button
              type="button"
              onClick={saveScenario}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-3.5 py-2 text-[13px] font-semibold text-white transition-colors',
                'bg-[color:var(--blue)] hover:brightness-110',
              )}
            >
              <Save className="size-3.5" aria-hidden />
              Save scenario
            </button>
          }
        />

        <div className="mt-4 rounded-[10px] border border-[color:var(--line2)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))] px-4 py-3">
          <p className="text-[12px] font-medium text-[color:var(--t2)]">Current hypothetical</p>
          <p className="mt-0.5 text-[15px] font-semibold leading-snug text-[color:var(--t1)]">
            {hypothetical}
          </p>
        </div>

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <label className="text-[12px] font-semibold text-[color:var(--t2)]">Store</label>
            <Select value={activeStoreId} onValueChange={setStoreId}>
              <SelectTrigger className="mt-1.5 h-10 w-full text-[13px] text-[color:var(--t1)]">
                <SelectValue placeholder="Select store" />
              </SelectTrigger>
              <SelectContent>
                {model.stores.map((s) => (
                  <SelectItem key={s.id} value={s.id}>
                    {s.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          <div>
            <div className="flex items-baseline justify-between gap-2">
              <label className="text-[12px] font-semibold text-[color:var(--t2)]">
                Coaching hours / week
              </label>
              <span className="text-[18px] font-bold tabular-nums tracking-[-0.02em] text-[color:var(--blue)]">
                {hoursLabel(hours)}h
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={0.5}
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              className="mt-3 h-2 w-full cursor-pointer accent-[color:var(--blue)]"
              aria-label="Coaching hours per week"
            />
            <div className="mt-1.5 flex justify-between text-[12px] font-medium text-[color:var(--t2)]">
              <span>0h</span>
              <span>6h</span>
              <span>12h</span>
            </div>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <ResultTile
            icon={TrendingUp}
            label="Readiness improvement"
            value={
              projection.readinessLiftPct != null
                ? `+${projection.readinessLiftPct}%`
                : '—'
            }
            note="Projected lift from added coaching hours"
            emphasize
          />
          <ResultTile
            icon={Sparkles}
            label="Revenue impact"
            value={
              projection.revenueImpact != null
                ? formatMoneyShort(projection.revenueImpact)
                : '—'
            }
            note={
              projection.revenueImpact != null
                ? 'Projected monthly: not a guarantee'
                : 'Needs a connected revenue feed'
            }
          />
          <ResultTile
            icon={Clock3}
            label="Timeframe"
            value={
              projection.timeframeWeeks != null
                ? `~${projection.timeframeWeeks} weeks`
                : '—'
            }
            note="Estimate to realize most of the lift"
          />
        </div>
        <p className="mt-4 text-[13px] leading-relaxed text-[color:var(--t2)]">
          {projection.narrative}
        </p>
      </PeoplePanel>

      <div className="space-y-3">
        <CardHeading
          icon={Save}
          iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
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
            <Table className="min-w-[720px] text-left" containerClassName="overflow-visible">
              <TableHeader>
                <TeamTableHeadRow>
                  <TeamTableHeadCell>Hypothetical</TeamTableHeadCell>
                  <TeamTableHeadCell>Readiness</TeamTableHeadCell>
                  <TeamTableHeadCell>Revenue</TeamTableHeadCell>
                  <TeamTableHeadCell>Timeframe</TeamTableHeadCell>
                  <TeamTableHeadCell>Saved</TeamTableHeadCell>
                  <TeamTableHeadCell>
                    <span className="sr-only">Remove</span>
                  </TeamTableHeadCell>
                </TeamTableHeadRow>
              </TableHeader>
              <TableBody>
                {saved.map((sc, i) => (
                  <TeamTableDataRow
                    key={sc.id}
                    index={i}
                    className={cn('cursor-pointer')}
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
                    <TeamTableCell compact className="max-w-[300px] font-semibold text-[color:var(--t1)]">
                      {sc.label}
                    </TeamTableCell>
                    <TeamTableCell compact className="tabular-nums font-semibold text-[color:var(--blue)]">
                      {sc.projection.readinessLiftPct != null
                        ? `+${sc.projection.readinessLiftPct}%`
                        : '—'}
                    </TeamTableCell>
                    <TeamTableCell compact className="tabular-nums font-semibold text-[color:var(--t1)]">
                      {sc.projection.revenueImpact != null
                        ? formatMoneyShort(sc.projection.revenueImpact)
                        : '—'}
                    </TeamTableCell>
                    <TeamTableCell compact className="tabular-nums text-[color:var(--t1)]/75">
                      {sc.projection.timeframeWeeks != null
                        ? `~${sc.projection.timeframeWeeks}w`
                        : '—'}
                    </TeamTableCell>
                    <TeamTableCell compact className="tabular-nums text-[color:var(--t1)]/75">
                      {sc.savedAt}
                    </TeamTableCell>
                    <TeamTableCell compact>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          removeScenario(sc.id);
                        }}
                        className="rounded p-1.5 text-[color:var(--t2)] hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
                        aria-label={`Remove ${sc.label}`}
                      >
                        <Trash2 className="size-3.5" aria-hidden />
                      </button>
                    </TeamTableCell>
                  </TeamTableDataRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </div>
    </div>
  );
}
