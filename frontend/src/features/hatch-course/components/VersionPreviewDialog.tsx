'use client';

import { useState, useMemo } from 'react';
import { Loader2, Plus, Minus, PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '@/components/ui/tabs';
import type { ModuleSnapshot } from '@/store/hatchCourseStore';
import { adaptBlock } from '@/features/hatch-course-rooms/adapter';
import type { Block } from '@/features/hatch-course-rooms/types';
import { BlockPreview } from './BlockPreview';
import { computeChangeSummary } from './SnapshotVersionRow';

const TRIGGER_LABELS: Record<string, { label: string; color: string }> = {
  manual: { label: 'Manual', color: 'bg-primary/15 text-primary' },
  ai_edit: { label: 'Hatch Edit', color: 'bg-accent/15 text-accent' },
  content_regeneration: { label: 'Regenerated', color: 'bg-warning/15 text-warning' },
  pre_restore: { label: 'Pre-Restore', color: 'bg-muted text-muted-foreground' },
};

function formatFullTimestamp(dateStr: string): string {
  const date = new Date(dateStr);
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });
}

/* ─── Block-level diff types ─── */

type BlockDiffEntry =
  | { type: 'unchanged'; current: Block; index: number }
  | { type: 'modified'; current: Block; previous: Block; index: number }
  | { type: 'added'; current: Block; index: number }
  | { type: 'removed'; previous: Block; index: number };

function adaptSnapshotBlock(
  blockData: Record<string, any>,
  index: number,
): Block {
  return adaptBlock({
    id: blockData.id ?? crypto.randomUUID(),
    block_type: blockData.block_type ?? 'read',
    order_index: blockData.order_index ?? index,
    title: blockData.title ?? null,
    content: blockData.content ?? blockData,
  });
}

function computeBlockDiff(
  current: ModuleSnapshot,
  previous: ModuleSnapshot | null,
): BlockDiffEntry[] {
  const curBlocks = (current.content_blocks_data ?? []).map(
    (b: Record<string, any>, i: number) => ({
      raw: b,
      adapted: adaptSnapshotBlock(b, i),
    }),
  );

  if (!previous) {
    return curBlocks.map((b, i) => ({
      type: 'added' as const,
      current: b.adapted,
      index: i,
    }));
  }

  const prevBlocks = (previous.content_blocks_data ?? []).map(
    (b: Record<string, any>, i: number) => ({
      raw: b,
      adapted: adaptSnapshotBlock(b, i),
    }),
  );

  const entries: BlockDiffEntry[] = [];
  const maxLen = Math.max(curBlocks.length, prevBlocks.length);

  for (let i = 0; i < maxLen; i++) {
    const cur = curBlocks[i];
    const prev = prevBlocks[i];

    if (cur && prev) {
      const same = JSON.stringify(cur.raw) === JSON.stringify(prev.raw);
      if (same) {
        entries.push({ type: 'unchanged', current: cur.adapted, index: i });
      } else {
        entries.push({
          type: 'modified',
          current: cur.adapted,
          previous: prev.adapted,
          index: i,
        });
      }
    } else if (cur && !prev) {
      entries.push({ type: 'added', current: cur.adapted, index: i });
    } else if (!cur && prev) {
      entries.push({ type: 'removed', previous: prev.adapted, index: i });
    }
  }

  return entries;
}

/* ─── Metadata diff ─── */

interface MetaDiff {
  titleChanged: boolean;
  descChanged: boolean;
  prevTitle?: string;
  prevDesc?: string;
  curTitle: string;
  curDesc?: string;
}

function computeMetaDiff(
  current: ModuleSnapshot,
  previous: ModuleSnapshot | null,
): MetaDiff {
  const curTitle = current.module_data?.title ?? 'Untitled Module';
  const curDesc = current.module_data?.description;
  if (!previous) {
    return { titleChanged: false, descChanged: false, curTitle, curDesc };
  }
  const prevTitle = previous.module_data?.title ?? 'Untitled Module';
  const prevDesc = previous.module_data?.description;
  return {
    titleChanged: curTitle !== prevTitle,
    descChanged: curDesc !== prevDesc,
    prevTitle,
    prevDesc,
    curTitle,
    curDesc,
  };
}

/* ─── Component ─── */

interface VersionPreviewDialogProps {
  snapshot: ModuleSnapshot | null;
  previousSnapshot: ModuleSnapshot | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onRestore: (snapshot: ModuleSnapshot) => void;
  restoring: boolean;
}

export function VersionPreviewDialog({
  snapshot,
  previousSnapshot,
  open,
  onOpenChange,
  onRestore,
  restoring,
}: VersionPreviewDialogProps) {
  const [confirmRestore, setConfirmRestore] = useState(false);

  const handleOpenChange = (isOpen: boolean) => {
    if (!isOpen) setConfirmRestore(false);
    onOpenChange(isOpen);
  };

  const blockDiff = useMemo(
    () => (snapshot ? computeBlockDiff(snapshot, previousSnapshot) : []),
    [snapshot, previousSnapshot],
  );

  const metaDiff = useMemo(
    () => (snapshot ? computeMetaDiff(snapshot, previousSnapshot) : null),
    [snapshot, previousSnapshot],
  );

  const changeSummary = useMemo(() => {
    if (!snapshot) return [];
    return computeChangeSummary(snapshot, previousSnapshot);
  }, [snapshot, previousSnapshot]);

  const changedCount = blockDiff.filter((e) => e.type !== 'unchanged').length;

  if (!snapshot) return null;

  const trigger = TRIGGER_LABELS[snapshot.trigger] ?? {
    label: snapshot.trigger,
    color: 'bg-muted text-muted-foreground',
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="max-w-4xl max-h-[85vh] flex flex-col">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogTitle>Version {snapshot.version_number}</DialogTitle>
            <span
              className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${trigger.color}`}
            >
              {trigger.label}
            </span>
            {previousSnapshot && (
              <span className="text-[10px] text-muted-foreground">
                vs v{previousSnapshot.version_number}
              </span>
            )}
          </div>
          <DialogDescription>
            {formatFullTimestamp(snapshot.created_at)}
            {snapshot.label && ` \u2014 ${snapshot.label}`}
          </DialogDescription>
        </DialogHeader>

        <Tabs defaultValue="changes" className="flex-1 min-h-0 flex flex-col">
          <TabsList className="shrink-0">
            <TabsTrigger value="changes">
              Changes{changedCount > 0 ? ` (${changedCount})` : ''}
            </TabsTrigger>
            <TabsTrigger value="details">Details</TabsTrigger>
          </TabsList>

          <TabsContent value="changes" className="flex-1 overflow-y-auto space-y-4 pr-1">
            {/* Metadata diff */}
            {metaDiff && (metaDiff.titleChanged || metaDiff.descChanged) && (
              <div className="rounded-xl border border-warning/30 bg-warning/5 p-4 space-y-2">
                <div className="flex items-center gap-1.5">
                  <PenLine className="w-3.5 h-3.5 text-warning" />
                  <span className="text-xs font-semibold text-warning">
                    Module Metadata Changed
                  </span>
                </div>
                {metaDiff.titleChanged && (
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Title
                    </span>
                    <div className="text-sm rounded-lg bg-destructive/10 text-destructive px-3 py-1.5 line-through">
                      {metaDiff.prevTitle}
                    </div>
                    <div className="text-sm rounded-lg bg-success/10 text-success px-3 py-1.5">
                      {metaDiff.curTitle}
                    </div>
                  </div>
                )}
                {metaDiff.descChanged && (
                  <div className="space-y-1">
                    <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                      Description
                    </span>
                    {metaDiff.prevDesc && (
                      <div className="text-xs rounded-lg bg-destructive/10 text-destructive px-3 py-1.5 line-through">
                        {metaDiff.prevDesc}
                      </div>
                    )}
                    {metaDiff.curDesc && (
                      <div className="text-xs rounded-lg bg-success/10 text-success px-3 py-1.5">
                        {metaDiff.curDesc}
                      </div>
                    )}
                  </div>
                )}
              </div>
            )}

            {/* Block diff */}
            {blockDiff.length === 0 ? (
              <p className="text-sm text-muted-foreground py-4 text-center">
                No content blocks in this version.
              </p>
            ) : (
              <div className="space-y-3">
                {blockDiff.map((entry) => {
                  if (entry.type === 'unchanged') {
                    return (
                      <div
                        key={entry.index}
                        className="rounded-xl border border-border opacity-40 overflow-hidden"
                      >
                        <div className="px-3 py-1 bg-surface text-[10px] text-muted-foreground font-medium uppercase tracking-wider">
                          Block {entry.index + 1} &mdash; Unchanged
                        </div>
                        <div className="p-3 max-h-[60px] overflow-hidden">
                          <BlockPreview block={entry.current} />
                        </div>
                      </div>
                    );
                  }

                  if (entry.type === 'added') {
                    return (
                      <div
                        key={entry.index}
                        className="rounded-xl border-2 border-success/40 overflow-hidden"
                      >
                        <div className="px-3 py-1.5 bg-success/10 flex items-center gap-1.5">
                          <Plus className="w-3.5 h-3.5 text-success" />
                          <span className="text-[10px] font-semibold text-success uppercase tracking-wider">
                            Block {entry.index + 1} &mdash; Added
                          </span>
                        </div>
                        <div className="p-4">
                          <BlockPreview block={entry.current} />
                        </div>
                      </div>
                    );
                  }

                  if (entry.type === 'removed') {
                    return (
                      <div
                        key={entry.index}
                        className="rounded-xl border-2 border-destructive/40 overflow-hidden"
                      >
                        <div className="px-3 py-1.5 bg-destructive/10 flex items-center gap-1.5">
                          <Minus className="w-3.5 h-3.5 text-destructive" />
                          <span className="text-[10px] font-semibold text-destructive uppercase tracking-wider">
                            Block {entry.index + 1} &mdash; Removed
                          </span>
                        </div>
                        <div className="p-4 opacity-60">
                          <BlockPreview block={entry.previous} />
                        </div>
                      </div>
                    );
                  }

                  // Modified
                  return (
                    <div
                      key={entry.index}
                      className="rounded-xl border-2 border-warning/40 overflow-hidden"
                    >
                      <div className="px-3 py-1.5 bg-warning/10 flex items-center gap-1.5">
                        <PenLine className="w-3.5 h-3.5 text-warning" />
                        <span className="text-[10px] font-semibold text-warning uppercase tracking-wider">
                          Block {entry.index + 1} &mdash; Modified
                        </span>
                      </div>
                      <div className="grid grid-cols-2 divide-x divide-border">
                        <div className="p-4">
                          <div className="text-[10px] uppercase tracking-wider text-destructive font-semibold mb-2">
                            Previous
                          </div>
                          <div className="opacity-70">
                            <BlockPreview block={entry.previous} />
                          </div>
                        </div>
                        <div className="p-4">
                          <div className="text-[10px] uppercase tracking-wider text-success font-semibold mb-2">
                            Current
                          </div>
                          <BlockPreview block={entry.current} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </TabsContent>

          <TabsContent value="details" className="flex-1 overflow-y-auto space-y-4 pr-1">
            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-surface">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Version
                </span>
                <p className="text-sm font-mono text-foreground mt-0.5">
                  {snapshot.version_number}
                </p>
              </div>
              <div className="p-3 rounded-lg bg-surface">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Trigger
                </span>
                <div className="mt-1">
                  <span
                    className={`text-[10px] font-medium px-1.5 py-0.5 rounded-full ${trigger.color}`}
                  >
                    {trigger.label}
                  </span>
                </div>
              </div>
              <div className="p-3 rounded-lg bg-surface">
                <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                  Created
                </span>
                <p className="text-sm text-foreground mt-0.5">
                  {formatFullTimestamp(snapshot.created_at)}
                </p>
              </div>
              {snapshot.label && (
                <div className="p-3 rounded-lg bg-surface">
                  <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                    Label
                  </span>
                  <p className="text-sm text-foreground mt-0.5">{snapshot.label}</p>
                </div>
              )}
            </div>

            {/* Change summary */}
            <div className="p-3 rounded-lg bg-surface">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Changes
              </span>
              <div className="flex flex-wrap gap-1.5 mt-2">
                {changeSummary.map((chip) => (
                  <span
                    key={chip}
                    className="text-[11px] px-2 py-0.5 rounded-md bg-muted text-muted-foreground"
                  >
                    {chip}
                  </span>
                ))}
              </div>
            </div>

            {/* Block count */}
            <div className="p-3 rounded-lg bg-surface">
              <span className="text-[10px] uppercase tracking-wider text-muted-foreground">
                Content Blocks
              </span>
              <p className="text-sm text-foreground mt-0.5">
                {snapshot.content_blocks_data?.length ?? 0} block
                {(snapshot.content_blocks_data?.length ?? 0) !== 1 ? 's' : ''}
              </p>
            </div>
          </TabsContent>
        </Tabs>

        <DialogFooter className="shrink-0 pt-2 border-t border-border">
          {confirmRestore ? (
            <div className="flex items-center gap-2">
              <span className="text-xs text-muted-foreground">
                This will replace current content.
              </span>
              <Button
                variant="destructive"
                size="sm"
                onClick={() => {
                  onRestore(snapshot);
                  setConfirmRestore(false);
                }}
                disabled={restoring}
              >
                {restoring ? (
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                ) : (
                  'Confirm Restore'
                )}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => setConfirmRestore(false)}
              >
                Cancel
              </Button>
            </div>
          ) : (
            <div className="flex items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => handleOpenChange(false)}
              >
                Close
              </Button>
              <Button
                variant="default"
                size="sm"
                onClick={() => setConfirmRestore(true)}
              >
                Restore this version
              </Button>
            </div>
          )}
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
