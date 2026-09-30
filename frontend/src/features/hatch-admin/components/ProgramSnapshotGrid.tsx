'use client';

import Link from 'next/link';
import {
  BarChart3,
  BookOpen,
  ClipboardList,
  Layers,
  Link2,
  Settings,
  Telescope,
  Trophy,
  Users,
  Wand2,
} from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { HATCH_PROGRAM_ADMIN_NAV } from '@/lib/hatchSidebarNav';
import type { EnhancedDashboardData } from '@/features/hatch-admin/api';
import { cn } from '@/lib/utils';

const EXTRA_SNAPSHOTS: readonly { key: string; label: string; href: string; icon: LucideIcon }[] = [
  { key: 'integrations', label: 'Integrations', href: '/settings/integrations', icon: Link2 },
  { key: 'sessions', label: 'Team', href: '/team', icon: ClipboardList },
  { key: 'leaderboard', label: 'Rankings', href: '/team?tab=rankings', icon: Trophy },
  { key: 'trainingHub', label: 'Training Hub', href: '/training', icon: Layers },
] as const;

const PROGRAM_ICONS: Record<string, LucideIcon> = {
  companyResearch: Telescope,
  course: BookOpen,
  teamProgress: BarChart3,
  programTeam: Users,
  setup: Wand2,
  settings: Settings,
};

function oneLineInsight(
  key: string,
  d: EnhancedDashboardData,
): string {
  const t = d.team_stats;
  const modules = d.course_summary.module_count ?? 0;
  const setupPct =
    d.checklist.total_count > 0
      ? Math.round((d.checklist.completed_count / d.checklist.total_count) * 100)
      : 0;

  switch (key) {
    case 'companyResearch':
      return d.has_company_dna
        ? `Company Information at ${d.dna_overall_pct ?? 0}%. Refresh prospect notes before the next push.`
        : 'Add who you sell to so research and scenarios stay aligned with deals.';
    case 'course':
      return modules > 0
        ? `${d.new_hire_course_title || d.course_summary.title?.trim() || 'New hire course'} — ${modules}/${d.new_hire_module_target ?? 13} modules with DNA-backed content.`
        : `Building ${d.new_hire_course_title || `${d.organization_name || 'client'} new hire course`} (${d.new_hire_module_target ?? 13} modules) from Company Information.`;
    case 'teamProgress':
      return t.total_enrolled > 0
        ? `${t.in_progress} active learners—spot stalls before week-end reviews.`
        : 'Enrollment is empty—open invites once your first path is published.';
    case 'programTeam':
      return d.invited_count > 0
        ? `${d.invited_count} invite${d.invited_count === 1 ? '' : 's'} outstanding—close the loop on pending seats.`
        : 'Roster and roles live here—keep admins aligned with the rollout plan.';
    case 'setup':
      return d.setup_completed
        ? 'Checklist complete—use this only when you change program defaults.'
        : `Setup ${setupPct}% done—finish remaining steps so learners see a clean path.`;
    case 'settings':
      return 'Thresholds and program defaults—small edits here prevent support noise later.';
    case 'integrations':
      return 'CRM sync health drives attribution—verify tokens before quarter close.';
    case 'sessions':
      return 'Recent practice sessions—use filters to coach the noisiest skill gaps first.';
    case 'leaderboard':
      return 'Momentum signal for reps—reward streaks, not only top score.';
    case 'trainingHub':
      return 'Scenario library for live reps—pair hub drills with assigned modules.';
    default:
      return 'Open this area to keep the program aligned with revenue priorities.';
  }
}

export function ProgramSnapshotGrid({ dashboard }: { dashboard: EnhancedDashboardData }) {
  const navItems = HATCH_PROGRAM_ADMIN_NAV.filter((i) => i.key !== 'overview').map((i) => ({
    key: i.key,
    label: i.label,
    href: i.href,
    icon: PROGRAM_ICONS[i.key] ?? BookOpen,
  }));

  const items = [...navItems, ...EXTRA_SNAPSHOTS];

  return (
    <div>
      <p className="mb-3 text-sn-xs font-semibold uppercase tracking-[0.18em] text-zinc-500">Program map</p>
      <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
        {items.map((item) => {
          const Icon = item.icon;
          const insight = oneLineInsight(item.key, dashboard);
          return (
            <Link
              key={item.key}
              href={item.href}
              className={cn(
                'group rounded-xl border border-white/[0.05] bg-white/[0.02] px-3.5 py-3 transition-colors',
                'hover:border-nestAccent/25 hover:bg-nestAccent/[0.04]',
              )}
            >
              <div className="flex items-start gap-2.5">
                <span className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-nestAccent/10 text-nestAccent ring-1 ring-nestAccent/15">
                  <Icon className="h-4 w-4" aria-hidden />
                </span>
                <div className="min-w-0 flex-1">
                  <p className="text-sn-xs font-bold uppercase tracking-wide text-zinc-400">{item.label}</p>
                  <p className="mt-1 truncate text-sn-xs leading-snug text-zinc-300" title={insight}>
                    {insight}
                  </p>
                </div>
              </div>
            </Link>
          );
        })}
      </div>
    </div>
  );
}
