'use client';

import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  CheckCircle2,
  Plus,
  Loader2,
  RefreshCw,
  History,
  Check,
} from 'lucide-react';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useHatchCourseStore, type ContentBlock } from '@/store/hatchCourseStore';
import { adaptBlock } from '@/features/hatch-course-rooms/adapter';
import type { Block } from '@/features/hatch-course-rooms/types';
import {
  isIntroBlock,
  isReadBlock,
  isGamePlanBlock,
  isQuizBlock,
  isInteractiveCallBlock,
  isReflectionBlock,
  isDebriefBlock,
} from '@/features/hatch-course-rooms/types';
import { IntroBlockCard } from '@/features/hatch-course-rooms/components/blocks/IntroBlockCard';
import { ReadBlockCard } from '@/features/hatch-course-rooms/components/blocks/ReadBlockCard';
import { GamePlanBlockCard } from '@/features/hatch-course-rooms/components/blocks/GamePlanBlockCard';
import { QuizBlockCard } from '@/features/hatch-course-rooms/components/blocks/QuizBlockCard';
import { InteractiveCallBlockCard } from '@/features/hatch-course-rooms/components/blocks/InteractiveCallBlockCard';
import { ReflectionBlockCard } from '@/features/hatch-course-rooms/components/blocks/ReflectionBlockCard';
import { DebriefBlockCard } from '@/features/hatch-course-rooms/components/blocks/DebriefBlockCard';
import { AdminBlockWrapper } from './AdminBlockWrapper';
import { ContentBlockEditor } from './ContentBlockEditor';
import { ModuleAiChat } from './ModuleAiChat';
import { VersionHistoryPanel } from './VersionHistoryPanel';

// The 7 new block types for the add-block picker
const ADD_BLOCK_TYPES = [
  { type: 'intro', label: 'Introduction' },
  { type: 'read', label: 'Intel / Reading' },
  { type: 'game_plan', label: 'Game Plan' },
  { type: 'quiz', label: 'Checkpoint / Quiz' },
  { type: 'interactive_call', label: 'Call Practice' },
  { type: 'reflection', label: 'Reflection' },
  { type: 'debrief', label: 'Debrief' },
] as const;

// Map new block types to the backend block_type values
const BLOCK_TYPE_TO_BACKEND: Record<string, string> = {
  intro: 'intro',
  read: 'read',
  game_plan: 'game_plan',
  quiz: 'quiz',
  interactive_call: 'interactive_call',
  reflection: 'reflection',
  debrief: 'debrief',
};

interface AdminModuleViewProps {
  moduleId: string;
  courseId: string;
}

/* ─── Block preview renderer (reuses learner card components) ─── */
function BlockPreview({ block }: { block: Block }) {
  const noop = () => {};
  if (isIntroBlock(block)) return <IntroBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isReadBlock(block)) return <ReadBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isGamePlanBlock(block)) return <GamePlanBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isQuizBlock(block)) return <QuizBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isInteractiveCallBlock(block)) return <InteractiveCallBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isReflectionBlock(block)) return <ReflectionBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  if (isDebriefBlock(block)) return <DebriefBlockCard block={block} isCompleted={false} onMarkComplete={noop} />;
  return <div className="p-4 text-muted-foreground text-sm">Unknown block type</div>;
}

/* ─── Add block button with type picker dropdown ─── */
function AddBlockButton({
  onAdd,
}: {
  onAdd: (blockType: string) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative flex justify-center py-2">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border-2 border-dashed border-border text-muted-foreground text-xs hover:border-primary/40 hover:text-primary transition-all"
      >
        <Plus className="w-3.5 h-3.5" />
        Add Block
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div className="absolute top-full mt-1 z-40 bg-card border border-border rounded-xl shadow-elevated p-1.5 min-w-[200px]">
            {ADD_BLOCK_TYPES.map(({ type, label }) => (
              <button
                key={type}
                type="button"
                onClick={() => {
                  onAdd(type);
                  setOpen(false);
                }}
                className="w-full text-left px-3 py-2 rounded-lg text-sm text-foreground hover:bg-surface transition-colors"
              >
                {label}
              </button>
            ))}
          </div>
        </>
      )}
    </div>
  );
}

/* ─── Main AdminModuleView ─── */
export function AdminModuleView({ moduleId, courseId }: AdminModuleViewProps) {
  const {
    currentModule,
    saving,
    generatingContent,
    fetchModule,
    updateModule,
    addContentBlock,
    deleteContentBlock,
    reorderBlocks,
    generateContent,
  } = useHatchCourseStore();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('draft');
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);

  // Auto-save: debounce title and description
  const debouncedTitle = useDebounce(title, 800);
  const debouncedDescription = useDebounce(description, 800);

  // Prevent auto-save on initial mount / sync from currentModule
  const hasSynced = useRef(false);
  // Track last-known server values so auto-save only fires on real user edits
  const serverValues = useRef({ title: '', description: '' });

  // Track "Saved" indicator
  const [showSaved, setShowSaved] = useState(false);

  // Parent page already ensures course is loaded — just find the module
  useEffect(() => {
    fetchModule(moduleId);
  }, [moduleId, fetchModule]);

  // Sync local state from store
  useEffect(() => {
    if (currentModule) {
      setTitle(currentModule.title);
      setDescription(currentModule.description ?? '');
      setStatus(currentModule.status);
      serverValues.current = {
        title: currentModule.title,
        description: currentModule.description ?? '',
      };
      hasSynced.current = true;
    }
  }, [currentModule]);

  // Auto-save when debounced values change (not when currentModule changes)
  useEffect(() => {
    if (!hasSynced.current || !debouncedTitle) return;

    const titleChanged = debouncedTitle !== serverValues.current.title;
    const descChanged = (debouncedDescription || null) !== (serverValues.current.description || null);

    if (titleChanged || descChanged) {
      updateModule(courseId, moduleId, {
        title: debouncedTitle,
        description: debouncedDescription || null,
      }).then((success) => {
        if (success) {
          serverValues.current = {
            title: debouncedTitle,
            description: debouncedDescription ?? '',
          };
          setShowSaved(true);
          setTimeout(() => setShowSaved(false), 2000);
        }
      });
    }
  }, [debouncedTitle, debouncedDescription, courseId, moduleId, updateModule]);

  // Sorted blocks
  const sortedBlocks = useMemo(
    () =>
      [...(currentModule?.content_blocks ?? [])].sort(
        (a, b) => a.order_index - b.order_index,
      ),
    [currentModule?.content_blocks],
  );

  // Adapted blocks for preview
  const adaptedBlocks = useMemo(
    () =>
      sortedBlocks.map((cb) => ({
        original: cb,
        adapted: adaptBlock({
          id: cb.id,
          block_type: cb.block_type,
          order_index: cb.order_index,
          title: null,
          content: cb.content,
        }),
      })),
    [sortedBlocks],
  );

  const handleStatusToggle = async () => {
    const newStatus = status === 'ready' ? 'draft' : 'ready';
    setStatus(newStatus);
    await updateModule(courseId, moduleId, { status: newStatus });
  };

  const handleAddBlock = useCallback(
    async (blockType: string, afterIndex: number) => {
      const backendType = BLOCK_TYPE_TO_BACKEND[blockType] ?? blockType;
      await addContentBlock(moduleId, {
        block_type: backendType,
        order_index: afterIndex + 1,
        content: {},
      });
    },
    [moduleId, addContentBlock],
  );

  const handleDeleteBlock = useCallback(
    async (blockId: string) => {
      await deleteContentBlock(moduleId, blockId);
    },
    [moduleId, deleteContentBlock],
  );

  const handleMoveBlock = useCallback(
    async (blockIndex: number, direction: 'up' | 'down') => {
      const swapIndex = direction === 'up' ? blockIndex - 1 : blockIndex + 1;
      if (swapIndex < 0 || swapIndex >= sortedBlocks.length) return;

      const items = sortedBlocks.map((b, i) => {
        if (i === blockIndex) return { id: b.id, order_index: sortedBlocks[swapIndex].order_index };
        if (i === swapIndex) return { id: b.id, order_index: sortedBlocks[blockIndex].order_index };
        return { id: b.id, order_index: b.order_index };
      });
      await reorderBlocks(moduleId, items);
    },
    [sortedBlocks, moduleId, reorderBlocks],
  );

  const handleRegenerate = async () => {
    await generateContent(courseId, moduleId);
  };

  if (!currentModule) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="w-6 h-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex gap-0 h-[calc(100vh-120px)]">
      {/* Left panel — visual block editor (~70%) */}
      <div className="flex-1 min-w-0 overflow-y-auto">
        <div className="max-w-3xl mx-auto px-6 py-6 space-y-6">
          {/* Header */}
          <div className="flex items-center justify-between">
            <Link
              href="/hatch/admin/course"
              className="flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              Back to Course
            </Link>
            <div className="flex items-center gap-2">
              {/* Save status indicator */}
              {saving && (
                <span className="flex items-center gap-1 text-xs text-muted-foreground">
                  <Loader2 className="w-3 h-3 animate-spin" />
                  Saving...
                </span>
              )}
              {!saving && showSaved && (
                <span className="flex items-center gap-1 text-xs text-success">
                  <Check className="w-3 h-3" />
                  Saved
                </span>
              )}

              <Button
                variant="ghost"
                size="sm"
                onClick={() => setShowHistory(!showHistory)}
                className={showHistory ? 'text-primary' : ''}
              >
                <History className="w-4 h-4" />
              </Button>
              <Button
                variant={status === 'ready' ? 'success' : 'outline'}
                size="sm"
                onClick={handleStatusToggle}
              >
                <CheckCircle2 className="w-4 h-4" />
                {status === 'ready' ? 'Ready' : 'Mark Ready'}
              </Button>
            </div>
          </div>

          {/* Module metadata — inline editable */}
          <div className="space-y-3 p-5 rounded-xl bg-card border border-border">
            <Input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Module title"
              className="text-lg font-semibold border-none px-0 focus:ring-0 bg-transparent"
            />
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Module description..."
              rows={2}
              className="w-full text-sm text-muted-foreground border-none px-0 bg-transparent resize-none focus:outline-none placeholder:text-muted-foreground/50"
            />
          </div>

          {/* Version history panel (collapsible) */}
          {showHistory && (
            <VersionHistoryPanel courseId={courseId} moduleId={moduleId} />
          )}

          {/* Block list */}
          {adaptedBlocks.length === 0 && (
            <div className="p-8 rounded-xl border-2 border-dashed border-border text-center">
              <p className="text-muted-foreground mb-3">
                No content blocks yet. Add blocks to build this module.
              </p>
            </div>
          )}

          {/* Add block before first */}
          <AddBlockButton onAdd={(type) => handleAddBlock(type, -1)} />

          {adaptedBlocks.map(({ original, adapted }, index) => (
            <div key={original.id}>
              <AdminBlockWrapper
                blockId={original.id}
                blockType={original.block_type}
                isFirst={index === 0}
                isLast={index === adaptedBlocks.length - 1}
                onEdit={() => setEditingBlockId(editingBlockId === original.id ? null : original.id)}
                onDelete={() => handleDeleteBlock(original.id)}
                onMoveUp={() => handleMoveBlock(index, 'up')}
                onMoveDown={() => handleMoveBlock(index, 'down')}
                isEditing={editingBlockId === original.id}
                onCancelEdit={() => setEditingBlockId(null)}
                editPanel={
                  <ContentBlockEditor
                    block={original}
                    moduleId={moduleId}
                    courseId={courseId}
                  />
                }
              >
                <BlockPreview block={adapted} />
              </AdminBlockWrapper>

              {/* Add block after each block */}
              <AddBlockButton onAdd={(type) => handleAddBlock(type, index)} />
            </div>
          ))}

          {/* Regenerate */}
          <div className="flex justify-end pb-8">
            <Button
              variant="outline"
              size="sm"
              onClick={handleRegenerate}
              disabled={generatingContent}
            >
              <RefreshCw className={`w-4 h-4 ${generatingContent ? 'animate-spin' : ''}`} />
              {generatingContent ? 'Regenerating...' : 'Regenerate Content'}
            </Button>
          </div>
        </div>
      </div>

      {/* Right panel — AI chat (~30%) */}
      <div className="w-[420px] shrink-0 border-l border-border bg-background shadow-elevated rounded-l-xl overflow-hidden flex flex-col min-h-0">
        <ModuleAiChat courseId={courseId} moduleTitle={currentModule.title} />
      </div>
    </div>
  );
}
