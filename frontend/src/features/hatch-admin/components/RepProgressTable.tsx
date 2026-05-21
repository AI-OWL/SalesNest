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

type StatusStyle = { bg: string; color: string; border?: string };

const STATUS_STYLES: Record<string, StatusStyle> = {
  enrolled: { bg: 'var(--s3)', color: 'var(--t2)' },
  in_progress: { bg: 'rgba(79,142,247,0.12)', color: 'var(--blue)', border: '1px solid rgba(79,142,247,0.3)' },
  completed: { bg: 'rgba(48,209,88,0.1)', color: 'var(--g)' },
  graduated: { bg: 'rgba(255,159,10,0.12)', color: 'var(--a)' },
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

function getInitials(name: string | null, email: string | null): string {
  if (name) {
    const parts = name.trim().split(/\s+/);
    return parts.length >= 2 ? `${parts[0]![0]}${parts[parts.length - 1]![0]}`.toUpperCase() : name.slice(0, 2).toUpperCase();
  }
  return email ? email.slice(0, 2).toUpperCase() : '??';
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
    if (sortField !== field) return <ChevronDown className="h-3.5 w-3.5" style={{ color: 'var(--t3)' }} />;
    return sortDirection === 'asc'
      ? <ChevronUp className="h-3.5 w-3.5" style={{ color: 'var(--t1)' }} />
      : <ChevronDown className="h-3.5 w-3.5" style={{ color: 'var(--t1)' }} />;
  };

  if (reps.length === 0) {
    return (
      <div className="px-[18px] py-10 text-center">
        <Users className="mx-auto mb-3 h-9 w-9" style={{ color: 'var(--t3)' }} aria-hidden />
        <p className="text-[12px]" style={{ color: 'var(--t3)' }}>No reps enrolled yet.</p>
      </div>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[560px] text-sm [font-family:var(--font-inter),system-ui,sans-serif]">
        <thead>
          <tr className="border-b border-[color:var(--line)]" style={{ background: 'var(--s3)' }}>
            <th className="px-[18px] py-2.5 text-left">
              <button
                type="button"
                onClick={() => handleSort('name')}
                className={cn(
                  'flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] transition-colors duration-150',
                  sortField === 'name' ? 'text-[color:var(--t1)]' : 'text-[color:var(--t3)] hover:text-[color:var(--t1)]',
                )}
              >
                Name
                <SortIcon field="name" />
              </button>
            </th>
            <th className="px-[18px] py-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
              Email
            </th>
            <th className="px-[18px] py-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
              Status
            </th>
            <th className="px-[18px] py-2.5 text-left">
              <button
                type="button"
                onClick={() => handleSort('progress')}
                className={cn(
                  'flex items-center gap-1 text-[10px] font-semibold uppercase tracking-[0.1em] transition-colors duration-150',
                  sortField === 'progress' ? 'text-[color:var(--t1)]' : 'text-[color:var(--t3)] hover:text-[color:var(--t1)]',
                )}
              >
                Progress
                <SortIcon field="progress" />
              </button>
            </th>
            <th className="px-[18px] py-2.5 text-left text-[10px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
              Enrolled
            </th>
          </tr>
        </thead>
        <tbody>
          {sortedReps.map((rep) => {
            const statusStyle = STATUS_STYLES[rep.enrollment_status] ?? STATUS_STYLES.enrolled!;
            const initials = getInitials(rep.full_name, rep.email);
            const fillColor = rep.progress_percent >= 100 ? 'var(--g)' : 'var(--blue)';
            return (
              <tr
                key={rep.user_id}
                onClick={() => onRepClick(rep.user_id)}
                className="cursor-pointer border-b border-[color:var(--line)] transition-colors duration-150 last:border-0 hover:bg-[color:var(--s3)]"
              >
                <td className="px-[18px] py-2.5">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span
                      className="flex size-7 shrink-0 items-center justify-center rounded-full text-[10px] font-bold"
                      style={{ background: 'rgba(79,142,247,0.12)', color: 'var(--blue)' }}
                    >
                      {initials}
                    </span>
                    <span className="truncate text-[12px] font-medium" style={{ color: 'var(--t1)' }}>
                      {rep.full_name || 'Unnamed'}
                    </span>
                  </div>
                </td>
                <td className="px-[18px] py-2.5">
                  <span className="text-[12px]" style={{ color: 'var(--t2)' }}>{rep.email || '—'}</span>
                </td>
                <td className="px-[18px] py-2.5">
                  <span
                    className="inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium"
                    style={{
                      background: statusStyle.bg,
                      color: statusStyle.color,
                      border: statusStyle.border ?? 'none',
                    }}
                  >
                    {STATUS_LABELS[rep.enrollment_status] || rep.enrollment_status}
                  </span>
                </td>
                <td className="px-[18px] py-2.5">
                  <div className="flex max-w-[160px] items-center gap-2.5">
                    <div className="h-[3px] flex-1 overflow-hidden rounded-sm" style={{ background: 'var(--s4)' }}>
                      <div
                        className="h-full rounded-sm transition-all duration-500"
                        style={{ width: `${Math.min(rep.progress_percent, 100)}%`, background: fillColor }}
                      />
                    </div>
                    <span className="w-10 text-right text-[11px] tabular-nums" style={{ color: 'var(--t2)' }}>
                      {Math.round(rep.progress_percent)}%
                    </span>
                  </div>
                </td>
                <td className="px-[18px] py-2.5">
                  <span className="text-[12px]" style={{ color: 'var(--t2)' }}>{formatDate(rep.enrolled_at)}</span>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
