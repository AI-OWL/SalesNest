'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { CheckCircle2, Lock } from 'lucide-react';
import type { ModuleSummary } from '@/features/hatch-learning/api';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import {
  LB_PRIMARY_CTA_SHADOW,
  LB_TABLE_SHELL,
} from '@/lib/hatchLearnDashboardChrome';
import { formatLibraryCourseTitle } from '@/lib/library/libraryCourseDisplay';
import { FloorRoomIcon, floorRoomKeyFromModuleIndex } from './FloorRoomIcon';
import type { RoomVariant } from './floorRoomTokens';

function recentActivityBlockPct(m: ModuleSummary): number {
  const completed = Number((m as ModuleSummary & { blocks_completed?: unknown }).blocks_completed ?? 0);
  const extended = m as ModuleSummary & { total_blocks?: number };
  const totalRaw = extended.blocks_total ?? extended.total_blocks;
  const total = Number(totalRaw ?? 0);
  if (!Number.isFinite(completed) || !Number.isFinite(total) || total <= 0) return 0;
  return Math.min(100, Math.max(0, (100 * completed) / total));
}

function normalizeStatus(raw: string | undefined): 'completed' | 'in_progress' | 'not_started' {
  const s = (raw || '').toLowerCase().replace(/-/g, '_');
  if (s === 'completed') return 'completed';
  if (s === 'in_progress') return 'in_progress';
  return 'not_started';
}

const ACTIVITY_TYPE_BADGES: Record<string, string> = {
  reading: 'border border-border/80 bg-muted/50 text-foreground',
  roleplay: 'border border-primary/30 bg-primary/10 text-primary',
  drill: 'border border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-100',
  quiz: 'border border-emerald-500/35 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100',
};

const ACTIVITY_STATUS_BADGES: Record<string, string> = {
  done: 'border border-emerald-500/40 bg-emerald-500/10 text-emerald-900 dark:text-emerald-100',
  ai_roleplay: 'border border-primary/35 bg-primary/10 text-primary',
  reading: 'border border-border/80 bg-muted/40 text-foreground',
  drill: 'border border-amber-500/35 bg-amber-500/10 text-amber-900 dark:text-amber-100',
};

function ActivityTypeTag({ type }: { type: string }) {
  const label = type.charAt(0).toUpperCase() + type.slice(1);
  const cls = ACTIVITY_TYPE_BADGES[type.toLowerCase()] ?? 'border border-border bg-muted/50 text-muted-foreground';
  return (
    <span className={cn('rounded-full px-2.5 py-0.5 text-sn-xs font-semibold uppercase tracking-wide', cls)}>
      {label}
    </span>
  );
}

function FloorModuleRow({
  module,
  index,
  isActive,
  isLeft,
  onExpand,
}: {
  module: ModuleSummary;
  index: number;
  isActive: boolean;
  isLeft: boolean;
  onExpand: () => void;
}) {
  const ps = normalizeStatus(module.progress_status);
  const isLocked = ps === 'not_started' && index > 0;
  const isCompleted = ps === 'completed';
  const blockPct = recentActivityBlockPct(module);

  const activityTypes: string[] = useMemo(() => {
    const ext = module as ModuleSummary & { activity_types?: string[] };
    return ext.activity_types ?? [];
  }, [module]);

  const blocksCompleted = Number((module as ModuleSummary & { blocks_completed?: unknown }).blocks_completed ?? 0);
  const ext = module as ModuleSummary & { total_blocks?: number };
  const totalBlocks = Number(ext.blocks_total ?? ext.total_blocks ?? 0);
  const score = (module as ModuleSummary & { score?: number }).score;

  const statusLabel =
    isCompleted ? '✓ Complete' :
    ps === 'in_progress' ? `${blocksCompleted} of ${totalBlocks} done` :
    isLocked ? 'Locked' : 'Not started';

  const roomVariant: RoomVariant =
    ps === 'completed' ? 'completed' : ps === 'in_progress' ? 'active' : 'locked';

  return (
    <div className={cn('flex w-full items-center gap-0', isLeft ? 'flex-row' : 'flex-row-reverse')}>
      <div className="w-[120px] shrink-0">
        <button
          type="button"
          onClick={isLocked ? undefined : onExpand}
          disabled={isLocked}
          className={cn(
            'relative flex h-[76px] w-[110px] items-center justify-center overflow-hidden rounded-2xl border-2 transition-all',
            isActive
              ? cn('border-primary/70', LB_PRIMARY_CTA_SHADOW)
              : isCompleted
              ? 'border-emerald-500/40'
              : isLocked
              ? 'border-border/30 opacity-40 cursor-not-allowed'
              : 'border-border/50 hover:border-primary/40',
          )}
        >
          <FloorRoomIcon
            roomKey={floorRoomKeyFromModuleIndex(index)}
            variant={roomVariant}
            size={76}
            progress={ps === 'in_progress' ? Math.round(blockPct) : undefined}
          />
          {isCompleted && (
            <div className="absolute right-2 top-2 flex h-5 w-5 items-center justify-center rounded-full border border-emerald-500/60 bg-emerald-500/20">
              <CheckCircle2 className="h-3 w-3 text-emerald-400" />
            </div>
          )}
          {isLocked && (
            <div className="absolute inset-0 flex items-center justify-center bg-background/40 backdrop-blur-[1px]">
              <Lock className="h-5 w-5 text-muted-foreground/50" />
            </div>
          )}
          {ps === 'in_progress' && totalBlocks > 0 && (
            <div className="absolute bottom-0 left-0 right-0 h-1 bg-muted/60">
              <div className="h-full bg-primary/80 transition-all" style={{ width: `${blockPct}%` }} />
            </div>
          )}
        </button>
      </div>

      <div className="relative flex flex-col items-center self-stretch">
        <div
          className={cn(
            'h-3 w-3 shrink-0 rounded-full border-2 ring-2 ring-background z-10',
            isCompleted
              ? 'border-emerald-500 bg-emerald-500'
              : isActive
              ? 'border-primary bg-primary'
              : isLocked
              ? 'border-muted-foreground/30 bg-background'
              : 'border-muted-foreground/50 bg-background',
          )}
        />
      </div>

      <div className={cn('flex min-w-0 flex-1 flex-col gap-1 px-4 py-2', isLeft ? 'items-start' : 'items-end text-right')}>
        <p className="text-sn-xs font-semibold uppercase tracking-[0.18em] text-muted-foreground">
          Module {index + 1}{ps === 'in_progress' ? ' · In Progress' : ''}
        </p>
        <button
          type="button"
          onClick={isLocked ? undefined : onExpand}
          disabled={isLocked}
          className={cn(
            'text-base font-bold tracking-tight text-foreground transition-colors',
            !isLocked && 'hover:text-primary cursor-pointer',
            isLocked && 'cursor-not-allowed opacity-40',
          )}
        >
          {formatLibraryCourseTitle(module.title)}
        </button>
        <p className="text-xs text-muted-foreground">
          {totalBlocks > 0 ? `${totalBlocks} activities` : ''}
          {score !== undefined && !isLocked ? ` · Score ${score}` : ''}
        </p>
        {activityTypes.length > 0 && (
          <div className={cn('mt-1 flex flex-wrap gap-1', isLeft ? '' : 'justify-end')}>
            {activityTypes.map((t) => (
              <ActivityTypeTag key={t} type={t} />
            ))}
          </div>
        )}
        <p
          className={cn(
            'mt-0.5 text-sn-xs font-semibold',
            isCompleted ? 'text-emerald-600 dark:text-emerald-400' :
            ps === 'in_progress' ? 'text-amber-600 dark:text-amber-400' :
            isLocked ? 'text-muted-foreground/50' :
            'text-muted-foreground',
          )}
        >
          {statusLabel}
        </p>
      </div>
    </div>
  );
}

function ActiveModuleActivities({ module }: { module: ModuleSummary }) {
  const activities = useMemo(() => {
    const ext = module as ModuleSummary & { activities?: { id: string; title: string; type: string; status: string }[] };
    return ext.activities ?? [];
  }, [module]);

  const blocksCompleted = Number((module as ModuleSummary & { blocks_completed?: unknown }).blocks_completed ?? 0);
  const ext = module as ModuleSummary & { total_blocks?: number };
  const totalBlocks = Number(ext.blocks_total ?? ext.total_blocks ?? 0);

  const nextActivity = useMemo(() => activities.find((a) => a.status !== 'done'), [activities]);

  return (
    <div className={cn(LB_TABLE_SHELL, 'border-primary/25 bg-card/95')}>
      <div className="flex items-center justify-between border-b border-border/80 px-4 py-3">
        <p className="text-sm font-bold text-foreground">
          {formatLibraryCourseTitle(module.title)} activities
        </p>
        {totalBlocks > 0 && (
          <span className="rounded-full border border-border/60 bg-muted/40 px-2.5 py-0.5 text-sn-xs font-semibold text-muted-foreground tabular-nums">
            {blocksCompleted} / {totalBlocks} done
          </span>
        )}
      </div>
      <div className="divide-y divide-border/60">
        {activities.length > 0 ? (
          activities.map((activity) => {
            const isDone = activity.status === 'done';
            const dotColor =
              isDone ? 'bg-emerald-500' :
              activity.type === 'roleplay' ? 'bg-primary' :
              activity.type === 'reading' ? 'bg-primary/70' :
              'bg-amber-500';
            const badgeCls =
              ACTIVITY_STATUS_BADGES[isDone ? 'done' : activity.type] ??
              'border border-border/40 bg-muted/30 text-muted-foreground';
            const badgeLabel =
              isDone ? 'Done' : activity.type === 'roleplay' ? 'Hatch practice' : activity.type.charAt(0).toUpperCase() + activity.type.slice(1);
            return (
              <div key={activity.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center gap-3">
                  <span className={cn('h-2.5 w-2.5 shrink-0 rounded-full', dotColor)} />
                  <p className={cn('truncate text-sm', isDone ? 'text-muted-foreground line-through' : 'text-foreground')}>{activity.title}</p>
                </div>
                <span className={cn('shrink-0 rounded-full px-2.5 py-0.5 text-sn-xs font-semibold', badgeCls)}>
                  {badgeLabel}
                </span>
              </div>
            );
          })
        ) : (
          <div className="px-4 py-3 text-sm text-muted-foreground">Open this module to see activities.</div>
        )}
      </div>
      <div className="border-t border-border/60 p-4 pt-3">
        <Button asChild className={cn('w-full rounded-xl', LB_PRIMARY_CTA_SHADOW)}>
          <Link href={`/hatch/learn/modules/${module.id}`}>
            {nextActivity ? `Continue → ${nextActivity.title}` : 'Open module'}
          </Link>
        </Button>
      </div>
    </div>
  );
}

export function SalesFloorMap({
  modules,
  nextModule,
}: {
  modules: ModuleSummary[];
  nextModule: ModuleSummary | null;
}) {
  const [expandedId, setExpandedId] = useState<string | null>(nextModule?.id ?? null);

  const expandedModule = useMemo(() => modules.find((m) => m.id === expandedId) ?? null, [modules, expandedId]);

  return (
    <div className="mt-2">
      <p className="mb-4 text-sn-xs font-bold uppercase tracking-[0.22em] text-muted-foreground">
        The Sales Floor · {modules.length} Rooms
      </p>

      <div className="relative">
        <div className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-gradient-to-b from-primary/30 via-border/40 to-border/10" />

        <div className="flex flex-col gap-0">
          {modules.map((m, i) => {
            const isLeft = i % 2 === 0;
            const isActive = m.id === expandedId;
            const ps = normalizeStatus(m.progress_status);
            const isLocked = ps === 'not_started' && i > 0;

            return (
              <div key={m.id}>
                <div className="relative flex items-center py-3">
                  <div className={cn('flex flex-1 justify-end', isLeft ? '' : 'invisible pointer-events-none')}>
                    {isLeft && (
                      <FloorModuleRow
                        module={m}
                        index={i}
                        isActive={isActive}
                        isLeft={true}
                        onExpand={() => setExpandedId(isActive ? null : m.id)}
                      />
                    )}
                  </div>

                  <div className="z-10 mx-0 flex h-3 w-3 shrink-0 items-center justify-center">
                    <div
                      className={cn(
                        'h-3 w-3 rounded-full border-2 ring-2 ring-background',
                        ps === 'completed' ? 'border-emerald-500 bg-emerald-500' :
                        isActive ? 'border-primary bg-primary' :
                        isLocked ? 'border-border/40 bg-background' :
                        'border-muted-foreground/50 bg-background',
                      )}
                    />
                  </div>

                  <div className={cn('flex flex-1', !isLeft ? '' : 'invisible pointer-events-none')}>
                    {!isLeft && (
                      <FloorModuleRow
                        module={m}
                        index={i}
                        isActive={isActive}
                        isLeft={false}
                        onExpand={() => setExpandedId(isActive ? null : m.id)}
                      />
                    )}
                  </div>
                </div>

                {isActive && expandedModule && (
                  <div className="relative z-10 mb-3 mt-1 px-2">
                    <div className="absolute left-1/2 top-0 h-3 w-px -translate-x-1/2 bg-primary/40" />
                    <ActiveModuleActivities module={expandedModule} />
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
