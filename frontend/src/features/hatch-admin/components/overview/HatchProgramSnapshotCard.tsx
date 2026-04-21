'use client';

import Link from 'next/link';
import { BookOpen, Dna, Settings2, UserPlus } from 'lucide-react';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';

type Props = { dashboard: EnhancedDashboardData };

export function HatchProgramSnapshotCard({ dashboard }: Props) {
  const { course_summary, checklist, has_company_dna, has_hatch_config, invited_count } = dashboard;
  const title = course_summary.title?.trim() || 'Training curriculum';
  const status = (course_summary.status || 'draft').replace(/_/g, ' ');
  const checklistPct =
    checklist.total_count > 0 ? Math.round((checklist.completed_count / checklist.total_count) * 100) : 0;

  return (
    <div className="rounded-2xl border border-nestBorder bg-nestCard p-6">
      <h2 className="text-sm font-semibold tracking-tight text-zinc-100">Program &amp; setup</h2>
      <p className="mt-1 text-xs text-zinc-500">What new hires are running against</p>
      <div className="mt-4 rounded-xl border border-white/[0.06] bg-nestBg/50 p-4">
        <p className="line-clamp-2 text-sm font-semibold text-zinc-100">{title}</p>
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <span
            className={cn(
              'rounded-full px-2 py-0.5 text-[10px] font-bold uppercase tracking-wider',
              course_summary.has_content
                ? 'bg-nestGreen/15 text-nestGreen'
                : 'bg-zinc-800 text-zinc-400',
            )}
          >
            {status}
          </span>
          <span className="text-[10px] font-bold uppercase tracking-widest text-zinc-500">
            {course_summary.module_count} modules
          </span>
        </div>
      </div>
      <div className="mt-4 space-y-2">
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-2 text-zinc-500">
            <Dna className="h-3.5 w-3.5 text-nestAccent" aria-hidden />
            Company DNA
          </span>
          <span className={has_company_dna ? 'font-semibold text-nestGreen' : 'text-zinc-500'}>
            {has_company_dna ? 'Ready' : 'Missing'}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-2 text-zinc-500">
            <Settings2 className="h-3.5 w-3.5 text-nestAccent" aria-hidden />
            Training config
          </span>
          <span className={has_hatch_config ? 'font-semibold text-nestGreen' : 'text-zinc-500'}>
            {has_hatch_config ? 'Ready' : 'Missing'}
          </span>
        </div>
        <div className="flex items-center justify-between text-xs">
          <span className="flex items-center gap-2 text-zinc-500">
            <UserPlus className="h-3.5 w-3.5 text-nestAccent" aria-hidden />
            Invites sent
          </span>
          <span className="font-mono font-semibold text-zinc-200">{invited_count}</span>
        </div>
      </div>
      <div className="mt-4">
        <div className="mb-1 flex items-center justify-between text-[10px] font-bold uppercase tracking-widest text-zinc-500">
          <span>Owner checklist</span>
          <span>
            {checklist.completed_count}/{checklist.total_count}
          </span>
        </div>
        <div className="h-1.5 overflow-hidden rounded-full bg-nestBg">
          <div
            className="h-full rounded-full bg-nestAccent transition-all duration-300"
            style={{ width: `${checklistPct}%` }}
          />
        </div>
      </div>
      <Link
        href="/hatch/admin/course"
        className="mt-4 inline-flex items-center gap-2 text-xs font-semibold text-nestAccent transition-opacity hover:opacity-90"
      >
        <BookOpen className="h-3.5 w-3.5" aria-hidden />
        Open curriculum
      </Link>
    </div>
  );
}
