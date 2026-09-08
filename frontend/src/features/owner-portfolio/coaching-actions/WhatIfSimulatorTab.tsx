'use client';

import { useEffect, useMemo, useState } from 'react';
import { FlaskConical, Save, Trash2, TrendingUp } from 'lucide-react';
import { CardHeading } from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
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

export function WhatIfSimulatorTab({ model }: { model: CoachingActionsModel }) {
  const defaultStoreId = model.stores[0]?.id ?? '';
  const [storeId, setStoreId] = useState(defaultStoreId);
  const [hours, setHours] = useState(2);
  const [saved, setSaved] = useState<SavedWhatIfScenario[]>([]);

  useEffect(() => {
    setSaved(loadSaved());
  }, []);

  const projection = useMemo(
    () =>
      projectWhatIf(model, {
        storeId: storeId || defaultStoreId,
        coachingHoursPerWeek: hours,
      }),
    [model, storeId, defaultStoreId, hours],
  );

  const storeName =
    model.stores.find((s) => s.id === (storeId || defaultStoreId))?.name ?? 'Store';
  const baseline = model.storeBaselines[storeId || defaultStoreId];

  const saveScenario = () => {
    const id = `sc-${Date.now()}`;
    const next: SavedWhatIfScenario = {
      id,
      label: `+${hours}h/wk @ ${storeName}`,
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

  return (
    <div className="space-y-5 sm:space-y-6">
      <p className="text-[12.5px] text-[color:var(--t2)]">
        Interactive what-if: dial coaching hours at a store and see projected readiness lift,
        revenue impact, and timeframe. Save scenarios to compare side by side.
      </p>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Readiness lift',
            value: `+${projection.readinessLiftPct}%`,
            caption: baseline ? `From ~${baseline.readiness} baseline` : 'Projected',
            icon: TrendingUp,
            iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
            valueClassName: 'text-[color:var(--g)]',
          },
          {
            title: 'Revenue impact',
            value: formatMoneyShort(projection.revenueImpact),
            caption: 'Est. monthly',
            icon: FlaskConical,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          },
          {
            title: 'Timeframe',
            value: `~${projection.timeframeWeeks}w`,
            caption: 'To realize most of the lift',
            icon: TrendingUp,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
          },
        ]}
      />

      <PeoplePanel>
        <CardHeading
          icon={FlaskConical}
          iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
          title="What-if inputs"
          subtitle='Example: "add 2 hours/week coaching at Store D"'
          action={
            <button
              type="button"
              onClick={saveScenario}
              className="inline-flex items-center gap-1.5 rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-1.5 text-[12px] font-semibold text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s2)]"
            >
              <Save className="size-3.5" aria-hidden />
              Save scenario
            </button>
          }
        />

        <div className="mt-5 grid gap-5 sm:grid-cols-2">
          <div>
            <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Store
            </label>
            <Select value={storeId || defaultStoreId} onValueChange={setStoreId}>
              <SelectTrigger className="mt-1.5 w-full">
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
              <label className="text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                Coaching hours / week
              </label>
              <span className="text-[13px] font-semibold tabular-nums text-[color:var(--t1)]">
                {hours}h
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={12}
              step={0.5}
              value={hours}
              onChange={(e) => setHours(Number(e.target.value))}
              className="mt-3 w-full accent-[color:var(--blue)]"
              aria-label="Coaching hours per week"
            />
            <div className="mt-1 flex justify-between text-[11px] text-[color:var(--t3)]">
              <span>0h</span>
              <span>6h</span>
              <span>12h</span>
            </div>
          </div>
        </div>

        <blockquote className="mt-5 rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/50 px-4 py-4 text-[14px] leading-relaxed text-[color:var(--t1)]">
          {projection.narrative}
        </blockquote>
      </PeoplePanel>

      <PeoplePanel>
        <CardHeading
          icon={Save}
          iconShell={WORKSPACE_KPI_ICON_SHELL.sky}
          title="Saved scenarios"
          subtitle="Compare multiple what-ifs side by side."
        />
        {saved.length === 0 ? (
          <p className="mt-6 py-8 text-center text-[13px] text-[color:var(--t2)]">
            No saved scenarios yet — dial a store and hours, then Save scenario.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {saved.map((sc) => (
              <div
                key={sc.id}
                className="relative rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]/40 px-4 py-3.5"
              >
                <button
                  type="button"
                  onClick={() => removeScenario(sc.id)}
                  className="absolute right-2.5 top-2.5 rounded p-1 text-[color:var(--t3)] hover:bg-[color:var(--s4)] hover:text-[color:var(--t1)]"
                  aria-label={`Remove ${sc.label}`}
                >
                  <Trash2 className="size-3.5" aria-hidden />
                </button>
                <p className="pr-6 text-[13px] font-semibold text-[color:var(--t1)]">{sc.label}</p>
                <p className="mt-0.5 text-[11.5px] text-[color:var(--t3)]">Saved {sc.savedAt}</p>
                <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
                  <div>
                    <dt className="text-[10px] uppercase tracking-[0.05em] text-[color:var(--t3)]">
                      Lift
                    </dt>
                    <dd className="mt-0.5 text-[14px] font-semibold tabular-nums text-[color:var(--g)]">
                      +{sc.projection.readinessLiftPct}%
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-[0.05em] text-[color:var(--t3)]">
                      Revenue
                    </dt>
                    <dd className="mt-0.5 text-[14px] font-semibold tabular-nums text-[color:var(--t1)]">
                      {formatMoneyShort(sc.projection.revenueImpact)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-[10px] uppercase tracking-[0.05em] text-[color:var(--t3)]">
                      Time
                    </dt>
                    <dd
                      className={cn(
                        'mt-0.5 text-[14px] font-semibold tabular-nums text-[color:var(--t1)]',
                      )}
                    >
                      ~{sc.projection.timeframeWeeks}w
                    </dd>
                  </div>
                </dl>
              </div>
            ))}
          </div>
        )}
      </PeoplePanel>
    </div>
  );
}
