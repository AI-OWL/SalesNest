'use client';

import { useState } from 'react';
import { Eye, RotateCcw, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ModuleSnapshot } from '@/store/hatchCourseStore';

const TRIGGER_LABELS: Record<string, { label: string; color: string }> = {
  manual: { label: 'Manual', color: 'bg-primary/15 text-primary' },
  ai_edit: { label: 'Hatch Edit', color: 'bg-accent/15 text-accent' },
  content_regeneration: { label: 'Regenerated', color: 'bg-warning/15 text-warning' },
  pre_restore: { label: 'Pre Restore', color: 'bg-muted text-muted-foreground' },
};

function formatFullTime(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  });
}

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

export function computeChangeSummary(
  current: ModuleSnapshot,
  previous: ModuleSnapshot | null,
): string[] {
  if (!previous) return ['Initial version'];

  const changes: string[] = [];

  // Metadata changes
  if (current.module_data?.title !== previous.module_data?.title) {
    changes.push('Title changed');
  }
  if (current.module_data?.description !== previous.module_data?.description) {
    changes.push('Description changed');
  }

  // Block count changes
  const curLen = current.content_blocks_data?.length ?? 0;
  const prevLen = previous.content_blocks_data?.length ?? 0;
  if (curLen > prevLen) {
    const diff = curLen - prevLen;
    changes.push(`${diff} block${diff > 1 ? 's' : ''} added`);
  } else if (curLen < prevLen) {
    const diff = prevLen - curLen;
    changes.push(`${diff} block${diff > 1 ? 's' : ''} removed`);
  }

  // Block content changes (compare at matching order_index)
  const minLen = Math.min(curLen, prevLen);
  let modifiedCount = 0;
  for (let i = 0; i < minLen; i++) {
    if (
      JSON.stringify(current.content_blocks_data[i]) !==
      JSON.stringify(previous.content_blocks_data[i])
    ) {
      modifiedCount++;
    }
  }
  if (modifiedCount > 0) {
    changes.push(`${modifiedCount} block${modifiedCount > 1 ? 's' : ''} modified`);
  }

  return changes.length > 0 ? changes : ['No visible changes'];
}

interface SnapshotVersionRowProps {
  snapshot: ModuleSnapshot;
  previousSnapshot: ModuleSnapshot | null;
  onPreview: (snapshot: ModuleSnapshot) => void;
  onRestore: (snapshot: ModuleSnapshot) => void;
  restoring: boolean;
}

export function SnapshotVersionRow({
  snapshot,
  previousSnapshot,
  onPreview,
  onRestore,
  restoring,
}: SnapshotVersionRowProps) {
  const [confirmRestore, setConfirmRestore] = useState(false);

  const trigger = TRIGGER_LABELS[snapshot.trigger] ?? {
    label: snapshot.trigger,
    color: 'bg-muted text-muted-foreground',
  };

  const changeSummary = computeChangeSummary(snapshot, previousSnapshot);

  return (
    <div className="rounded-xl bg-surface hover:bg-surface-alt transition-colors px-3 py-2.5 space-y-1.5">
      {/* Top line: version + badge + label + actions */}
      <div className="flex items-center justify-between gap-2">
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
            <span className="text-xs text-foreground truncate">{snapshot.label}</span>
          )}
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {confirmRestore ? (
            <>
              <Button
                variant="destructive"
                size="sm"
                className="h-6 text-[11px] px-2"
                onClick={() => onRestore(snapshot)}
                disabled={restoring}
              >
                {restoring ? <Loader2 className="w-3 h-3 animate-spin" /> : 'Confirm'}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                className="h-6 text-[11px] px-2"
                onClick={() => setConfirmRestore(false)}
              >
                Cancel
              </Button>
            </>
          ) : (
            <>
              <button
                type="button"
                onClick={() => onPreview(snapshot)}
                className="text-muted-foreground hover:text-foreground transition-colors p-0.5"
                title="Preview version"
              >
                <Eye className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setConfirmRestore(true)}
                className="text-muted-foreground hover:text-foreground transition-colors p-0.5"
                title="Restore this version"
              >
                <RotateCcw className="w-3.5 h-3.5" />
              </button>
            </>
          )}
        </div>
      </div>

      {/* Bottom line: change chips + timestamp */}
      <div className="flex items-center gap-1.5 flex-wrap">
        {changeSummary.map((chip) => (
          <span
            key={chip}
            className="text-[10px] px-1.5 py-0.5 rounded-md bg-muted text-muted-foreground"
          >
            {chip}
          </span>
        ))}
        <span className="text-[10px] text-muted-foreground ml-auto shrink-0">
          {formatFullTime(snapshot.created_at)}{' '}
          <span className="opacity-60">({formatRelativeTime(snapshot.created_at)})</span>
        </span>
      </div>
    </div>
  );
}
