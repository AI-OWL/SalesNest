'use client';

import { useState } from 'react';
import { Users, ChevronDown, ChevronUp } from 'lucide-react';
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
  in_progress: 'bg-primary/10 text-primary',
  completed: 'bg-success/10 text-success',
  graduated: 'bg-accent/10 text-accent',
};

const STATUS_LABELS: Record<string, string> = {
  enrolled: 'Enrolled',
  in_progress: 'In Progress',
  completed: 'Completed',
  graduated: 'Graduated',
};

function formatDate(dateString: string): string {
  return new Date(dateString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

export function RepProgressTable({ reps = [], onRepClick = () => {} }: RepProgressTableProps) {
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
      return <ChevronDown className="w-4 h-4 text-muted-foreground/50" />;
    }
    return sortDirection === 'asc' ? (
      <ChevronUp className="w-4 h-4 text-foreground" />
    ) : (
      <ChevronDown className="w-4 h-4 text-foreground" />
    );
  };

  if (reps.length === 0) {
    return (
      <div className="rounded-lg border border-border bg-card p-8 text-center">
        <Users className="w-10 h-10 text-muted-foreground mx-auto mb-3" />
        <p className="text-sm text-muted-foreground">
          No reps enrolled yet.
        </p>
      </div>
    );
  }

  return (
    <div className="rounded-lg border border-border bg-card overflow-hidden">
      <table className="w-full">
        <thead>
          <tr className="border-b border-border bg-muted/50">
            <th className="text-left px-4 py-3">
              <button
                onClick={() => handleSort('name')}
                className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-muted-foreground hover:text-foreground transition-colors"
              >
                Name
                <SortIcon field="name" />
              </button>
            </th>
            <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Email
            </th>
            <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Status
            </th>
            <th className="text-left px-4 py-3">
              <button
                onClick={() => handleSort('progress')}
                className="flex items-center gap-1 text-xs font-medium uppercase tracking-wide text-muted-foreground hover:text-foreground transition-colors"
              >
                Progress
                <SortIcon field="progress" />
              </button>
            </th>
            <th className="text-left px-4 py-3 text-xs font-medium uppercase tracking-wide text-muted-foreground">
              Enrolled
            </th>
          </tr>
        </thead>
        <tbody>
          {sortedReps.map((rep) => (
            <tr
              key={rep.user_id}
              onClick={() => onRepClick(rep.user_id)}
              className="border-b border-border last:border-b-0 hover:bg-muted/30 cursor-pointer transition-colors"
            >
              <td className="px-4 py-3">
                <span className="text-sm font-medium text-foreground">
                  {rep.full_name || 'Unnamed'}
                </span>
              </td>
              <td className="px-4 py-3">
                <span className="text-sm text-muted-foreground">
                  {rep.email || '-'}
                </span>
              </td>
              <td className="px-4 py-3">
                <span
                  className={cn(
                    'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
                    STATUS_STYLES[rep.enrollment_status] || STATUS_STYLES.enrolled,
                  )}
                >
                  {STATUS_LABELS[rep.enrollment_status] || rep.enrollment_status}
                </span>
              </td>
              <td className="px-4 py-3">
                <div className="flex items-center gap-3">
                  <div className="flex-1 h-2 rounded-full bg-muted overflow-hidden max-w-[120px]">
                    <div
                      className={cn(
                        'h-full rounded-full transition-all duration-500',
                        rep.progress_percent >= 100
                          ? 'bg-success'
                          : rep.progress_percent >= 50
                            ? 'bg-primary'
                            : 'bg-warning',
                      )}
                      style={{ width: `${Math.min(rep.progress_percent, 100)}%` }}
                    />
                  </div>
                  <span className="text-xs text-muted-foreground tabular-nums w-10 text-right">
                    {Math.round(rep.progress_percent)}%
                  </span>
                </div>
              </td>
              <td className="px-4 py-3">
                <span className="text-sm text-muted-foreground">
                  {formatDate(rep.enrolled_at)}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
