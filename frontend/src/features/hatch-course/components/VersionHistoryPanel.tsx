'use client';

import { useEffect, useState } from 'react';
import { Save, RotateCcw, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchCourseStore, type ModuleSnapshot } from '@/store/hatchCourseStore';

const TRIGGER_LABELS: Record<string, { label: string; color: string }> = {
  manual: { label: 'Manual', color: 'bg-primary/15 text-primary' },
  ai_edit: { label: 'AI Edit', color: 'bg-accent/15 text-accent' },
  content_regeneration: { label: 'Regenerated', color: 'bg-warning/15 text-warning' },
  pre_restore: { label: 'Pre-Restore', color: 'bg-muted text-muted-foreground' },
};

function formatRelativeTime(dateStr: string): string {
  const date = new Date(dateStr);
  const now = new Date();
  const diffMs = now.getTime() - date.getTime();
  const diffMins = Math.floor(diffMs / 60000);
  if (diffMins < 1) return 'just now';
  if (diffMins < 60) return `${diffMins}m ago`;
  const diffHours = Math.floor(diffMins / 60);
  if (diffHours < 24) return `${diffHours}h ago`;
  const diffDays = Math.floor(diffHours / 24);
  if (diffDays < 7) return `${diffDays}d ago`;
  return date.toLocaleDateString();
}

interface VersionHistoryPanelProps {
  courseId: string;
  moduleId: string;
}

export function VersionHistoryPanel({ courseId, moduleId }: VersionHistoryPanelProps) {
  const {
    snapshots,
    snapshotsLoading,
    saving,
    fetchSnapshots,
    createSnapshot,
    restoreSnapshot,
  } = useHatchCourseStore();

  const [restoringId, setRestoringId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  useEffect(() => {
    fetchSnapshots(courseId, moduleId);
  }, [courseId, moduleId, fetchSnapshots]);

  const handleSaveVersion = async () => {
    await createSnapshot(courseId, moduleId);
  };

  const handleRestore = async (snapshot: ModuleSnapshot) => {
    setRestoringId(snapshot.id);
    await restoreSnapshot(courseId, moduleId, snapshot.id);
    setRestoringId(null);
    setConfirmId(null);
  };

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Version History</h3>
        <Button
          variant="outline"
          size="sm"
          onClick={handleSaveVersion}
          disabled={saving}
        >
          <Save className="w-3.5 h-3.5" />
          Save Version
        </Button>
      </div>

      {snapshotsLoading ? (
        <div className="flex justify-center py-4">
          <Loader2 className="w-4 h-4 animate-spin text-muted-foreground" />
        </div>
      ) : snapshots.length === 0 ? (
        <p className="text-xs text-muted-foreground py-2">
          No versions saved yet. Save a version to create a restore point.
        </p>
      ) : (
        <div className="space-y-1.5 max-h-[300px] overflow-y-auto">
          {snapshots.map((snapshot) => {
            const trigger = TRIGGER_LABELS[snapshot.trigger] ?? {
              label: snapshot.trigger,
              color: 'bg-muted text-muted-foreground',
            };
            return (
              <div
                key={snapshot.id}
                className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg bg-surface text-sm"
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="text-xs font-mono text-muted-foreground shrink-0">
                    v{snapshot.version_number}
                  </span>
                  <span
                    className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full shrink-0 ${trigger.color}`}
                  >
                    {trigger.label}
                  </span>
                  {snapshot.label && (
                    <span className="text-xs text-foreground truncate">
                      {snapshot.label}
                    </span>
                  )}
                  <span className="text-[10px] text-muted-foreground shrink-0">
                    {formatRelativeTime(snapshot.created_at)}
                  </span>
                </div>

                {confirmId === snapshot.id ? (
                  <div className="flex items-center gap-1 shrink-0">
                    <Button
                      variant="destructive"
                      size="sm"
                      className="h-6 text-[11px] px-2"
                      onClick={() => handleRestore(snapshot)}
                      disabled={restoringId === snapshot.id}
                    >
                      {restoringId === snapshot.id ? (
                        <Loader2 className="w-3 h-3 animate-spin" />
                      ) : (
                        'Confirm'
                      )}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      className="h-6 text-[11px] px-2"
                      onClick={() => setConfirmId(null)}
                    >
                      Cancel
                    </Button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => setConfirmId(snapshot.id)}
                    className="text-muted-foreground hover:text-foreground transition-colors shrink-0"
                    title="Restore this version"
                  >
                    <RotateCcw className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
