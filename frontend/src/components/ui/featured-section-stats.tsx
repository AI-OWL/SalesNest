'use client'

import {
  Area,
  AreaChart,
  ResponsiveContainer,
  Tooltip,
} from 'recharts'

export type FeaturedStat = {
  value: string
  label: string
}

export type FeaturedSectionStatsProps = {
  lead: string
  support: string
  stats: FeaturedStat[]
  /** Chart series — e.g. ramp days falling week by week */
  chartData?: { name: string; value: number }[]
  chartLabel?: string
  className?: string
}

const DEFAULT_RAMP = [
  { name: 'Wk 1', value: 90 },
  { name: 'Wk 2', value: 78 },
  { name: 'Wk 4', value: 64 },
  { name: 'Wk 6', value: 52 },
  { name: 'Wk 8', value: 44 },
  { name: 'Wk 10', value: 40 },
  { name: 'Wk 12', value: 38 },
]

export default function FeaturedSectionStats({
  lead,
  support,
  stats,
  chartData = DEFAULT_RAMP,
  chartLabel = 'Team readiness over a Hatch cohort',
  className = '',
}: FeaturedSectionStatsProps) {
  return (
    <section className={`mx-auto w-full max-w-6xl text-left ${className}`}>
      <div className="px-[clamp(16px,4vw,32px)]">
        <h3 className="font-[family-name:var(--font-display)] text-[clamp(1.35rem,3vw,2.35rem)] font-semibold leading-[1.2] tracking-tight text-[color:var(--text,#0f172a)]">
          {lead}{' '}
          <span className="font-normal text-slate-500">{support}</span>
        </h3>

        <div className="mt-8 grid grid-cols-2 gap-5 sm:mt-10 sm:grid-cols-4 sm:gap-6">
          {stats.map((stat) => (
            <div key={stat.label}>
              <p className="text-[clamp(1.5rem,2.8vw,1.85rem)] font-semibold tabular-nums tracking-tight text-[color:var(--text,#0f172a)]">
                {stat.value}
              </p>
              <p className="mt-1 text-sm leading-snug text-slate-500">{stat.label}</p>
            </div>
          ))}
        </div>
      </div>

      <div className="mt-6 w-full px-[clamp(8px,2vw,16px)] sm:mt-8">
        <p className="mb-2 px-2 text-[11px] font-semibold uppercase tracking-[0.16em] text-slate-400">
          {chartLabel}
        </p>
        <div className="h-36 w-full sm:h-44">
          <ResponsiveContainer width="100%" height="100%">
            <AreaChart data={chartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
              <defs>
                <linearGradient id="snFeaturedRamp" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="5%" stopColor="#4f8ef7" stopOpacity={0.35} />
                  <stop offset="95%" stopColor="#4f8ef7" stopOpacity={0} />
                </linearGradient>
              </defs>
              <Tooltip
                contentStyle={{
                  borderRadius: 10,
                  border: '1px solid #e2e8f0',
                  fontSize: 12,
                  boxShadow: '0 8px 24px -12px rgba(15,23,42,0.18)',
                }}
                formatter={(value: number | string) => [`${value} days`, 'Ramp']}
                labelFormatter={(label) => String(label)}
              />
              <Area
                type="monotone"
                dataKey="value"
                stroke="#4f8ef7"
                strokeWidth={2.25}
                fillOpacity={1}
                fill="url(#snFeaturedRamp)"
              />
            </AreaChart>
          </ResponsiveContainer>
        </div>
        <div className="mt-1 flex justify-between px-2 text-[11px] text-slate-400">
          <span>Without a system: ~90 days</span>
          <span className="font-medium text-[#4f8ef7]">With Hatch: 38 days</span>
        </div>
      </div>
    </section>
  )
}
