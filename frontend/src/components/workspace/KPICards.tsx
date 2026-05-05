'use client';

import type { LucideIcon } from 'lucide-react';
import { Activity, GraduationCap, PieChart, Users } from 'lucide-react';
import { useQuery } from '@tanstack/react-query';
import { WorkspaceKpiStatisticCard } from '@/components/ui/statistics-card-1';

export type KpiRange = '7d' | '30d' | '90d';

export interface KPIData {
  enrolled: number;
  avg_completion: number;
  sessions_week: number;
  graduated: number;
  deltas: {
    enrolled: number | null;
    completion: number | null;
    sessions: number | null;
    graduated: number | null;
  };
}

const MOCK_KPI: KPIData = {
  enrolled: 24,
  avg_completion: 67,
  sessions_week: 148,
  graduated: 9,
  deltas: {
    enrolled: 6,
    completion: 12,
    sessions: 31,
    graduated: 3,
  },
};

type CardDef = {
  label: string;
  valueKey: keyof Pick<KPIData, 'enrolled' | 'avg_completion' | 'sessions_week' | 'graduated'>;
  deltaKey: keyof KPIData['deltas'];
  unit: string | null;
  deltaAsPercent: boolean;
  headerIcon: LucideIcon;
  /** Ring color only; outer shell already applies `ring-1 ring-inset`. */
  headerIconShellClassName: string;
};

const CARDS: CardDef[] = [
  {
    label: 'Enrolled reps',
    valueKey: 'enrolled',
    deltaKey: 'enrolled',
    unit: null,
    deltaAsPercent: false,
    headerIcon: Users,
    headerIconShellClassName: 'bg-sky-500/10 text-sky-400 ring-sky-500/25',
  },
  {
    label: 'Avg completion',
    valueKey: 'avg_completion',
    deltaKey: 'completion',
    unit: '%',
    deltaAsPercent: true,
    headerIcon: PieChart,
    headerIconShellClassName: 'bg-violet-500/10 text-violet-300 ring-violet-500/25',
  },
  {
    label: 'Sessions / week',
    valueKey: 'sessions_week',
    deltaKey: 'sessions',
    unit: null,
    deltaAsPercent: false,
    headerIcon: Activity,
    headerIconShellClassName: 'bg-orange-500/10 text-orange-300 ring-orange-400/30',
  },
  {
    label: 'Graduated',
    valueKey: 'graduated',
    deltaKey: 'graduated',
    unit: null,
    deltaAsPercent: false,
    headerIcon: GraduationCap,
    headerIconShellClassName: 'bg-yellow-500/10 text-yellow-200 ring-yellow-400/35',
  },
];

function normalizePayload(raw: unknown): KPIData | null {
  if (!raw || typeof raw !== 'object') return null;
  const o = raw as Record<string, unknown>;
  const deltas = (o.deltas && typeof o.deltas === 'object' ? o.deltas : {}) as Record<string, unknown>;
  const enrolled = Number(o.enrolled);
  const avg_completion = Number(o.avg_completion);
  const sessions_week = Number(o.sessions_week);
  const graduated = Number(o.graduated);
  if ([enrolled, avg_completion, sessions_week, graduated].some((n) => Number.isNaN(n))) return null;
  const numOrNull = (v: unknown): number | null => {
    if (v === null || v === undefined) return null;
    const n = Number(v);
    return Number.isNaN(n) ? null : n;
  };
  return {
    enrolled,
    avg_completion,
    sessions_week,
    graduated,
    deltas: {
      enrolled: numOrNull(deltas.enrolled),
      completion: numOrNull(deltas.completion),
      sessions: numOrNull(deltas.sessions),
      graduated: numOrNull(deltas.graduated),
    },
  };
}

function mergeWithMock(data: KPIData): KPIData {
  const stub =
    data.enrolled === 0 &&
    data.avg_completion === 0 &&
    data.sessions_week === 0 &&
    data.graduated === 0;
  if (stub) return MOCK_KPI;
  return data;
}

function formatDelta(
  n: number | null | undefined,
  asPercent: boolean,
): { text: string; tone: 'up' | 'down' | 'neutral' } {
  if (n == null || Number.isNaN(n)) return { text: '—', tone: 'neutral' };
  if (n === 0) return { text: '—', tone: 'neutral' };
  const up = n > 0;
  const abs = Math.abs(n);
  const body = Number.isInteger(abs) ? String(abs) : abs.toFixed(1);
  const pct = asPercent ? '%' : '';
  const sign = up ? '+' : '\u2212';
  return { text: `${sign}${body}${pct}`, tone: up ? 'up' : 'down' };
}

function comparisonLeadFromContext(context: string): string {
  const t = context.trim();
  if (/^vs\s+/i.test(t)) return t.replace(/^vs\s+/i, '').trim();
  return t || 'prior period';
}

function deltaContextForRange(range: KpiRange, card: CardDef): string {
  if (card.deltaKey === 'sessions') {
    if (range === '7d') return 'vs prior week';
    if (range === '90d') return 'vs prior 90 days';
    return 'vs last week';
  }
  if (range === '7d') return 'vs prior week';
  if (range === '90d') return 'vs prior quarter';
  return 'vs last month';
}

function formatKpiValueDisplay(value: number, unit: string | null): string {
  if (unit === '%') return `${value}${unit}`;
  return value.toLocaleString();
}

function formatKpiPriorDisplay(
  value: number,
  rawDelta: number | null,
  unit: string | null,
  deltaAsPercent: boolean,
  valueKey: CardDef['valueKey'],
): string {
  if (rawDelta == null || Number.isNaN(rawDelta)) return '—';
  const prior = value - rawDelta;
  if (valueKey === 'avg_completion') return `${Math.round(Math.max(0, Math.min(100, prior)))}%`;
  if (deltaAsPercent || unit === '%') return `${Math.round(Math.max(0, prior))}%`;
  return Math.round(Math.max(0, prior)).toLocaleString();
}

export type KPICardsProps = {
  range: KpiRange;
};

export function KPICards({ range }: KPICardsProps) {
  const { data, isFetching } = useQuery({
    queryKey: ['workspace-kpi', range],
    queryFn: async (): Promise<KPIData> => {
      try {
        const r = await fetch(`/api/workspace/kpi?range=${range}`, { credentials: 'include' });
        if (!r.ok) return MOCK_KPI;
        const parsed = normalizePayload(await r.json());
        if (!parsed) return MOCK_KPI;
        return mergeWithMock(parsed);
      } catch {
        return MOCK_KPI;
      }
    },
    staleTime: 60_000,
    placeholderData: MOCK_KPI,
  });

  const kpi = data ?? MOCK_KPI;

  return (
    <section
      aria-label="Key metrics"
      aria-busy={isFetching}
      className="grid shrink-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-4"
    >
      {CARDS.map((card, index) => {
        const raw = kpi.deltas[card.deltaKey];
        const { text, tone } = formatDelta(raw, card.deltaAsPercent);
        const value = kpi[card.valueKey];
        return (
          <WorkspaceKpiStatisticCard
            key={card.label}
            title={card.label}
            valueDisplay={formatKpiValueDisplay(value, card.unit)}
            deltaDisplay={text}
            tone={tone}
            comparisonLead={comparisonLeadFromContext(deltaContextForRange(range, card))}
            priorDisplay={formatKpiPriorDisplay(value, raw, card.unit, card.deltaAsPercent, card.valueKey)}
            motionDelayMs={index * 55}
            headerIcon={card.headerIcon}
            headerIconShellClassName={card.headerIconShellClassName}
          />
        );
      })}
    </section>
  );
}
