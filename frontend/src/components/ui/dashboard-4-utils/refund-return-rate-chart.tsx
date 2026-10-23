"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { CartesianGrid, Line, LineChart, XAxis } from "recharts";

import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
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

export type CoachingRiskPoint = {
  day: string;
  riskRate: number;
};

const chartConfig = {
  riskRate: {
    label: "At-risk %",
    color: "var(--chart-1)",
  },
} satisfies ChartConfig;

export function RefundReturnRateChart({
  series,
  headlinePct,
  title = "Coaching risk",
  description = "Share of reps needing attention",
  headlineLabel = "of enrolled reps flagged",
  footerHref = "/analytics?section=team",
  footerLabel = "Open coaching view",
}: {
  series: readonly CoachingRiskPoint[];
  headlinePct: number;
  title?: string;
  description?: string;
  headlineLabel?: string;
  footerHref?: string;
  footerLabel?: string;
}) {
  const first = series[0];
  const lastW = series.at(-1) ?? first;
  const trendPct =
    first && first.riskRate > 0 && lastW
      ? ((lastW.riskRate - first.riskRate) / first.riskRate) * 100
      : 0;

  return (
    <Card className="md:col-span-2">
      <CardHeader className="flex flex-col sm:flex-row sm:items-start sm:justify-between">
        <div className="space-y-1">
          <CardTitle className="text-base font-semibold">{title}</CardTitle>
          <CardDescription>{description}</CardDescription>
        </div>
        <div className="space-y-1 sm:text-right">
          <CardTitle className="tabular-nums">
            {Number.isFinite(headlinePct) ? headlinePct.toFixed(1) : "0.0"}%
          </CardTitle>
          <CardDescription>{headlineLabel}</CardDescription>
        </div>
      </CardHeader>
      <CardContent className="mt-auto">
        {series.length < 2 ? (
          <p className="flex h-56 items-center justify-center text-sm text-muted-foreground">
            Risk trend appears after a few days of activity.
          </p>
        ) : (
          <ChartContainer className="aspect-auto h-56 w-full" config={chartConfig}>
            <LineChart
              accessibilityLayer
              data={[...series]}
              margin={{ left: 12, right: 12, top: 12, bottom: 0 }}
            >
              <CartesianGrid horizontal={false} strokeDasharray="3 3" />
              <XAxis
                axisLine={false}
                dataKey="day"
                interval={1}
                minTickGap={8}
                tickLine={false}
                tickMargin={8}
              />
              <ChartTooltip content={<ChartTooltipContent indicator="line" />} />
              <Line
                dataKey="riskRate"
                dot={false}
                stroke="var(--color-riskRate)"
                strokeWidth={2.5}
                type="monotone"
              />
            </LineChart>
          </ChartContainer>
        )}
      </CardContent>
      <CardFooter>
        <div className="flex min-w-0 flex-1 flex-wrap items-center gap-1 text-xs text-muted-foreground">
          <Delta value={trendPct}>
            <DeltaIcon />
            <DeltaValue />
          </Delta>
          <span className="inline-flex min-w-0 text-pretty">vs first day in range</span>
        </div>
        <Button asChild className="text-muted-foreground" size="xs" variant="ghost">
          <Link href={footerHref}>
            {footerLabel}
            <ArrowRight data-icon="inline-end" aria-hidden />
          </Link>
        </Button>
      </CardFooter>
    </Card>
  );
}
