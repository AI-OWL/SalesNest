"use client";

import {
  Card,
  CardContent,
  CardFooter,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Delta, DeltaIcon, DeltaValue } from "@/components/ui/dashboard-4-utils/delta";

export type DashboardStat = {
  label: string;
  value: string;
  /** Period-over-period change %. Null hides the delta. */
  delta: number | null;
  hint: string;
};

export function DashboardStats({ stats }: { stats: readonly DashboardStat[] }) {
  return (
    <>
      {stats.map((s) => (
        <StatCard key={s.label} stat={s} />
      ))}
    </>
  );
}

function StatCard({ stat }: { stat: DashboardStat }) {
  const { label, value, delta, hint } = stat;
  return (
    <Card className="gap-0 py-0">
      <CardHeader className="p-4 pb-2">
        <CardTitle className="text-xs font-normal text-muted-foreground">{label}</CardTitle>
      </CardHeader>
      <CardContent className="px-4 pb-2">
        <p className="text-balance text-2xl font-semibold tracking-tight tabular-nums">{value}</p>
      </CardContent>
      <CardFooter className="gap-1.5 px-4 pb-4 text-xs">
        {delta != null && Number.isFinite(delta) ? (
          <Delta value={delta} variant="default">
            <DeltaIcon />
            <DeltaValue />
          </Delta>
        ) : null}
        <span className="text-pretty text-muted-foreground">{hint}</span>
      </CardFooter>
    </Card>
  );
}
