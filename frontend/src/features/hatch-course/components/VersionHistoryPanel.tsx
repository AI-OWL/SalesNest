'use client';

import { useEffect, useState } from 'react';
import { Save, Loader2, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useHatchCourseStore, type ModuleSnapshot } from '@/store/hatchCourseStore';
import { SnapshotVersionRow } from './SnapshotVersionRow';
import { VersionPreviewDialog } from './VersionPreviewDialog';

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
  const [previewSnapshot, setPreviewSnapshot] = useState<ModuleSnapshot | null>(null);
  const [showLabelInput, setShowLabelInput] = useState(false);
  const [labelValue, setLabelValue] = useState('');

  useEffect(() => {
    fetchSnapshots(courseId, moduleId);
  }, [courseId, moduleId, fetchSnapshots]);

  const handleSaveVersion = async () => {
    const label = labelValue.trim() || undefined;
    await createSnapshot(courseId, moduleId, label);
    setShowLabelInput(false);
    setLabelValue('');
  };

  const handleRestore = async (snapshot: ModuleSnapshot) => {
    setRestoringId(snapshot.id);
    await restoreSnapshot(courseId, moduleId, snapshot.id);
    setRestoringId(null);
    setPreviewSnapshot(null);
  };

  // Find previous snapshot for the preview dialog
  const previewIndex = previewSnapshot
    ? snapshots.findIndex((s) => s.id === previewSnapshot.id)
    : -1;
  const previewPrevious =
    previewIndex >= 0 && previewIndex < snapshots.length - 1
      ? snapshots[previewIndex + 1]
      : null;

  return (
    <div className="rounded-xl border border-border bg-card p-4 space-y-3">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold text-foreground">Version History</h3>
        {showLabelInput ? (
          <div className="flex items-center gap-1.5">
            <Input
              value={labelValue}
              onChange={(e) => setLabelValue(e.target.value)}
              placeholder="Version label (optional)"
              className="h-7 text-xs w-40"
              autoFocus
              onKeyDown={(e) => {
                if (e.key === 'Enter') handleSaveVersion();
                if (e.key === 'Escape') {
                  setShowLabelInput(false);
                  setLabelValue('');
                }
              }}
            />
            <Button
              variant="outline"
              size="sm"
              className="h-7 text-xs px-2"
              onClick={handleSaveVersion}
              disabled={saving}
            >
              {saving ? <Loader2 className="w-3 h-3 animate-spin" /> : <Save className="w-3 h-3" />}
              Save
            </Button>
            <button
              type="button"
              onClick={() => {
                setShowLabelInput(false);
                setLabelValue('');
              }}
              className="text-muted-foreground hover:text-foreground transition-colors"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setShowLabelInput(true)}
            disabled={saving}
          >
            <Save className="w-3.5 h-3.5" />
            Save Version
          </Button>
        )}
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
        <div className="sn-scrollbar-none max-h-[300px] space-y-1.5 overflow-y-auto">
          {snapshots.map((snapshot, index) => (
            <SnapshotVersionRow
              key={snapshot.id}
              snapshot={snapshot}
              previousSnapshot={
                index < snapshots.length - 1 ? snapshots[index + 1] : null
              }
              onPreview={setPreviewSnapshot}
              onRestore={handleRestore}
              restoring={restoringId === snapshot.id}
            />
          ))}
        </div>
      )}

      <VersionPreviewDialog
        snapshot={previewSnapshot}
        previousSnapshot={previewPrevious}
        open={previewSnapshot !== null}
        onOpenChange={(isOpen) => {
          if (!isOpen) setPreviewSnapshot(null);
        }}
        onRestore={handleRestore}
        restoring={restoringId !== null}
      />
    </div>
  );
}
