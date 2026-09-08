'use client';

import { useCallback, useMemo, useRef, useState } from 'react';
import {
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
  ReferenceLine,
} from 'recharts';
import { Download, Link2, Sparkles, TrendingUp } from 'lucide-react';
import {
  CardHeading,
  CHART_AXIS,
  CHART_GRID,
  CHART_H,
} from '@/components/analytics/analyticsUi';
import { PeoplePanel } from '@/features/owner-portfolio/people-readiness/PeoplePanel';
import { PeopleKpiRow } from '@/features/owner-portfolio/people-readiness/PeopleTable';
import { WORKSPACE_KPI_ICON_SHELL } from '@/components/hatch/hatchUiTokens';
import { cn } from '@/lib/utils';
import {
  formatMoneyShort,
  type ReadinessRevenuePoint,
  type RevenueFinancialsModel,
} from '@/features/owner-portfolio/revenue-financials/model';

type ScatterPoint = ReadinessRevenuePoint & { x: number; y: number };

function linearRegression(points: { x: number; y: number }[]) {
  const n = points.length;
  if (n < 2) return { slope: 0, intercept: 0, r2: 0 };
  let sumX = 0;
  let sumY = 0;
  let sumXY = 0;
  let sumXX = 0;
  let sumYY = 0;
  for (const p of points) {
    sumX += p.x;
    sumY += p.y;
    sumXY += p.x * p.y;
    sumXX += p.x * p.x;
    sumYY += p.y * p.y;
  }
  const denom = n * sumXX - sumX * sumX;
  const slope = denom === 0 ? 0 : (n * sumXY - sumX * sumY) / denom;
  const intercept = (sumY - slope * sumX) / n;
  const ssTot = sumYY - (sumY * sumY) / n;
  const ssRes = points.reduce((s, p) => {
    const pred = intercept + slope * p.x;
    return s + (p.y - pred) ** 2;
  }, 0);
  const r2 = ssTot <= 0 ? 0 : Math.max(0, 1 - ssRes / ssTot);
  return { slope, intercept, r2 };
}

function CorrTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: Array<{ payload: ScatterPoint }>;
}) {
  if (!active || !payload?.length) return null;
  const row = payload[0]!.payload;
  return (
    <div className="rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2.5 shadow-[0_8px_24px_rgba(0,0,0,0.18)]">
      <p className="text-[12.5px] font-semibold text-[color:var(--t1)]">{row.name}</p>
      <p className="mt-0.5 text-[11.5px] text-[color:var(--t3)]">{row.store}</p>
      <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-1 text-[12px]">
        <span className="text-[color:var(--t3)]">Readiness</span>
        <span className="text-right font-semibold tabular-nums text-[color:var(--t1)]">
          {row.readinessScore}
        </span>
        <span className="text-[color:var(--t3)]">Close rate</span>
        <span className="text-right font-semibold tabular-nums text-[color:var(--t1)]">
          {row.closeRate}%
        </span>
        <span className="text-[color:var(--t3)]">Rev / rep</span>
        <span className="text-right font-semibold tabular-nums text-[color:var(--t1)]">
          {formatMoneyShort(row.revenuePerRep)}
        </span>
      </div>
    </div>
  );
}

/** Serialize the export panel (SVG chart + callout) to a PNG for board decks. */
async function exportNodeAsPng(node: HTMLElement, filename: string) {
  const rect = node.getBoundingClientRect();
  const width = Math.max(640, Math.ceil(rect.width));
  const height = Math.max(420, Math.ceil(rect.height));
  const svg = node.querySelector('svg');

  const styles = getComputedStyle(document.documentElement);
  const bg = styles.getPropertyValue('--s3').trim() || '#ffffff';
  const t1 = styles.getPropertyValue('--t1').trim() || '#111';
  const t2 = styles.getPropertyValue('--t2').trim() || '#555';
  const blue = styles.getPropertyValue('--blue').trim() || '#2563eb';
  const line = styles.getPropertyValue('--line2').trim() || '#e5e7eb';

  const callout = node.querySelector('[data-export-callout]')?.textContent?.trim() ?? '';
  const title = node.querySelector('[data-export-title]')?.textContent?.trim() ?? 'Readiness → Revenue';
  const subtitle =
    node.querySelector('[data-export-subtitle]')?.textContent?.trim() ??
    'Hatch / Voice readiness vs close rate';

  let chartSvg = '';
  if (svg) {
    const clone = svg.cloneNode(true) as SVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    if (!clone.getAttribute('width')) clone.setAttribute('width', String(width - 48));
    if (!clone.getAttribute('height')) clone.setAttribute('height', '320');
    chartSvg = new XMLSerializer().serializeToString(clone);
  }

  const wrapper = `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height + 24}" viewBox="0 0 ${width} ${height + 24}">
  <rect width="100%" height="100%" fill="${bg}"/>
  <text x="24" y="36" font-family="ui-sans-serif, system-ui, sans-serif" font-size="11" font-weight="600" fill="${blue}" letter-spacing="0.08em">OWNER · REVENUE &amp; FINANCIALS</text>
  <text x="24" y="64" font-family="ui-sans-serif, system-ui, sans-serif" font-size="22" font-weight="700" fill="${t1}">${escapeXml(title)}</text>
  <text x="24" y="86" font-family="ui-sans-serif, system-ui, sans-serif" font-size="13" fill="${t2}">${escapeXml(subtitle)}</text>
  <rect x="24" y="102" width="${width - 48}" height="56" rx="10" fill="transparent" stroke="${line}"/>
  <foreignObject x="36" y="112" width="${width - 72}" height="40">
    <div xmlns="http://www.w3.org/1999/xhtml" style="font:600 14px ui-sans-serif,system-ui,sans-serif;color:${t1};line-height:1.35">${escapeXml(callout)}</div>
  </foreignObject>
  <g transform="translate(24, 172)">
    ${chartSvg}
  </g>
</svg>`;

  const blob = new Blob([wrapper], { type: 'image/svg+xml;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  try {
    const img = await loadImage(url);
    const canvas = document.createElement('canvas');
    const scale = 2;
    canvas.width = width * scale;
    canvas.height = (height + 24) * scale;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas unavailable');
    ctx.scale(scale, scale);
    ctx.fillStyle = bg;
    ctx.fillRect(0, 0, width, height + 24);
    ctx.drawImage(img, 0, 0, width, height + 24);
    const png = canvas.toDataURL('image/png');
    const a = document.createElement('a');
    a.href = png;
    a.download = filename;
    a.click();
  } finally {
    URL.revokeObjectURL(url);
  }
}

function escapeXml(s: string) {
  return s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function loadImage(url: string) {
  return new Promise<HTMLImageElement>((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Failed to render export image'));
    img.src = url;
  });
}

export function ReadinessRevenueCorrelationTab({ model }: { model: RevenueFinancialsModel }) {
  const exportRef = useRef<HTMLElement | null>(null);
  const [exporting, setExporting] = useState(false);
  const [yMetric, setYMetric] = useState<'close' | 'revenue'>('close');

  const points = useMemo<ScatterPoint[]>(
    () =>
      model.readinessCorrelation.map((r) => ({
        ...r,
        x: r.readinessScore,
        y: yMetric === 'close' ? r.closeRate : r.revenuePerRep,
      })),
    [model.readinessCorrelation, yMetric],
  );

  const { slope, intercept, r2 } = useMemo(() => linearRegression(points), [points]);

  const trendLine = useMemo(() => {
    const xs = points.map((p) => p.x);
    const minX = Math.min(...xs, 30);
    const maxX = Math.max(...xs, 95);
    return [
      { x: minX, y: intercept + slope * minX },
      { x: maxX, y: intercept + slope * maxX },
    ];
  }, [points, slope, intercept]);

  const callout = model.correlationCallout;
  const calloutText = `Reps scoring 80+ in Hatch/Voice close ${callout.liftPct}% more deals than reps scoring below 60 (${callout.highCloseRate}% vs ${callout.lowCloseRate}% close rate).`;

  const handleExport = useCallback(async () => {
    if (!exportRef.current) return;
    setExporting(true);
    try {
      await exportNodeAsPng(
        exportRef.current,
        `readiness-to-revenue-${new Date().toISOString().slice(0, 10)}.png`,
      );
    } finally {
      setExporting(false);
    }
  }, []);

  return (
    <div className="space-y-5 sm:space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <p className="max-w-2xl text-[12.5px] text-[color:var(--t2)]">
          Flagship proof chart — readiness score vs close rate (or revenue per rep). Export as a
          standalone image for board decks.
        </p>
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex rounded-md border border-[color:var(--line2)] bg-[color:var(--s4)] p-0.5"
            role="tablist"
            aria-label="Y-axis metric"
          >
            {(
              [
                { id: 'close' as const, label: 'Close rate' },
                { id: 'revenue' as const, label: 'Rev / rep' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                role="tab"
                aria-selected={yMetric === opt.id}
                onClick={() => setYMetric(opt.id)}
                className={cn(
                  'rounded-[6px] px-3 py-1.5 text-[12px] font-medium transition-colors',
                  yMetric === opt.id
                    ? 'bg-[color:var(--s3)] text-[color:var(--t1)] ring-1 ring-[color:var(--line)]'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                {opt.label}
              </button>
            ))}
          </div>
          <button
            type="button"
            onClick={handleExport}
            disabled={exporting || points.length === 0}
            className="inline-flex items-center gap-1.5 rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s2)] disabled:opacity-50"
          >
            <Download className="size-3.5" aria-hidden />
            {exporting ? 'Exporting…' : 'Export PNG'}
          </button>
        </div>
      </div>

      <PeopleKpiRow
        metrics={[
          {
            title: 'Lift (80+ vs <60)',
            value: callout.liftPct ? `+${callout.liftPct}%` : '—',
            caption: 'More deals closed at high readiness',
            icon: Sparkles,
            iconShell: WORKSPACE_KPI_ICON_SHELL.emerald,
            valueClassName: 'text-[color:var(--g)]',
          },
          {
            title: 'High readiness close',
            value: callout.highCloseRate ? `${callout.highCloseRate}%` : '—',
            caption: 'Reps scoring 80+',
            icon: TrendingUp,
            iconShell: WORKSPACE_KPI_ICON_SHELL.sky,
          },
          {
            title: 'Correlation R²',
            value: r2 ? r2.toFixed(2) : '—',
            caption: 'Trend-line fit on this snapshot',
            icon: Link2,
            iconShell: WORKSPACE_KPI_ICON_SHELL.violet,
          },
        ]}
      />

      <PeoplePanel className="ring-1 ring-[color:color-mix(in_oklab,var(--blue)_18%,transparent)]">
        <div
          ref={(el) => {
            exportRef.current = el;
          }}
        >
          <div data-export-title className="sr-only">
            Readiness → Revenue
          </div>
          <div data-export-subtitle className="sr-only">
            {yMetric === 'close'
              ? 'Hatch / Voice readiness vs close rate'
              : 'Hatch / Voice readiness vs revenue per rep'}
          </div>
          <CardHeading
            icon={Link2}
            iconShell={WORKSPACE_KPI_ICON_SHELL.blue}
            title="Readiness → Revenue"
            subtitle={
              yMetric === 'close'
                ? 'X = Hatch/Voice readiness · Y = close rate %'
                : 'X = Hatch/Voice readiness · Y = revenue per rep'
            }
            action={
              <span className="rounded-md bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s4))] px-2 py-1 text-[11px] font-semibold uppercase tracking-[0.06em] text-[color:var(--blue)]">
                Flagship
              </span>
            }
          />

          <div
            data-export-callout
            className="mt-4 rounded-[10px] border border-[color:color-mix(in_oklab,var(--g)_28%,var(--line2))] bg-[color:color-mix(in_oklab,var(--g)_8%,var(--s2))] px-4 py-3 text-[13.5px] font-medium leading-snug text-[color:var(--t1)]"
          >
            {calloutText}
          </div>

          {points.length === 0 ? (
            <p className="mt-8 py-10 text-center text-[13px] text-[color:var(--t2)]">
              Not enough readiness × performance points to plot yet.
            </p>
          ) : (
            <div className={`mt-5 w-full ${CHART_H.lg}`}>
              <ResponsiveContainer width="100%" height="100%">
                <ScatterChart margin={{ top: 12, right: 16, left: 4, bottom: 8 }}>
                  <CartesianGrid {...CHART_GRID} />
                  <XAxis
                    type="number"
                    dataKey="x"
                    name="Readiness"
                    domain={[25, 100]}
                    {...CHART_AXIS}
                    label={{
                      value: 'Readiness score',
                      position: 'insideBottom',
                      offset: -2,
                      style: { fill: 'var(--t3)', fontSize: 11 },
                    }}
                  />
                  <YAxis
                    type="number"
                    dataKey="y"
                    name={yMetric === 'close' ? 'Close rate' : 'Rev / rep'}
                    {...CHART_AXIS}
                    tickFormatter={(v) =>
                      yMetric === 'close' ? `${v}%` : formatMoneyShort(Number(v))
                    }
                    width={56}
                    label={{
                      value: yMetric === 'close' ? 'Close rate %' : 'Revenue / rep',
                      angle: -90,
                      position: 'insideLeft',
                      style: { fill: 'var(--t3)', fontSize: 11 },
                    }}
                  />
                  <ZAxis range={[60, 60]} />
                  <Tooltip content={<CorrTooltip />} cursor={{ strokeDasharray: '4 4' }} />
                  <ReferenceLine x={60} stroke="var(--a)" strokeDasharray="4 4" />
                  <ReferenceLine x={80} stroke="var(--g)" strokeDasharray="4 4" />
                  <Scatter
                    name="Trend"
                    data={trendLine}
                    line={{ stroke: 'var(--blue)', strokeWidth: 2 }}
                    shape={() => <g />}
                    legendType="line"
                  />
                  <Scatter name="Reps" data={points} fill="var(--blue)">
                    {points.map((p) => (
                      <Cell
                        key={p.id}
                        fill={
                          p.readinessScore >= 80
                            ? 'var(--g)'
                            : p.readinessScore < 60
                              ? 'var(--a)'
                              : 'var(--blue)'
                        }
                      />
                    ))}
                  </Scatter>
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          )}

          <div className="mt-3 flex flex-wrap gap-4 text-[11.5px] text-[color:var(--t3)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[color:var(--g)]" /> 80+ readiness
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[color:var(--blue)]" /> Mid band
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2 rounded-full bg-[color:var(--a)]" /> Below 60
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-px w-4 bg-[color:var(--blue)]" /> Trend line
            </span>
          </div>
        </div>
      </PeoplePanel>
    </div>
  );
}
