"use client";

import * as React from "react";
import { LabelList, Pie, PieChart } from "recharts";

import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  type ChartConfig,
  ChartContainer,
  ChartLegend,
  ChartLegendContent,
} from "@/components/ui/chart";

export type CategoryMixDatum = {
  category: string;
  /** Percent of total (0–100). Usually sums to 100. */
  share: number;
};

const SLICE_PALETTE = [
  "var(--chart-1)",
  "var(--chart-2)",
  "var(--chart-3)",
  "var(--chart-4)",
  "var(--chart-5)",
] as const;

const MAX_NAMED_SLICES = 4;

function consolidateTopFourAndOthers(data: readonly CategoryMixDatum[]): CategoryMixDatum[] {
  if (data.length <= MAX_NAMED_SLICES) return [...data];
  const sorted = [...data].sort((a, b) => b.share - a.share);
  const head = sorted.slice(0, MAX_NAMED_SLICES);
  const tail = sorted.slice(MAX_NAMED_SLICES);
  const othersShare = tail.reduce((sum, row) => sum + row.share, 0);
  return [...head, { category: "Others", share: othersShare }];
}

type SliceRow = {
  key: string;
  category: string;
  share: number;
  fill: string;
};

function buildSlices(data: readonly CategoryMixDatum[]): {
  chartConfig: ChartConfig;
  pieData: SliceRow[];
} {
  const chartConfig: ChartConfig = {
    share: { label: "Share" },
  };

  const pieData: SliceRow[] = data.map((row, i) => {
    const key = `s${i}`;
    const color = SLICE_PALETTE[i % SLICE_PALETTE.length];
    chartConfig[key] = { label: row.category, color };
    return {
      key,
      category: row.category,
      share: row.share,
      fill: `var(--color-${key})`,
    };
  });

  return { chartConfig, pieData };
}

export function CategoryRankChart({
  data,
  title = "Score mix",
  description = "Share of reps by score band.",
  className,
}: {
  data: readonly CategoryMixDatum[];
  title?: string;
  description?: string;
  className?: string;
}) {
  const { chartConfig, pieData } = React.useMemo(
    () => buildSlices(consolidateTopFourAndOthers(data)),
    [data],
  );

  const empty = pieData.length === 0 || pieData.every((r) => r.share <= 0);

  return (
    <Card className={className ?? "md:col-span-2 lg:col-span-2"}>
      <CardHeader>
        <CardTitle className="text-base font-semibold">{title}</CardTitle>
        <CardDescription>{description}</CardDescription>
      </CardHeader>
      <CardContent className="my-auto p-0 pb-4">
        {empty ? (
          <p className="px-6 py-10 text-center text-sm text-muted-foreground">
            No score distribution yet for this range.
          </p>
        ) : (
          <ChartContainer className="aspect-auto h-72 w-full" config={chartConfig}>
            <PieChart>
              <Pie
                cornerRadius={4}
                data={pieData}
                dataKey="share"
                innerRadius={50}
                nameKey="key"
                outerRadius="88%"
                stroke="var(--card)"
                strokeWidth={4}
              >
                <LabelList
                  className="fill-background font-medium"
                  dataKey="share"
                  fill="currentColor"
                  fontWeight={500}
                  formatter={(label: unknown) => {
                    const n = Number(label);
                    return Number.isFinite(n) ? `${n}%` : String(label ?? "");
                  }}
                  position="inside"
                  stroke="none"
                />
              </Pie>
              <ChartLegend
                content={<ChartLegendContent className="flex flex-wrap gap-3 pt-2" nameKey="key" />}
              />
            </PieChart>
          </ChartContainer>
        )}
      </CardContent>
    </Card>
  );
}
