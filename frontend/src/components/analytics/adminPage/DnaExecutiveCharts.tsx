'use client';

import { useMemo, useState, type MouseEvent } from 'react';
import { A_FOCUS, A_META, EmptyPanel } from '@/components/analytics/analyticsUi';
import { AdminBlock } from '@/components/analytics/adminPage/adminAnalyticsShared';
import {
  DnaMatrixAreaDetailDialog,
  type MatrixSelection,
  type MatrixQuadrantId,
} from '@/components/analytics/adminPage/DnaMatrixAreaDetailDialog';
import type {
  DnaCoveragePayload,
  DnaFreshnessPayload,
  DnaPerformancePayload,
  DnaQualityPayload,
  OnboardingTeamSetupPayload,
} from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';

const QUALITY_THRESHOLD = 70;
const ACTIVATION_THRESHOLD = 50;

const SURFACE =
  'rounded-[12px] border border-[color:color-mix(in_oklab,var(--t3)_34%,var(--s3))] bg-[color:var(--s3)]';

type AreaPoint = {
  key: string;
  label: string;
  quality: number;
  activation: number;
};

const QUADRANTS: {
  id: MatrixQuadrantId;
  title: string;
  blurb: string;
  match: (p: AreaPoint) => boolean;
}[] = [
  {
    id: 'blind',
    title: 'Blind spots',
    blurb: 'Weak DNA and little training',
    match: (p) => p.activation < ACTIVATION_THRESHOLD && p.quality < QUALITY_THRESHOLD,
  },
  {
    id: 'thin_drills',
    title: 'Thin drills',
    blurb: 'Training exists, DNA is weak',
    match: (p) => p.activation >= ACTIVATION_THRESHOLD && p.quality < QUALITY_THRESHOLD,
  },
  {
    id: 'shelfware',
    title: 'Shelfware',
    blurb: 'Strong DNA, unused in training',
    match: (p) => p.activation < ACTIVATION_THRESHOLD && p.quality >= QUALITY_THRESHOLD,
  },
  {
    id: 'operating',
    title: 'Operating',
    blurb: 'Strong DNA and active training',
    match: (p) => p.activation >= ACTIVATION_THRESHOLD && p.quality >= QUALITY_THRESHOLD,
  },
];

/**
 * Portfolio matrix: DNA quality × training activation as a quiet 2×2.
 * Click a quadrant (or area chip) to open full detail.
 */
export function EnablementPortfolioMatrix({
  quality,
  coverage,
  freshness = null,
  performance = null,
}: {
  quality: DnaQualityPayload;
  coverage: DnaCoveragePayload | null;
  freshness?: DnaFreshnessPayload | null;
  performance?: DnaPerformancePayload | null;
}) {
  const [selection, setSelection] = useState<MatrixSelection | null>(null);
  const [quadrantReturn, setQuadrantReturn] = useState<Extract<
    MatrixSelection,
    { kind: 'quadrant' }
  > | null>(null);

  const points = useMemo((): AreaPoint[] => {
    return quality.areas.map((a) => {
      const cov = coverage?.areas.find((c) => c.key === a.key);
      const dnaItems = cov?.dna_items ?? 1;
      const trained = (cov?.scenarios ?? 0) + (cov?.courses ?? 0);
      const activation = cov
        ? Math.min(100, Math.round((trained / Math.max(dnaItems, 1)) * 100))
        : a.completeness_pct;
      return {
        key: a.key,
        label: a.label,
        quality: a.quality_pct,
        activation,
      };
    });
  }, [quality.areas, coverage]);

  const byQuadrant = useMemo(() => {
    const map: Record<MatrixQuadrantId, AreaPoint[]> = {
      thin_drills: [],
      operating: [],
      blind: [],
      shelfware: [],
    };
    for (const q of QUADRANTS) {
      map[q.id] = points.filter(q.match);
    }
    return map;
  }, [points]);

  const priority = useMemo(() => {
    const blind = byQuadrant.blind;
    const shelf = byQuadrant.shelfware;
    const thin = byQuadrant.thin_drills;
    if (blind.length) {
      return `Close blind spots first: ${blind.map((p) => p.label).join(', ')}. Click a box for detail.`;
    }
    if (thin.length) {
      return `Strengthen DNA behind thin drills: ${thin.map((p) => p.label).join(', ')}. Click a box for detail.`;
    }
    if (shelf.length) {
      return `Activate unused DNA: ${shelf.map((p) => p.label).join(', ')}. Click a box for detail.`;
    }
    return 'Portfolio is balanced — click a box for detail.';
  }, [byQuadrant]);

  const openQuadrant = (q: (typeof QUADRANTS)[number]) => {
    const areas = byQuadrant[q.id];
    setQuadrantReturn(null);
    // Single area → go straight to full area detail
    if (areas.length === 1) {
      const area = areas[0];
      setSelection({
        kind: 'area',
        key: area.key,
        label: area.label,
        quality: area.quality,
        activation: area.activation,
        quadrantId: q.id,
        quadrantTitle: q.title,
        quadrantBlurb: q.blurb,
      });
      return;
    }
    setSelection({
      kind: 'quadrant',
      quadrantId: q.id,
      quadrantTitle: q.title,
      quadrantBlurb: q.blurb,
      areas: areas.map((a) => ({
        key: a.key,
        label: a.label,
        quality: a.quality,
        activation: a.activation,
      })),
    });
  };

  const openArea = (area: AreaPoint, q: (typeof QUADRANTS)[number], e?: MouseEvent) => {
    e?.stopPropagation();
    setQuadrantReturn(null);
    setSelection({
      kind: 'area',
      key: area.key,
      label: area.label,
      quality: area.quality,
      activation: area.activation,
      quadrantId: q.id,
      quadrantTitle: q.title,
      quadrantBlurb: q.blurb,
    });
  };

  const selectAreaFromQuadrant = (areaKey: string) => {
    if (!selection || selection.kind !== 'quadrant') return;
    const area = selection.areas.find((a) => a.key === areaKey);
    if (!area) return;
    setQuadrantReturn(selection);
    setSelection({
      kind: 'area',
      key: area.key,
      label: area.label,
      quality: area.quality,
      activation: area.activation,
      quadrantId: selection.quadrantId,
      quadrantTitle: selection.quadrantTitle,
      quadrantBlurb: selection.quadrantBlurb,
    });
  };

  const goBackToQuadrant = () => {
    if (!quadrantReturn) return;
    setSelection(quadrantReturn);
    setQuadrantReturn(null);
  };

  const closeModal = () => {
    setSelection(null);
    setQuadrantReturn(null);
  };

  return (
    <>
      <AdminBlock title="Investment matrix" subtitle={priority} className="h-full min-h-0">
        <div className="grid min-h-[280px] flex-1 grid-cols-1 gap-2 sm:grid-cols-2 sm:grid-rows-2">
          {QUADRANTS.map((q) => {
            const areas = byQuadrant[q.id];
            return (
              <button
                key={q.id}
                type="button"
                onClick={() => openQuadrant(q)}
                className={cn(
                  SURFACE,
                  A_FOCUS,
                  'flex min-h-0 cursor-pointer flex-col p-3.5 text-left',
                  'transition-colors hover:border-[color:color-mix(in_oklab,var(--blue)_40%,var(--line2))]',
                  'hover:bg-[color:color-mix(in_oklab,var(--blue)_6%,var(--s3))]',
                )}
                aria-label={`Open ${q.title} details`}
              >
                <div className="flex items-baseline justify-between gap-2">
                  <p className="text-[13px] font-semibold text-[color:var(--t1)]">{q.title}</p>
                  <span className="text-[12px] tabular-nums text-[color:var(--t2)]">
                    {areas.length}
                  </span>
                </div>
                <p className={cn('mt-0.5 text-[11.5px]', A_META)}>{q.blurb}</p>
                {areas.length === 0 ? (
                  <p className="mt-auto pt-3 text-[12px] text-[color:var(--t3)]">None — click for guidance</p>
                ) : (
                  <ul className="mt-auto flex flex-wrap gap-1.5 pt-3">
                    {areas.map((a) => (
                      <li key={a.key}>
                        <span
                          role="button"
                          tabIndex={0}
                          onClick={(e) => openArea(a, q, e)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' || e.key === ' ') {
                              e.preventDefault();
                              e.stopPropagation();
                              openArea(a, q);
                            }
                          }}
                          className={cn(
                            'inline-block rounded-md bg-[color:color-mix(in_oklab,var(--s2)_55%,var(--s3))] px-2 py-1 text-[11.5px] text-[color:var(--t1)]',
                            'underline-offset-2 hover:bg-[color:color-mix(in_oklab,var(--blue)_14%,var(--s2))] hover:text-[color:var(--blue)] hover:underline',
                          )}
                          aria-label={`View details for ${a.label}`}
                        >
                          {a.label}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </button>
            );
          })}
        </div>
      </AdminBlock>

      <DnaMatrixAreaDetailDialog
        selection={selection}
        quality={quality}
        coverage={coverage}
        freshness={freshness}
        performance={performance}
        onClose={closeModal}
        onSelectArea={selectAreaFromQuadrant}
        onBack={quadrantReturn ? goBackToQuadrant : null}
      />
    </>
  );
}

/** Coverage intensity — DNA assets vs delivery channels. */
export function CoverageHeatmap({ coverage }: { coverage: DnaCoveragePayload }) {
  const showVoice = coverage.areas.some((a) => a.voice_prompts > 0);
  const cols = [
    { key: 'dna_items' as const, label: 'DNA' },
    { key: 'courses' as const, label: 'Courses' },
    { key: 'scenarios' as const, label: 'Scenarios' },
    ...(showVoice ? [{ key: 'voice_prompts' as const, label: 'Voice' }] : []),
  ];

  const maxVal = useMemo(() => {
    let m = 1;
    for (const a of coverage.areas) {
      m = Math.max(m, a.dna_items, a.courses, a.scenarios, showVoice ? a.voice_prompts : 0);
    }
    return m;
  }, [coverage.areas, showVoice]);

  const cellBg = (n: number) => {
    if (n <= 0) return 'color-mix(in oklab, var(--line2) 45%, var(--s3))';
    const t = Math.min(1, n / maxVal);
    if (t < 0.34) return 'color-mix(in oklab, var(--t2) 12%, var(--s3))';
    if (t < 0.67) return 'color-mix(in oklab, var(--blue) 22%, var(--s3))';
    return 'color-mix(in oklab, var(--blue) 38%, var(--s3))';
  };

  return (
    <AdminBlock
      title="Coverage"
      subtitle={
        coverage.highlights[0] ?? 'DNA assets mapped to courses, scenarios, and voice.'
      }
      className="h-full min-h-0"
    >
      <div
        className={cn(
          SURFACE,
          'flex min-h-[280px] flex-1 flex-col justify-center overflow-x-auto p-4 sm:p-5',
        )}
      >
        <table className="w-full min-w-[300px] border-separate border-spacing-1">
          <thead>
            <tr>
              <th className="w-[6rem] text-left text-[11px] font-medium text-[color:var(--t3)]" />
              {cols.map((c) => (
                <th
                  key={c.key}
                  className="px-1 text-center text-[11px] font-medium text-[color:var(--t3)]"
                >
                  {c.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {coverage.areas.map((a) => (
              <tr key={a.key}>
                <th className="pr-2 text-left text-[12.5px] font-medium text-[color:var(--t1)]">
                  {a.label}
                </th>
                {cols.map((c) => {
                  const n = a[c.key];
                  return (
                    <td key={c.key} className="p-0">
                      <div
                        className="flex h-9 items-center justify-center rounded-[8px] text-[12.5px] font-semibold tabular-nums text-[color:var(--t1)]"
                        style={{ background: cellBg(n) }}
                        title={`${a.label} · ${c.label}: ${n}`}
                      >
                        {n}
                      </div>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </AdminBlock>
  );
}

/**
 * Ramp-to-ready conversion: invite → accept → enroll → practice.
 */
export function RampToReadyFunnel({
  setup,
  className,
}: {
  setup: OnboardingTeamSetupPayload;
  className?: string;
}) {
  const steps = useMemo(() => {
    const invited = Math.max(setup.invites_sent, setup.enrolled_count, 1);
    const raw = [
      { key: 'invited', label: 'Invited', count: setup.invites_sent },
      { key: 'accepted', label: 'Accepted', count: setup.invites_accepted },
      { key: 'enrolled', label: 'Enrolled', count: setup.enrolled_count },
      { key: 'active', label: 'Active', count: setup.active_count },
      { key: 'started', label: 'Started training', count: setup.reps_started },
      {
        key: 'completed',
        label: 'Completed a module',
        count: setup.reps_completed_module,
      },
    ];
    const startIdx = setup.invites_sent > 0 ? 0 : raw.findIndex((s) => s.count > 0);
    const sliced = startIdx > 0 ? raw.slice(startIdx) : raw;
    const base = Math.max(sliced[0]?.count ?? invited, 1);
    return sliced.map((s, i) => {
      const prev = i > 0 ? sliced[i - 1].count : null;
      const reachPct = Math.round((s.count / base) * 100);
      const dropPct =
        prev != null && prev > 0 ? Math.max(0, Math.round(((prev - s.count) / prev) * 100)) : null;
      return { ...s, reachPct, dropPct };
    });
  }, [setup]);

  const worstDrop = useMemo(() => {
    let best: { label: string; drop: number } | null = null;
    for (const s of steps) {
      if (s.dropPct != null && s.dropPct >= 15 && (!best || s.dropPct > best.drop)) {
        best = { label: s.label, drop: s.dropPct };
      }
    }
    return best;
  }, [steps]);

  const hasSignal = steps.some((s) => s.count > 0);

  return (
    <AdminBlock
      title="Ramp to ready"
      subtitle={
        !hasSignal
          ? 'Invite the team to see where go-live converts — or stalls.'
          : worstDrop
            ? `Largest drop before ${worstDrop.label} (−${worstDrop.drop}%).`
            : 'Conversion is holding — safe to scale invites.'
      }
      className="h-full min-h-0"
    >
      <div
        className={cn(
          SURFACE,
          'flex min-h-[280px] flex-1 flex-col justify-center p-4 sm:p-5',
        )}
      >
        {!hasSignal ? (
          <EmptyPanel
            title="No ramp yet"
            hint="Once invites go out, this funnel shows accept → enroll → first module."
            minHeight={0}
          />
        ) : (
          <div className={cn('flex flex-col justify-center gap-3', className)}>
            {steps.map((step) => (
              <div key={step.key} className="min-w-0">
                <div className="mb-1.5 flex items-baseline justify-between gap-2">
                  <span className="text-[12.5px] font-medium text-[color:var(--t1)]">
                    {step.label}
                  </span>
                  <span className="text-[12px] tabular-nums text-[color:var(--t2)]">
                    <span className="font-semibold text-[color:var(--t1)]">{step.count}</span>
                    <span className="mx-1 text-[color:var(--t3)]">·</span>
                    {step.reachPct}%
                    {step.dropPct != null && step.dropPct > 0 ? (
                      <span className="ml-1.5 text-[color:var(--a)]">−{step.dropPct}%</span>
                    ) : null}
                  </span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-[color:color-mix(in_oklab,var(--line2)_70%,transparent)]">
                  <div
                    className="h-full rounded-full bg-[color:var(--blue)] transition-[width] duration-500"
                    style={{
                      width: `${Math.max(4, step.reachPct)}%`,
                      opacity: step.reachPct < 40 ? 0.55 : 1,
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AdminBlock>
  );
}
