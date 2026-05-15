'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from 'lucide-react';
import { hatchLearnIsImmersivePathname } from '@/lib/hatchLearnImmersive';
import {
  getProgress,
  listHatchEnrollments,
  type HatchEnrollmentListItem,
  type ModuleSummary,
  type ProgressOverview,
} from '@/features/hatch-learning/api';
import { cn } from '@/lib/utils';
import { useAuthStore } from '@/store/authStore';
import { REP_HOME_ENROLLMENT_EVENT } from '@/features/home/repHomeEnrollmentSync';

const LEARN_PROGRESS_STALE_MS = 30_000;

function orderedModules(progress: ProgressOverview | null): ModuleSummary[] {
  if (!progress?.modules?.length) return [];
  return [...progress.modules].sort((a, b) => a.order_index - b.order_index);
}

function sortRecentFirst(modules: ModuleSummary[]): ModuleSummary[] {
  return [...modules].sort((a, b) => {
    const ta = a.last_touched_at ? new Date(a.last_touched_at).getTime() : 0;
    const tb = b.last_touched_at ? new Date(b.last_touched_at).getTime() : 0;
    if (tb !== ta) return tb - ta;
    return a.order_index - b.order_index;
  });
}

function pickResumeModule(sorted: ModuleSummary[]): ModuleSummary | null {
  if (!sorted.length) return null;
  const inProg = sorted.find((m) => m.progress_status === 'in_progress');
  if (inProg) return inProg;
  const recent = sortRecentFirst(sorted);
  const touched = recent.find((m) => (m.blocks_completed ?? 0) > 0);
  if (touched) return touched;
  return sorted.find((m) => m.progress_status !== 'completed') ?? sorted[0] ?? null;
}

function moduleBlockPct(mod: ModuleSummary): number {
  if (mod.progress_status === 'completed') return 100;
  const t = mod.blocks_total ?? 0;
  if (t <= 0) return 0;
  return Math.round(((mod.blocks_completed ?? 0) / t) * 100);
}

function parseEnrollmentsList(res: {
  status: number;
  error: string | null;
  data: HatchEnrollmentListItem[] | null;
}): HatchEnrollmentListItem[] {
  if (res.error) throw new Error(res.error);
  return res.data ?? [];
}

function parseLearnProgress(res: {
  status: number;
  error: string | null;
  data: ProgressOverview | null;
}): ProgressOverview | null {
  if (res.status === 404) return null;
  if (res.error && /no active enrollment/i.test(res.error)) return null;
  if (res.error) throw new Error(res.error);
  return res.data;
}

export type RepHomeLearningResumeStripProps = {
  className?: string;
};

/**
 * Global “continue learning” bar for sales reps (mirrors {@link CompanyDnaResumeStrip}).
 * Rendered in {@link AppShell} so it stays above page chrome on every rep route.
 */
export function RepHomeLearningResumeStrip({ className }: RepHomeLearningResumeStripProps) {
  const pathname = usePathname() ?? '';
  const { user, role, initialized: authInitialized } = useAuthStore();

  const hideByRoute =
    pathname.startsWith('/auth') ||
    pathname.startsWith('/onboarding') ||
    pathname.startsWith('/invite') ||
    hatchLearnIsImmersivePathname(pathname);

  const stripEnabled = role === 'salesrep' && !hideByRoute;
  const [eventEnrollmentId, setEventEnrollmentId] = useState<string | null>(null);

  useEffect(() => {
    const onChanged = (e: Event) => {
      const id = (e as CustomEvent<{ enrollmentId?: string }>).detail?.enrollmentId;
      if (typeof id === 'string' && id.length > 0) setEventEnrollmentId(id);
    };
    window.addEventListener(REP_HOME_ENROLLMENT_EVENT, onChanged);
    return () => window.removeEventListener(REP_HOME_ENROLLMENT_EVENT, onChanged);
  }, []);

  const enrollmentsQuery = useQuery({
    queryKey: ['hatch-enrollments', user?.id],
    queryFn: async () => {
      const res = await listHatchEnrollments();
      return parseEnrollmentsList(res);
    },
    enabled: Boolean(stripEnabled && user?.id && authInitialized),
    staleTime: LEARN_PROGRESS_STALE_MS,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

  const enrollments = useMemo(() => {
    const raw = enrollmentsQuery.data ?? [];
    return raw.filter((e) => typeof e.enrollment_id === 'string' && e.enrollment_id.trim().length > 0);
  }, [enrollmentsQuery.data]);

  const effectiveEnrollmentId = useMemo(() => {
    if (!enrollments.length) return null;
    if (eventEnrollmentId && enrollments.some((e) => e.enrollment_id === eventEnrollmentId)) {
      return eventEnrollmentId;
    }
    if (typeof window !== 'undefined' && user?.id) {
      const stored = localStorage.getItem(`sn.repHome.enrollment.${user.id}`);
      if (stored && enrollments.some((e) => e.enrollment_id === stored)) return stored;
    }
    return enrollments[0]?.enrollment_id ?? null;
  }, [enrollments, eventEnrollmentId, user?.id]);

  const progressQuery = useQuery({
    queryKey: ['hatch-learn-progress', user?.id, effectiveEnrollmentId],
    queryFn: async () => {
      const res = await getProgress(effectiveEnrollmentId);
      return parseLearnProgress(res);
    },
    enabled: Boolean(stripEnabled && user?.id && authInitialized && effectiveEnrollmentId),
    staleTime: LEARN_PROGRESS_STALE_MS,
    gcTime: 10 * 60_000,
    refetchOnWindowFocus: true,
    refetchOnReconnect: true,
  });

  const learn = progressQuery.data ?? null;
  const sorted = useMemo(() => orderedModules(learn), [learn]);
  const resumeMod = useMemo(() => pickResumeModule(sorted), [sorted]);
  const moduleIndex = resumeMod ? sorted.findIndex((m) => m.id === resumeMod.id) + 1 : 0;
  const barPct = resumeMod ? moduleBlockPct(resumeMod) : 0;

  const subtitle = useMemo(() => {
    if (!learn || !resumeMod || !sorted.length) return '';
    const desc = resumeMod.description?.trim();
    if (desc) return desc;
    const course = learn.course_title?.trim() || 'Your course';
    const blocks =
      (resumeMod.blocks_total ?? 0) > 0
        ? ` · ${resumeMod.blocks_completed ?? 0} / ${resumeMod.blocks_total ?? 0} blocks`
        : '';
    return `Module ${moduleIndex} of ${sorted.length} in ${course}${blocks}`;
  }, [learn, resumeMod, sorted, moduleIndex]);

  const stripHoverTitle = useMemo(() => {
    if (!resumeMod) return '';
    const bits = [`Next step in your course — ${resumeMod.title}`];
    if (subtitle.trim()) bits.push(subtitle.trim());
    return bits.join('\n\n');
  }, [resumeMod, subtitle]);

  if (!stripEnabled) return null;

  if (!authInitialized || !user?.id) return null;
  if (enrollmentsQuery.isFetching && enrollmentsQuery.data === undefined && !enrollmentsQuery.isError) return null;
  if (enrollmentsQuery.isError) return null;
  if (!enrollments.length) return null;
  if (progressQuery.isFetching && progressQuery.data === undefined && !progressQuery.isError) return null;
  if (progressQuery.isError) return null;

  const hasModules = Boolean(learn && sorted.length > 0);
  if (!hasModules || !resumeMod) return null;

  const continueHref = `/hatch/learn/modules/${resumeMod.id}`;

  return (
    <div
      role="status"
      aria-live="polite"
      className={cn(
        'sticky top-0 z-[14] box-border flex h-14 shrink-0 items-center overflow-hidden border-b border-[color:var(--line)] bg-[color:color-mix(in_oklab,var(--blue)_8%,var(--s2))]',
        'pl-[max(1rem,env(safe-area-inset-left,0px))] pr-[max(1rem,env(safe-area-inset-right,0px))] sm:pl-6 sm:pr-6',
        className,
      )}
    >
      <div className="mx-auto flex h-full w-full min-w-0 max-w-[1400px] flex-nowrap items-center gap-3 overflow-hidden sm:gap-4">
        <span className="h-6 w-0.5 shrink-0 self-center rounded-full bg-[color:var(--blue)]" aria-hidden />
        <div className="min-w-0 flex-1 overflow-hidden" title={stripHoverTitle}>
          <p className="truncate text-[12px] font-semibold leading-tight text-[color:var(--t1)]">
            <span className="font-semibold">Next step in your course</span>
            <span className="mx-1 text-[color:var(--t3)]">·</span>
            <span className="font-medium text-[color:var(--t1)]">{resumeMod.title}</span>
          </p>
        </div>

        <div className="flex shrink-0 flex-nowrap items-center gap-3 sm:gap-4">
          <div className="flex min-w-0 max-w-[min(220px,calc(100vw-10rem))] items-center gap-2 sm:max-w-[220px]">
            <div className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-[color:var(--s4)]">
              <div className="h-full rounded-full bg-[color:var(--blue)]" style={{ width: `${barPct}%` }} />
            </div>
            <span className="shrink-0 text-[12px] font-semibold tabular-nums text-[color:var(--t1)]">{barPct}%</span>
          </div>
          <Link
            href={continueHref}
            prefetch
            className="inline-flex shrink-0 items-center gap-0.5 rounded-lg bg-[color:var(--blue)] px-3 py-1.5 text-[11px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)]"
            title={stripHoverTitle}
          >
            Continue
            <ChevronRight className="size-3.5 opacity-90" aria-hidden />
          </Link>
        </div>
      </div>
    </div>
  );
}
