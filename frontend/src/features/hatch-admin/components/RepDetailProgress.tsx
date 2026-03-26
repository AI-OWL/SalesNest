'use client';

import {
  ArrowLeft,
  BookOpen,
  Phone,
  ClipboardList,
  Clock,
  CheckCircle2,
  XCircle,
} from 'lucide-react';
import { cn } from '@/lib/utils';

interface ModuleProgress {
  module_id: string;
  module_title: string;
  order_index: number;
  status: string;
  blocks_completed: number;
  blocks_total: number;
  milestone_call_passed: boolean | null;
  assessment_quiz_passed: boolean | null;
  time_spent_seconds: number;
}

interface RepDetail {
  user_id: string;
  full_name: string | null;
  email: string | null;
  enrollment_id: string;
  enrollment_status: string;
  enrolled_at: string;
  started_at: string | null;
  completed_at: string | null;
  graduated_at: string | null;
  modules: ModuleProgress[];
  completed_modules: number;
  total_modules: number;
  progress_percent: number;
  total_time_spent_seconds: number;
}

interface RepDetailProgressProps {
  rep: RepDetail;
  onBack: () => void;
}

const STATUS_STYLES: Record<string, string> = {
  enrolled: 'bg-muted text-muted-foreground',
  in_progress: 'bg-primary/10 text-primary',
  completed: 'bg-success/10 text-success',
  graduated: 'bg-accent/10 text-accent',
  not_started: 'bg-muted text-muted-foreground',
  locked: 'bg-muted/50 text-muted-foreground/60',
};

const STATUS_LABELS: Record<string, string> = {
  enrolled: 'Enrolled',
  in_progress: 'In Progress',
  completed: 'Completed',
  graduated: 'Graduated',
  not_started: 'Not Started',
  locked: 'Locked',
};

function formatDate(dateString: string | null): string {
  if (!dateString) return '-';
  return new Date(dateString).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}

function formatDuration(totalSeconds: number): string {
  if (totalSeconds === 0) return '0m';
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  if (hours > 0) {
    return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
  }
  return `${minutes}m`;
}

function PassFailBadge({ passed }: { passed: boolean | null }) {
  if (passed === null) {
    return (
      <span className="text-xs text-muted-foreground/60">N/A</span>
    );
  }
  if (passed) {
    return (
      <span className="inline-flex items-center gap-1 text-xs font-medium text-success">
        <CheckCircle2 className="w-3.5 h-3.5" />
        Passed
      </span>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-xs font-medium text-destructive">
      <XCircle className="w-3.5 h-3.5" />
      Failed
    </span>
  );
}

export function RepDetailProgress({ rep, onBack }: RepDetailProgressProps) {
  const sortedModules = [...rep.modules].sort(
    (a, b) => a.order_index - b.order_index,
  );

  return (
    <div className="space-y-6">
      {/* Back button */}
      <button
        onClick={onBack}
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground transition-colors"
      >
        <ArrowLeft className="w-4 h-4" />
        Back to all reps
      </button>

      {/* Rep info header */}
      <div className="rounded-lg border border-border bg-card p-5">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4">
          <div>
            <h2 className="text-lg font-semibold text-foreground">
              {rep.full_name || 'Unnamed Rep'}
            </h2>
            {rep.email && (
              <p className="text-sm text-muted-foreground mt-0.5">
                {rep.email}
              </p>
            )}
          </div>
          <span
            className={cn(
              'inline-flex items-center px-2.5 py-1 rounded-full text-xs font-medium self-start',
              STATUS_STYLES[rep.enrollment_status] || STATUS_STYLES.enrolled,
            )}
          >
            {STATUS_LABELS[rep.enrollment_status] || rep.enrollment_status}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mt-5 pt-5 border-t border-border">
          <div>
            <p className="text-xs text-muted-foreground">Enrolled</p>
            <p className="text-sm font-medium text-foreground mt-0.5">
              {formatDate(rep.enrolled_at)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Started</p>
            <p className="text-sm font-medium text-foreground mt-0.5">
              {formatDate(rep.started_at)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Completed</p>
            <p className="text-sm font-medium text-foreground mt-0.5">
              {formatDate(rep.completed_at)}
            </p>
          </div>
          <div>
            <p className="text-xs text-muted-foreground">Graduated</p>
            <p className="text-sm font-medium text-foreground mt-0.5">
              {formatDate(rep.graduated_at)}
            </p>
          </div>
        </div>

        {/* Overall progress bar */}
        <div className="mt-5 pt-5 border-t border-border">
          <div className="flex items-center justify-between mb-2">
            <span className="text-sm text-muted-foreground">
              Overall Progress: {rep.completed_modules}/{rep.total_modules} modules
            </span>
            <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
              <Clock className="w-3.5 h-3.5" />
              {formatDuration(rep.total_time_spent_seconds)}
            </div>
          </div>
          <div className="h-2.5 rounded-full bg-muted overflow-hidden">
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
          <p className="text-xs text-muted-foreground mt-1 text-right tabular-nums">
            {Math.round(rep.progress_percent)}%
          </p>
        </div>
      </div>

      {/* Module-by-module progress */}
      <div className="space-y-3">
        <h3 className="text-sm font-semibold text-foreground uppercase tracking-wide">
          Modules
        </h3>
        {sortedModules.length === 0 ? (
          <div className="rounded-lg border border-border bg-card p-6 text-center">
            <BookOpen className="w-8 h-8 text-muted-foreground mx-auto mb-2" />
            <p className="text-sm text-muted-foreground">
              No modules assigned yet.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {sortedModules.map((mod) => {
              const blockPercent =
                mod.blocks_total > 0
                  ? Math.round((mod.blocks_completed / mod.blocks_total) * 100)
                  : 0;

              return (
                <div
                  key={mod.module_id}
                  className="rounded-lg border border-border bg-card p-4"
                >
                  {/* Module header */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-center gap-2 min-w-0">
                      <BookOpen className="w-4 h-4 text-primary flex-shrink-0" />
                      <span className="text-sm font-medium text-foreground truncate">
                        {mod.module_title}
                      </span>
                    </div>
                    <span
                      className={cn(
                        'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium flex-shrink-0',
                        STATUS_STYLES[mod.status] || STATUS_STYLES.not_started,
                      )}
                    >
                      {STATUS_LABELS[mod.status] || mod.status}
                    </span>
                  </div>

                  {/* Blocks progress bar */}
                  <div className="mt-3">
                    <div className="flex items-center justify-between mb-1">
                      <span className="text-xs text-muted-foreground">
                        Blocks: {mod.blocks_completed}/{mod.blocks_total}
                      </span>
                      <span className="text-xs text-muted-foreground tabular-nums">
                        {blockPercent}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-muted overflow-hidden">
                      <div
                        className={cn(
                          'h-full rounded-full transition-all duration-500',
                          blockPercent >= 100
                            ? 'bg-success'
                            : blockPercent > 0
                              ? 'bg-primary'
                              : 'bg-muted',
                        )}
                        style={{ width: `${blockPercent}%` }}
                      />
                    </div>
                  </div>

                  {/* Milestone call, assessment quiz, time */}
                  <div className="flex flex-wrap items-center gap-4 mt-3 pt-3 border-t border-border">
                    <div className="flex items-center gap-1.5">
                      <Phone className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">Milestone Call:</span>
                      <PassFailBadge passed={mod.milestone_call_passed} />
                    </div>
                    <div className="flex items-center gap-1.5">
                      <ClipboardList className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">Assessment:</span>
                      <PassFailBadge passed={mod.assessment_quiz_passed} />
                    </div>
                    <div className="flex items-center gap-1.5 ml-auto">
                      <Clock className="w-3.5 h-3.5 text-muted-foreground" />
                      <span className="text-xs text-muted-foreground">
                        {formatDuration(mod.time_spent_seconds)}
                      </span>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
