'use client';

import { useMemo, useState } from 'react';
import { Users, ChevronDown, ChevronUp } from 'lucide-react';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { cn } from '@/lib/utils';

interface Rep {
  user_id: string;
  full_name: string | null;
  email: string | null;
  enrollment_status: string;
  enrolled_at: string;
  completed_modules: number;
  total_modules: number;
  progress_percent: number;
}

interface RepProgressTableProps {
  reps?: Rep[];
  onRepClick?: (userId: string) => void;
}

type SortField = 'name' | 'progress';
type SortDirection = 'asc' | 'desc';

const STATUS_STYLES: Record<string, string> = {
  enrolled: 'bg-muted text-muted-foreground',
  in_progress:
    'border border-nestAccent/30 bg-nestAccent/10 text-nestAccent dark:border-nestAccent/40',
  completed: 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400',
  graduated: 'bg-amber-500/10 text-amber-800 dark:text-amber-200',
};

const STATUS_LABELS: Record<string, string> = {
  enrolled: 'Enrolled',
  in_progress: 'In progress',
  completed: 'Completed',
  graduated: 'Graduated',
};

function normalizeEnrollmentStatus(row: Record<string, unknown>): string {
  const s = String(row.status || row.enrollment_status || '').toLowerCase();
  if (s.includes('grad')) return 'graduated';
  if (s.includes('completed') || s === 'done') return 'completed';
  if (s.includes('progress') || s.includes('active')) return 'in_progress';
  return 'enrolled';
}

function extractRepsForProgressTable(dashboard: unknown): Rep[] {
  const source = dashboard as Record<string, unknown>;
  const candidates = source.rep_activity || source.rep_progress || source.reps || source.rep_rows;
  if (!Array.isArray(candidates)) return [];

  return candidates
    .map((raw, index) => {
      const row = raw as Record<string, unknown>;
      const user_id = String(row.user_id || row.id || `rep-${index}`);
      const full_name = row.full_name != null ? String(row.full_name).trim() : null;
      const email = row.email != null ? String(row.email).trim() : null;
      if (!full_name && !email) return null;
      const progress_percent = Math.max(
        0,
        Math.min(100, Math.round(Number(row.progress_percent ?? row.progress ?? 0))),
      );
      const completed_modules = Number(row.completed_modules ?? row.modules_completed ?? 0);
      const total_modules = Math.max(1, Number(row.total_modules ?? row.module_count ?? 1));
      const enrolledRaw = row.enrolled_at ?? row.created_at;
      const enrolled_at = enrolledRaw != null ? String(enrolledRaw) : '';
      return {
        user_id,
        full_name: full_name || null,
        email: email || null,
        enrollment_status: normalizeEnrollmentStatus(row),
        enrolled_at: enrolled_at || new Date(0).toISOString(),
        completed_modules: Number.isFinite(completed_modules) ? completed_modules : 0,
        total_modules: Number.isFinite(total_modules) ? total_modules : 1,
        progress_percent,
      };
    })
    .filter((r): r is Rep => r !== null);
}

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function RepProgressTable({ reps: repsProp, onRepClick = () => {} }: RepProgressTableProps) {
  const enhancedDashboard = useHatchAdminStore((s) => s.enhancedDashboard);
  const repsFromDashboard = useMemo(
    () => extractRepsForProgressTable(enhancedDashboard),
    [enhancedDashboard],
  );
  const reps = repsProp && repsProp.length > 0 ? repsProp : repsFromDashboard;

  const [sortField, setSortField] = useState<SortField>('name');
  const [sortDirection, setSortDirection] = useState<SortDirection>('asc');

  const handleSort = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection('asc');
    }
  };

  const sortedReps = [...reps].sort((a, b) => {
    const multiplier = sortDirection === 'asc' ? 1 : -1;
    if (sortField === 'name') {
      const nameA = (a.full_name || a.email || '').toLowerCase();
      const nameB = (b.full_name || b.email || '').toLowerCase();
      return nameA.localeCompare(nameB) * multiplier;
    }
    return (a.progress_percent - b.progress_percent) * multiplier;
  });

  const SortIcon = ({ field }: { field: SortField }) => {
    if (sortField !== field) {
      return <ChevronDown className="h-4 w-4 text-muted-foreground/50" />;
    }
    return sortDirection === 'asc' ? (
      <ChevronUp className="h-4 w-4 text-foreground" />
    ) : (
      <ChevronDown className="h-4 w-4 text-foreground" />
    );
  };

  if (reps.length === 0) {
    return (
      <div className="rounded-xl border border-dashed border-border/70 bg-muted/10 px-6 py-10 text-center dark:bg-muted/5 sm:py-12">
        <Users className="mx-auto mb-3 h-9 w-9 text-muted-foreground/70" aria-hidden />
        <p className="text-sm text-muted-foreground">No reps enrolled yet.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm">
        <thead>
          <tr className="border-b border-border/70 bg-muted/25 dark:border-white/10 dark:bg-white/[0.04]">
            <th className="px-4 py-3 text-left sm:px-5">
              <button
                type="button"
                onClick={() => handleSort('name')}
                className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:text-foreground"
              >
                Name
                <SortIcon field="name" />
              </button>
            </th>
            <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground sm:px-5">
              Email
            </th>
            <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground sm:px-5">
              Status
            </th>
            <th className="px-4 py-3 text-left sm:px-5">
              <button
                type="button"
                onClick={() => handleSort('progress')}
                className="flex items-center gap-1 text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground transition-colors hover:text-foreground"
              >
                Progress
                <SortIcon field="progress" />
              </button>
            </th>
            <th className="px-4 py-3 text-left text-[10px] font-bold uppercase tracking-[0.12em] text-muted-foreground sm:px-5">
              Enrolled
            </th>
          </tr>
        </thead>
        <tbody>
          {sortedReps.map((rep) => (
            <tr
              key={rep.user_id}
              onClick={() => onRepClick(rep.user_id)}
              className="cursor-pointer border-b border-border/50 transition-colors last:border-0 hover:bg-muted/20 dark:border-white/[0.06] dark:hover:bg-white/[0.03]"
            >
              <td className="px-4 py-3 sm:px-5">
                <span className="font-medium text-foreground">{rep.full_name || 'Unnamed'}</span>
              </td>
              <td className="px-4 py-3 text-muted-foreground sm:px-5">{rep.email || '—'}</td>
              <td className="px-4 py-3 sm:px-5">
                <span
                  className={cn(
                    'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium',
                    STATUS_STYLES[rep.enrollment_status] || STATUS_STYLES.enrolled,
                  )}
                >
                  {STATUS_LABELS[rep.enrollment_status] || rep.enrollment_status}
                </span>
              </td>
              <td className="px-4 py-3 sm:px-5">
                <div className="flex max-w-[140px] items-center gap-2 sm:max-w-[160px] sm:gap-3">
                  <div className="h-2 flex-1 overflow-hidden rounded-full bg-muted">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-500',
                        rep.progress_percent >= 100 ? 'bg-emerald-500' : 'bg-nestAccent',
                      )}
                      style={{ width: `${Math.min(rep.progress_percent, 100)}%` }}
                    />
                  </div>
                  <span className="w-10 text-right text-xs tabular-nums text-muted-foreground">
                    {Math.round(rep.progress_percent)}%
                  </span>
                </div>
              </td>
              <td className="px-4 py-3 text-muted-foreground sm:px-5">{formatDate(rep.enrolled_at)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
