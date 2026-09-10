'use client';

import { useMemo, useState } from 'react';
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
  ReferenceLine,
  ReferenceArea,
} from 'recharts';
import {
  AlertTriangle,
  CheckCircle2,
  Eye,
  Gauge,
  Table2,
  Target,
} from 'lucide-react';
import {
  CardHeading,
  CHART_AXIS,
  CHART_H,
  ToneChip,
} from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import {
  PeopleKpiRow,
  PeoplePagedTableShell,
  TeamTableCell,
  TeamTableHeadCell,
  TeamTableDataRow,
  usePeoplePagedRows,
} from '@/features/owner-portfolio/people-readiness/PeopleTable';
import {
  PeopleEmptyState,
  PeopleFilterChip,
  PeopleHeadlineStat,
  PeopleToggleGroup,
  PR,
} from '@/features/owner-portfolio/people-readiness/peopleUi';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { OwnerSelectBranchEmpty } from '@/features/owner-portfolio/branch';
import { cn } from '@/lib/utils';
import type {
  ConfidenceCompetenceRow,
  PeopleReadinessModel,
} from '@/features/owner-portfolio/people-readiness/model';

const CONF_THRESHOLD = 70;
const COMP_THRESHOLD = 60;
const AXIS_MIN = 20;
const AXIS_MAX = 100;

type ScatterPoint = ConfidenceCompetenceRow & { x: number; y: number };

function GapTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ScatterPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]!.payload;
  return (
    <div className="min-w-[188px] rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3.5 py-2.5 shadow-[0_10px_28px_rgba(0,0,0,0.16)]">
      <p className="flex items-center gap-1.5 text-[13px] font-semibold text-[color:var(--t1)]">
        <span
          className="size-2.5 rounded-full ring-2 ring-[color:var(--s3)]"
          style={{ background: row.flagged ? 'var(--r)' : 'var(--blue)' }}
          aria-hidden
        />
        {row.name}
      </p>
      <p className={cn('mt-0.5 text-[12px]', PR.faint)}>{row.store}</p>
      <div className="mt-2.5 grid grid-cols-[1fr_auto] gap-x-5 gap-y-1 text-[12.5px]">
        <span className={PR.dim}>Quiz</span>
        <span className="text-right font-semibold tabular-nums text-[color:var(--t1)]">
          {row.confidence}
        </span>
        <span className={PR.dim}>Call</span>
        <span className="text-right font-semibold tabular-nums text-[color:var(--t1)]">
          {row.competence}
        </span>
        <span className={PR.dim}>Gap</span>
        <span
          className={cn(
            'text-right font-semibold tabular-nums',
            row.flagged ? 'text-[color:var(--r)]' : 'text-[color:var(--t1)]',
          )}
        >
          {row.gapSize > 0 ? `+${row.gapSize}` : row.gapSize}
          {row.flagged ? ' · blind spot' : ''}
        </span>
      </div>
    </div>
  );
}

/** Cutout ring dots; flagged points get a soft halo + first-name label. */
function ScatterPointShape(props: Record<string, unknown>) {
  const cx = props.cx as number | undefined;
  const cy = props.cy as number | undefined;
  const payload = props.payload as ScatterPoint | undefined;
  if (cx == null || cy == null || !payload) return null;
  const color = payload.flagged ? 'var(--r)' : 'var(--blue)';
  const first = payload.name.split(/\s+/)[0] ?? '';
  return (
    <g>
      {payload.flagged ? (
        <circle cx={cx} cy={cy} r={12} fill={color} fillOpacity={0.18} />
      ) : null}
      <circle cx={cx} cy={cy} r={6.5} fill={color} stroke="var(--s3)" strokeWidth={2.5} />
      {payload.flagged && first ? (
        <text
          x={cx}
          y={cy - 14}
          textAnchor="middle"
          fill="var(--r)"
          fontSize={10.5}
          fontWeight={700}
        >
          {first}
        </text>
      ) : null}
    </g>
  );
}

export function ConfidenceCompetenceGapTab({ model }: { model: PeopleReadinessModel }) {
  const [view, setView] = useState<'scatter' | 'table'>('scatter');
  const [flagFilter, setFlagFilter] = useState<'all' | 'blind'>('all');

  const branchName = model.activeBranch?.name ?? null;
  const rows = useMemo(
    () =>
      branchName
        ? model.confidenceGap.filter((r) => r.store === branchName)
        : [],
    [model.confidenceGap, branchName],
  );
  const flagged = useMemo(() => rows.filter((r) => r.flagged), [rows]);

  const sorted = useMemo(
    () =>
      [...rows].sort(
        (a, b) => Number(b.flagged) - Number(a.flagged) || b.gapSize - a.gapSize,
      ),
    [rows],
  );

  const tableRows = useMemo(() => {
    if (flagFilter === 'blind') return sorted.filter((r) => r.flagged);
    return sorted;
  }, [sorted, flagFilter]);

  const paged = usePeoplePagedRows(tableRows, 8);

  const points = useMemo<ScatterPoint[]>(
    () =>
      rows.map((r) => ({
        ...r,
        x: r.confidence,
        y: r.competence,
      })),
    [rows],
  );

  const avgConfidence =
    rows.length > 0
      ? Math.round(rows.reduce((s, r) => s + r.confidence, 0) / rows.length)
      : 0;
  const avgCompetence =
    rows.length > 0
      ? Math.round(rows.reduce((s, r) => s + r.competence, 0) / rows.length)
      : 0;
  const avgGap =
    rows.length > 0
      ? Math.round(rows.reduce((s, r) => s + Math.abs(r.gapSize), 0) / rows.length)
      : 0;

  const blindPct =
    rows.length > 0 ? Math.round((flagged.length / rows.length) * 100) : 0;

  if (!branchName) {
    return <OwnerSelectBranchEmpty tabName="Confidence Gap" />;
  }

  return (
    <div className={PR.gapCards}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 className={cn('text-[15px] font-semibold tracking-[-0.02em]', PR.text)}>
            Confidence / competence gap
          </h2>
          <p className={cn('mt-0.5 max-w-2xl text-[12.5px]', PR.dim)}>
            Quiz knowledge score vs demonstrated call / roleplay competence. High quiz score with
            low call competence is auto-flagged as a dangerous blind spot.
          </p>
        </div>
        <PeopleToggleGroup
          ariaLabel="Confidence view"
          value={view}
          onChange={setView}
          options={[
            { id: 'scatter', label: 'Scatter', icon: Eye },
            { id: 'table', label: 'Table', icon: Table2 },
          ]}
        />
      </div>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Blind spots',
            value: String(flagged.length),
            caption:
              rows.length > 0
                ? `${blindPct}% of ${rows.length} scored reps`
                : `Conf ≥${CONF_THRESHOLD} · Comp <${COMP_THRESHOLD}`,
            icon: AlertTriangle,
            iconShell:
              flagged.length > 0
                ? WORKSPACE_KPI_ICON_SHELL.orange
                : WORKSPACE_KPI_ICON_SHELL.emerald,
            valueClassName: flagged.length > 0 ? 'text-[color:var(--r)]' : undefined,
            onClick: () => {
              setView('table');
              setFlagFilter('blind');
            },
            selected: view === 'table' && flagFilter === 'blind',
          },
          {
            title: 'Avg quiz score',
            value: avgConfidence ? String(avgConfidence) : '—',
            caption: 'Knowledge from assessments',
            icon: Gauge,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
          },
          {
            title: 'Avg call score',
            value: avgCompetence ? String(avgCompetence) : '—',
            caption: 'Demonstrated competence',
            icon: Target,
            iconShell: WORKSPACE_KPI_ICON_SHELL.blue,
            valueClassName: avgCompetence ? 'text-[color:var(--blue)]' : undefined,
          },
          {
            title: 'Avg |gap|',
            value: avgGap ? String(avgGap) : '—',
            caption: 'Absolute quiz − call score',
            icon: Eye,
            iconShell:
              avgGap >= 15
                ? WORKSPACE_KPI_ICON_SHELL.amber
                : WORKSPACE_KPI_ICON_SHELL.sky,
            valueClassName: avgGap >= 15 ? 'text-[color:var(--a)]' : undefined,
          },
        ]}
      />

      {view === 'scatter' ? (
        <PeoplePanel className={cn(PR.radiusLg, 'overflow-hidden p-0')}>
          <div className="border-b border-[color:var(--line2)] px-5 py-4 sm:px-6">
            <CardHeading
              icon={Eye}
              iconShell={WORKSPACE_KPI_ICON_SHELL.violet}
              title="Quiz knowledge vs call competence"
              subtitle="X = avg quiz score · Y = avg call / milestone score · Shaded zone = blind spot"
            />
          </div>

          {points.length === 0 ? (
            <PeopleEmptyState
              icon={Eye}
              title="No confidence / competence pairs yet"
              detail="Scatter appears once self-ratings and roleplay scores are available."
            />
          ) : (
            <div className="px-5 pb-5 pt-5 sm:px-6">
              {flagged.length > 0 ? (
                <PeopleHeadlineStat
                  value={String(flagged.length)}
                  label={`blind spot${flagged.length === 1 ? '' : 's'}: high quiz score, low call competence (top left zone)`}
                  valueClassName="text-[color:var(--r)]"
                />
              ) : (
                <div className="mb-5 flex items-start gap-3">
                  <CheckCircle2
                    className="mt-0.5 size-5 shrink-0 stroke-[1.6] text-[color:var(--g)] opacity-80"
                    aria-hidden
                  />
                  <div>
                    <p className={cn('text-[15px] font-semibold', PR.text)}>
                      No blind spots right now
                    </p>
                    <p className={cn('mt-0.5 text-[13px] leading-snug', PR.dim)}>
                      Confidence and competence are aligned across all {rows.length} scored
                      reps: no one sits in the dangerous high-quiz / low-call zone.
                    </p>
                  </div>
                </div>
              )}

              <div className={cn('relative w-full', CHART_H.lg)}>
                <ResponsiveContainer width="100%" height="100%">
                  <ScatterChart margin={{ top: 18, right: 20, left: 8, bottom: 32 }}>
                    {/* Soft quadrant washes */}
                    <ReferenceArea
                      x1={CONF_THRESHOLD}
                      x2={AXIS_MAX}
                      y1={AXIS_MIN}
                      y2={COMP_THRESHOLD}
                      fill="var(--r)"
                      fillOpacity={0.1}
                      strokeOpacity={0}
                    />
                    <ReferenceArea
                      x1={AXIS_MIN}
                      x2={CONF_THRESHOLD}
                      y1={COMP_THRESHOLD}
                      y2={AXIS_MAX}
                      fill="var(--g)"
                      fillOpacity={0.045}
                      strokeOpacity={0}
                    />

                    <CartesianGrid
                      stroke="var(--line2)"
                      strokeDasharray="3 6"
                      strokeOpacity={0.55}
                      horizontal
                      vertical={false}
                    />
                    <XAxis
                      type="number"
                      dataKey="x"
                      name="Confidence"
                      domain={[AXIS_MIN, AXIS_MAX]}
                      ticks={[20, 40, 60, 80, 100]}
                      {...CHART_AXIS}
                      tickMargin={10}
                      axisLine={false}
                      tickLine={false}
                      label={{
                        value: 'Quiz knowledge →',
                        position: 'insideBottom',
                        offset: -16,
                        fill: 'var(--t2)',
                        fontSize: 11,
                        fontWeight: 500,
                      }}
                    />
                    <YAxis
                      type="number"
                      dataKey="y"
                      name="Competence"
                      domain={[AXIS_MIN, AXIS_MAX]}
                      ticks={[20, 40, 60, 80, 100]}
                      {...CHART_AXIS}
                      width={40}
                      tickMargin={8}
                      axisLine={false}
                      tickLine={false}
                      label={{
                        value: 'Call competence →',
                        angle: -90,
                        position: 'insideLeft',
                        offset: 4,
                        fill: 'var(--t2)',
                        fontSize: 11,
                        fontWeight: 500,
                      }}
                    />
                    <ZAxis range={[64, 64]} />

                    {/* Threshold guides */}
                    <ReferenceLine
                      x={CONF_THRESHOLD}
                      stroke="color-mix(in oklab, var(--r) 45%, var(--line2))"
                      strokeDasharray="5 5"
                      strokeWidth={1.25}
                    />
                    <ReferenceLine
                      y={COMP_THRESHOLD}
                      stroke="color-mix(in oklab, var(--r) 45%, var(--line2))"
                      strokeDasharray="5 5"
                      strokeWidth={1.25}
                    />
                    {/* Calibrated diagonal: confidence ≈ competence */}
                    <ReferenceLine
                      segment={[
                        { x: AXIS_MIN, y: AXIS_MIN },
                        { x: AXIS_MAX, y: AXIS_MAX },
                      ]}
                      stroke="var(--t3)"
                      strokeOpacity={0.35}
                      strokeDasharray="3 5"
                      strokeWidth={1}
                    />

                    <Tooltip
                      cursor={{
                        strokeDasharray: '4 4',
                        stroke: 'color-mix(in oklab, var(--t1) 18%, transparent)',
                      }}
                      content={<GapTooltip />}
                    />
                    <Scatter
                      data={points}
                      name="Reps"
                      isAnimationActive
                      animationDuration={550}
                      shape={(props: unknown) => (
                        <ScatterPointShape {...(props as Record<string, unknown>)} />
                      )}
                    />
                  </ScatterChart>
                </ResponsiveContainer>

                <div
                  className="pointer-events-none absolute select-none"
                  style={{
                    right: '11%',
                    bottom: '28%',
                    transform: 'translateY(50%)',
                  }}
                  aria-hidden
                >
                  <span className="rounded-md bg-[color:color-mix(in_oklab,var(--r)_12%,transparent)] px-2 py-1 text-[10.5px] font-bold uppercase tracking-[0.12em] text-[color:var(--r)] opacity-80">
                    Blind spot zone
                  </span>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap items-center justify-center gap-2 border-t border-[color:var(--line2)] pt-4">
                {(
                  [
                    { color: 'var(--blue)', label: 'Calibrated' },
                    { color: 'var(--r)', label: 'Blind spot' },
                    {
                      color: 'var(--t3)',
                      label: `Thresholds · conf ${CONF_THRESHOLD}+ / comp <${COMP_THRESHOLD}`,
                      dashed: true,
                    },
                  ] as const
                ).map((item) => (
                  <div
                    key={item.label}
                    className="inline-flex items-center gap-1.5 rounded-full border border-[color:color-mix(in_oklab,var(--t1)_8%,transparent)] bg-[color:var(--s4)]/45 px-2.5 py-1"
                  >
                    <span
                      className={cn(
                        'size-2 shrink-0 rounded-full',
                        'dashed' in item && item.dashed && 'opacity-50',
                      )}
                      style={{ background: item.color }}
                      aria-hidden
                    />
                    <span className="text-[11.5px] font-medium text-[color:var(--t2)]">
                      {item.label}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </PeoplePanel>
      ) : tableRows.length === 0 ? (
        <PeoplePanel className={cn(PR.radiusLg)}>
          <PeopleEmptyState
            icon={flagFilter === 'blind' ? CheckCircle2 : Table2}
            title={
              flagFilter === 'blind'
                ? 'No reps currently flagged'
                : 'No confidence / competence pairs yet'
            }
            detail={
              flagFilter === 'blind'
                ? `Nothing needs intervention right now: confidence and competence are aligned across all ${rows.length} scored reps.`
                : 'Pairs appear once survey and roleplay scores are available.'
            }
          />
        </PeoplePanel>
      ) : (
        <PeoplePagedTableShell
          icon={Table2}
          iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
          title="Quiz vs call competence"
          subtitle="Sorted blind spots first · Gap = quiz score − call score"
          scrollBody={false}
          minWidthClass="min-w-[720px]"
          toolbar={
            <>
              {(
                [
                  { id: 'all' as const, label: 'All', count: sorted.length },
                  { id: 'blind' as const, label: 'Blind spots', count: flagged.length },
                ] as const
              ).map((btn) => (
                <PeopleFilterChip
                  key={btn.id}
                  active={flagFilter === btn.id}
                  onClick={() => setFlagFilter(btn.id)}
                  count={btn.count}
                >
                  {btn.label}
                </PeopleFilterChip>
              ))}
            </>
          }
          columns={
            <>
              <TeamTableHeadCell>Rep</TeamTableHeadCell>
              <TeamTableHeadCell>Store</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[100px]">Quiz</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[100px]">Call</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[90px]">Gap</TeamTableHeadCell>
              <TeamTableHeadCell className="w-[120px]">Status</TeamTableHeadCell>
            </>
          }
          colSpan={6}
          empty="No confidence / competence pairs match this filter."
          page={paged.page}
          totalPages={paged.totalPages}
          totalItems={paged.totalItems}
          pageSize={paged.pageSize}
          onPageChange={paged.setPage}
        >
          {paged.slice.map((row, i) => (
            <TeamTableDataRow key={row.id} index={i}>
              <TeamTableCell compact>
                <div className="flex items-center gap-2">
                  {row.flagged ? (
                    <span
                      className="size-1.5 shrink-0 rounded-full bg-[color:var(--r)]"
                      aria-hidden
                    />
                  ) : null}
                  <span className="font-medium text-[color:var(--t1)]">{row.name}</span>
                </div>
              </TeamTableCell>
              <TeamTableCell compact className="text-[color:var(--t2)]">
                {row.store}
              </TeamTableCell>
              <TeamTableCell compact>
                <span className="tabular-nums text-[color:var(--t1)]">{row.confidence}</span>
              </TeamTableCell>
              <TeamTableCell compact>
                <span
                  className={cn(
                    'tabular-nums',
                    row.competence < COMP_THRESHOLD
                      ? 'font-medium text-[color:var(--a)]'
                      : 'text-[color:var(--t1)]',
                  )}
                >
                  {row.competence}
                </span>
              </TeamTableCell>
              <TeamTableCell compact>
                <span
                  className={cn(
                    'text-[15px] font-bold tabular-nums',
                    row.gapSize >= 15
                      ? 'text-[color:var(--r)]'
                      : row.gapSize >= 8
                        ? 'text-[color:var(--a)]'
                        : 'text-[color:var(--t1)]',
                  )}
                >
                  {row.gapSize > 0 ? `+${row.gapSize}` : row.gapSize}
                </span>
              </TeamTableCell>
              <TeamTableCell compact>
                {row.flagged ? (
                  <ToneChip tone="red">Blind spot</ToneChip>
                ) : (
                  <ToneChip tone="neutral">Calibrated</ToneChip>
                )}
              </TeamTableCell>
            </TeamTableDataRow>
          ))}
        </PeoplePagedTableShell>
      )}
    </div>
  );
}
