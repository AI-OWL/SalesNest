'use client';

import { cn } from '@/lib/utils';
import {
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export type TrajectoryRow = {
  name: string;
  kia: number | null;
  toyota: number | null;
  hyundai: number | null;
  honda: number | null;
};

const COLORS = {
  kia: '#E11D48',
  toyota: '#2563EB',
  hyundai: '#0891B2',
  honda: '#6366F1',
} as const;

export function CompanyIntelOemTrajectoryChart({
  data,
  title,
  subtitle,
}: {
  data: TrajectoryRow[];
  title: string;
  subtitle?: string;
}) {
  if (!data.length) {
    return (
      <p className="text-sm text-muted-foreground">
        No trajectory points for this range — run <strong>Refresh national data</strong> after upgrading the report
        schema.
      </p>
    );
  }

  return (
    <div className="w-full">
      {(title || subtitle) && (
        <div className="mb-3">
          {title ? <h3 className="text-lg font-semibold text-foreground">{title}</h3> : null}
          {subtitle ? <p className={cn('text-xs text-muted-foreground', title && 'mt-1')}>{subtitle}</p> : null}
        </div>
      )}
      <div className="h-[min(380px,45vh)] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <LineChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid strokeDasharray="3 3" className="stroke-muted" />
            <XAxis dataKey="name" tick={{ fontSize: 10 }} interval="preserveStartEnd" />
            <YAxis
              tick={{ fontSize: 10 }}
              domain={[0, 'auto']}
              tickFormatter={(v) => `${v}%`}
            />
            <Tooltip
              formatter={(v: number | string) => [`${v}%`, '']}
              contentStyle={{ fontSize: 11 }}
            />
            <Legend wrapperStyle={{ fontSize: 11 }} />
            <Line type="monotone" dataKey="kia" name="KIA" stroke={COLORS.kia} strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="toyota" name="Toyota" stroke={COLORS.toyota} strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="hyundai" name="Hyundai" stroke={COLORS.hyundai} strokeWidth={2} dot={false} />
            <Line type="monotone" dataKey="honda" name="Honda" stroke={COLORS.honda} strokeWidth={2} dot={false} />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
