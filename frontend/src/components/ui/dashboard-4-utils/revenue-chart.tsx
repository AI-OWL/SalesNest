"use client";

import Link from "next/link";
import { useId, useMemo, useState } from "react";
import { Area, AreaChart, CartesianGrid, XAxis } from "recharts";
import { ArrowRight } from "lucide-react";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import { Delta, DeltaIcon, DeltaValue } from "@/components/ui/dashboard-4-utils/delta";
import {
  formatChartAxisTick,
  formatChartTooltipDate,
} from "@/components/ui/dashboard-4-utils/formater";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

type PeriodDays = 7 | 14 | 30 | 60 | 90;

const xAxisIntervalByPeriod: Record<PeriodDays, number> = {
  7: 0,
  14: 1,
  30: 3,
  60: 4,
  90: 6,
};

export type TrendRow = {
  date: string;
  value: number;
};

const chartConfig = {
  value: {
    label: "Team readiness",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

export function RevenueChart({
  data,
  title = "Team readiness",
  valueSuffix = "%",
  reportHref = "/analytics?section=team",
  reportLabel = "Open team analytics",
}: {
  data: readonly TrendRow[];
  title?: string;
  valueSuffix?: string;
  reportHref?: string;
  reportLabel?: string;
}) {
  const chartUid = useId().replace(/:/g, "");
  const idAreaGradient = `analytics-area-grad-${chartUid}`;
  const [periodDays, setPeriodDays] = useState<PeriodDays>(30);

  const chartRows = useMemo(() => {
    if (!data.length) return [] as TrendRow[];
    return data.slice(-periodDays);
  }, [data, periodDays]);

  const growthPct = useMemo(() => {
    const first = chartRows[0]?.value ?? 0;
    const last = chartRows.at(-1)?.value ?? first;
    if (!first) return last ? 100 : 0;
    return ((last - first) / first) * 100;
  }, [chartRows]);

  let xAxisMinTickGap: number | undefined;
  if (periodDays <= 7) {
    xAxisMinTickGap = undefined;
  } else {
    xAxisMinTickGap = Math.max(8, Math.min(52, Math.floor(periodDays / 2)));
  }

  return (
    <Card className="md:col-span-2 lg:col-span-4">
      <CardHeader className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle className="text-balance text-base font-semibold">{title}</CardTitle>
        <Select
          onValueChange={(v) => setPeriodDays(Number(v) as PeriodDays)}
          value={String(periodDays)}
        >
          <SelectTrigger aria-label="Trend time range" className="w-full min-w-36 sm:w-fit" size="sm">
            <SelectValue placeholder="Range" />
          </SelectTrigger>
          <SelectContent align="end">
            <SelectItem value="7">Last 7 days</SelectItem>
            <SelectItem value="14">Last 14 days</SelectItem>
            <SelectItem value="30">Last 30 days</SelectItem>
            <SelectItem value="60">Last 60 days</SelectItem>
            <SelectItem value="90">Last 90 days</SelectItem>
          </SelectContent>
        </Select>
      </CardHeader>
      <CardContent>
        {chartRows.length < 2 ? (
          <p className="flex h-60 items-center justify-center text-sm text-muted-foreground">
            Not enough trend points in this range yet.
          </p>
        ) : (
          <ChartContainer className="aspect-auto h-60 w-full p-0" config={chartConfig}>
            <AreaChart
              accessibilityLayer
              data={[...chartRows]}
              margin={{ left: 24, right: 8, top: 8, bottom: 0 }}
            >
              <defs>
                <linearGradient id={idAreaGradient} x1="0" x2="0" y1="0" y2="1">
                  <stop offset="0%" stopColor="var(--color-value)" stopOpacity={0.2} />
                  <stop offset="100%" stopColor="var(--color-value)" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid horizontal={false} strokeDasharray="3 3" />
              <XAxis
                axisLine={false}
                dataKey="date"
                interval={xAxisIntervalByPeriod[periodDays]}
                minTickGap={xAxisMinTickGap}
                tickFormatter={(value) => formatChartAxisTick(String(value), periodDays)}
                tickLine={false}
                tickMargin={8}
              />
              <ChartTooltip
                content={
                  <ChartTooltipContent
                    className="min-w-36"
                    indicator="line"
                    formatter={(v) => (
                      <span className="font-mono font-medium tabular-nums">
                        {Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 })}
                        {valueSuffix}
                      </span>
                    )}
                    labelFormatter={(_, payload) => {
                      const row = payload?.[0]?.payload as TrendRow | undefined;
                      if (!row?.date) return "";
                      return formatChartTooltipDate(row.date, "short");
                    }}
                  />
                }
              />
              <Area
                dataKey="value"
                dot={false}
                fill={`url(#${idAreaGradient})`}
                stroke="var(--color-value)"
                strokeWidth={2}
                type="monotone"
              />
            </AreaChart>
          </ChartContainer>
        )}
      </CardContent>
      <CardFooter className="justify-between gap-3">
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <Delta value={growthPct}>
            <DeltaIcon />
            <DeltaValue />
          </Delta>
          <span className="inline-flex min-w-0 text-pretty">
            vs first day in last {periodDays} days.
          </span>
        </div>
        <Button asChild className="text-muted-foreground" size="xs" variant="ghost">
          <Link href={reportHref}>
            {reportLabel}
            <ArrowRight data-icon="inline-end" aria-hidden />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
