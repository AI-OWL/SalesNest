'use client';

import { Fragment, useEffect, useLayoutEffect, useState, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Loader2,
  RefreshCw,
  Check,
  Sparkles,
  X,
  Pencil,
  Eye,
  ChevronLeft,
  ChevronRight,
  LayoutList,
  SquareStack,
  Info,
  ChevronDown,
  Layers,
  HelpCircle,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Popover, PopoverClose, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { cn } from '@/lib/utils';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { adaptBlock } from '@/features/hatch-course-rooms/adapter';
import { AdminBlockWrapper } from './AdminBlockWrapper';
import { BlockPreview } from './BlockPreview';
import { ContentBlockEditor } from './ContentBlockEditor';
import { ModuleAiChat } from './ModuleAiChat';
import { VersionHistoryPanel } from './VersionHistoryPanel';
import { AdminModuleLearnerView } from './AdminModuleLearnerView';
import { motion, AnimatePresence } from 'framer-motion';

/**
 * Block types admins can insert manually. Subset of API-supported types: omits LinkedIn autopsy,
 * arena flow screens, and situation briefs (those stay system/scaffold-driven).
 */
const ADD_BLOCK_TYPES = [
  { type: 'intro', label: 'Introduction' },
  { type: 'read', label: 'Read' },
  { type: 'quiz', label: 'Quiz' },
  { type: 'activity_so_what', label: 'So What' },
  { type: 'activity_pitch_judge', label: 'Pitch Judge' },
  { type: 'activity_prospect_newspaper', label: 'Prospect Newspaper' },
  { type: 'activity_signal_decoder', label: 'Signal Decoder' },
  { type: 'activity_call_kill', label: 'Call Kill' },
  { type: 'activity_objection_autopsy', label: 'Objection Autopsy' },
  { type: 'activity_qualification_funnel', label: 'Qualification Funnel' },
  { type: 'activity_discovery_call_scanner', label: 'Discovery Call Scanner' },
  { type: 'activity_personality_jukebox', label: 'Personality Jukebox' },
  { type: 'activity_iceberg_dig', label: 'Iceberg Dig' },
  { type: 'activity_push_or_pause', label: 'Push or Pause' },
  { type: 'activity_wire_tap', label: 'Wire Tap' },
  { type: 'activity_dressing_room', label: 'Dressing Room' },
  { type: 'read_personality_types', label: 'Read (personality types)' },
  { type: 'note_icp_verify', label: 'ICP checkpoint' },
  { type: 'note_personality_adapt', label: 'Personality mindset' },
  { type: 'complete', label: 'Complete' },
] as const;

// ─── Add Block Dropdown ───────────────────────────────────────────────────────
function AddBlockDropdown({
  onAdd,
}: {
  onAdd: (blockType: string) => void;
}) {
  const [open, setOpen] = useState(false);

  return (
    <div className="relative flex w-full items-center justify-center py-3">
      {/* pointer-events-none so the full-bleed hit area never blocks the Add block trigger */}
      <div className="pointer-events-none absolute inset-0 flex items-center" aria-hidden>
        <div className="h-px w-full bg-border/40" />
      </div>

      <Popover open={open} onOpenChange={setOpen} modal={false}>
        <PopoverTrigger asChild>
          <Button
            type="button"
            variant="outline"
            size="sm"
            className={cn(
              'relative z-10 gap-2 border-dashed border-border/80 bg-background text-foreground shadow-sm hover:border-border hover:bg-muted hover:text-foreground hover:shadow-md',
              open && 'bg-muted shadow-md'
            )}
          >
            <Plus className="h-4 w-4" />
            Add block
            <ChevronDown className={cn('h-3.5 w-3.5 transition-transform', open && 'rotate-180')} />
          </Button>
        </PopoverTrigger>
        <PopoverContent
          align="center"
          sideOffset={8}
          collisionPadding={20}
          className={cn(
            'z-[200] w-[360px] max-h-[min(420px,70vh)] max-w-[min(360px,calc(100vw-1.5rem))] overflow-hidden',
            'rounded-2xl border-border/60 p-0 shadow-2xl'
          )}
        >
          <div className="border-b border-border/40 px-3 py-2.5">
            <p className="text-xs font-semibold text-muted-foreground">Select block type</p>
          </div>
          <div className="sn-scrollbar-none grid max-h-[min(360px,calc(70vh-3rem))] grid-cols-2 gap-1 overflow-y-auto p-2">
            {ADD_BLOCK_TYPES.map(({ type, label }) => (
              <PopoverClose key={type} asChild>
                <button
                  type="button"
                  onClick={() => onAdd(type)}
                  className="rounded-xl px-3 py-2.5 text-left text-xs font-medium text-foreground transition-colors hover:bg-muted/80"
                >
                  {label}
                </button>
              </PopoverClose>
            ))}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}

// ─── AI Side Panel ────────────────────────────────────────────────────────────
function AISidePanel({
  courseId,
  moduleTitle,
  onClose,
}: {
  courseId: string;
  moduleTitle: string;
  onClose: () => void;
}) {
  return (
    <aside
      className="flex h-full min-h-0 w-[min(100%,420px)] shrink-0 flex-col border-l border-border/50 bg-background/95 backdrop-blur-md"
      aria-label="AI assistant"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-border/50 px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
            <Sparkles className="h-5 w-5 text-primary" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-foreground">AI Assistant</p>
            <p className="text-xs text-muted-foreground">Edit this module with AI</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Close AI panel"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ModuleAiChat courseId={courseId} moduleTitle={moduleTitle} embeddedInSidePanel />
      </div>
    </aside>
  );
}

// ─── Main AdminModuleView ─────────────────────────────────────────────────────
interface AdminModuleViewProps {
  moduleId: string;
  courseId: string;
}

export function AdminModuleView({ moduleId, courseId }: AdminModuleViewProps) {
  const {
    currentModule,
    saving,
    generatingContent,
    fetchModule,
    updateModule,
    addContentBlock,
    deleteContentBlock,
    generateContent,
  } = useHatchCourseStore();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState('draft');
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [showHistory, setShowHistory] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  const [showSaved, setShowSaved] = useState(false);
  const [adminView, setAdminView] = useState<'editor' | 'learner'>('editor');
  const [blocksLayout, setBlocksLayout] = useState<'all' | 'single'>('all');
  const [singleBlockIndex, setSingleBlockIndex] = useState(0);
  /** While POST /blocks runs — show overlay (store also syncs currentModule on success). */
  const [addBlockPending, setAddBlockPending] = useState<{ label: string } | null>(null);

  const debouncedTitle = useDebounce(title, 800);
  const debouncedDescription = useDebounce(description, 800);
  const hasSynced = useRef(false);
  const serverValues = useRef({ title: '', description: '' });
  const titleRef = useRef<HTMLTextAreaElement>(null);

  useEffect(() => {
    fetchModule(moduleId);
  }, [moduleId, fetchModule]);

  useLayoutEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [title]);

  useEffect(() => {
    if (!currentModule) return;
    setTitle(currentModule.title);
    setDescription(currentModule.description ?? '');
    setStatus(currentModule.status);
    serverValues.current = {
      title: currentModule.title,
      description: currentModule.description ?? '',
    };
    hasSynced.current = true;
  }, [currentModule]);

  useEffect(() => {
    if (!hasSynced.current || !debouncedTitle) return;
    const titleChanged = debouncedTitle !== serverValues.current.title;
    const descChanged = (debouncedDescription || null) !== (serverValues.current.description || null);
    if (!titleChanged && !descChanged) return;
    updateModule(courseId, moduleId, {
      title: debouncedTitle,
      description: debouncedDescription || null,
    }).then((success) => {
      if (!success) return;
      serverValues.current = { title: debouncedTitle, description: debouncedDescription ?? '' };
      setShowSaved(true);
      setTimeout(() => setShowSaved(false), 2000);
    });
  }, [debouncedTitle, debouncedDescription, courseId, moduleId, updateModule]);

  const sortedBlocks = useMemo(
    () => [...(currentModule?.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index),
    [currentModule?.content_blocks]
  );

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
    [sortedBlocks]
  );

  useEffect(() => {
    if (adaptedBlocks.length === 0) {
      setSingleBlockIndex(0);
      return;
    }
    setSingleBlockIndex((i) => Math.min(Math.max(0, i), adaptedBlocks.length - 1));
  }, [adaptedBlocks.length]);

  const handleStatusToggle = async () => {
    const next = status === 'ready' ? 'draft' : 'ready';
    setStatus(next);
    await updateModule(courseId, moduleId, { status: next });
  };

  const handleAddBlock = useCallback(
    async (blockType: string, afterIndex: number) => {
      const label =
        ADD_BLOCK_TYPES.find((t) => t.type === blockType)?.label ?? blockType;
      setAddBlockPending({ label });
      try {
        await addContentBlock(moduleId, {
          block_type: blockType,
          order_index: afterIndex + 1,
          content: {},
        });
      } finally {
        setAddBlockPending(null);
      }
    },
    [moduleId, addContentBlock]
  );

  const handleDeleteBlock = useCallback(
    async (blockId: string) => {
      await deleteContentBlock(moduleId, blockId);
      if (editingBlockId === blockId) setEditingBlockId(null);
    },
    [moduleId, deleteContentBlock, editingBlockId]
  );

  const handleRegenerate = useCallback(() => {
    if (blocksLayout === 'single' && adaptedBlocks.length > 0) {
      const row = adaptedBlocks[singleBlockIndex];
      if (!row) return;
      void generateContent(courseId, moduleId, row.original.id);
    } else {
      void generateContent(courseId, moduleId);
    }
  }, [blocksLayout, adaptedBlocks, singleBlockIndex, courseId, moduleId, generateContent]);

  const editorBlockAt = (index: number) => {
    const row = adaptedBlocks[index];
    if (!row) return null;
    const { original, adapted } = row;
    const isEditing = editingBlockId === original.id;

    return (
      <AdminBlockWrapper
        blockId={original.id}
        blockType={original.block_type}
        onEdit={() => setEditingBlockId((prev) => (prev === original.id ? null : original.id))}
        onDelete={() => handleDeleteBlock(original.id)}
        isEditing={isEditing}
        onCancelEdit={() => setEditingBlockId(null)}
        onAiEdit={() => {
          const prompt = `Edit the '${original.block_type}' block (block_id=${original.id}) in module '${currentModule?.title ?? ''}'. Keep the same structure but improve clarity.`;
          window.dispatchEvent(new CustomEvent('hatch-ai-draft', { detail: { text: prompt } }));
          setAiOpen(true);
        }}
        onAddBelow={() => handleAddBlock(original.block_type, index)}
        editPanel={<ContentBlockEditor block={original} moduleId={moduleId} courseId={courseId} />}
      >
        <BlockPreview block={adapted} />
      </AdminBlockWrapper>
    );
  };

  if (!currentModule) {
    return (
      <div className="flex min-h-[500px] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-background">
      {addBlockPending && (
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center bg-background/85 backdrop-blur-sm"
          role="alertdialog"
          aria-busy="true"
          aria-live="polite"
          aria-labelledby="add-block-progress-title"
        >
          <div className="mx-4 w-full max-w-sm rounded-2xl border border-border/60 bg-card p-8 text-center shadow-2xl">
            <Loader2
              className="mx-auto h-10 w-10 animate-spin text-primary"
              aria-hidden
            />
            <p
              id="add-block-progress-title"
              className="mt-5 text-base font-semibold text-foreground"
            >
              Adding block
            </p>
            <p className="mt-2 text-sm text-muted-foreground">
              Creating <span className="font-medium text-foreground">{addBlockPending.label}</span>…
            </p>
            <p className="mt-4 text-xs text-muted-foreground">
              Saving the block with starter content from the curriculum catalog. You can edit or use AI regen
              afterward.
            </p>
          </div>
        </div>
      )}
      {/* ── TOP BAR ─────────────────────────────────────────────────────── */}
      <header className="sticky top-0 z-40 shrink-0 border-b border-border/60 bg-background shadow-sm">
        {/* Top row: Back, Title, Mode Toggle, Actions */}
        <div className="flex items-center gap-4 px-6 py-4">
          {/* Left: Back button */}
          <Link
            href="/hatch/admin/course"
            className="inline-flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-all hover:bg-muted hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            <span className="hidden sm:inline">Course</span>
          </Link>

          {/* Center area: Title + View Mode Toggle + Guide */}
          <div className="flex min-w-0 flex-1 items-center justify-center gap-4">
            {/* Title */}
            <div className="hidden min-w-0 max-w-md flex-1 lg:block">
              <textarea
                ref={titleRef}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Module title"
                rows={1}
                className="w-full resize-none bg-transparent text-center text-base font-bold leading-tight text-foreground outline-none placeholder:text-muted-foreground/40"
              />
            </div>

            {/* View Mode Toggle */}
            <div className="inline-flex shrink-0 rounded-xl border border-border/60 bg-muted/20 p-1 shadow-sm">
              <button
                type="button"
                onClick={() => {
                  setAdminView('editor');
                  setEditingBlockId(null);
                }}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all',
                  adminView === 'editor'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Pencil className="h-4 w-4" />
                <span className="hidden sm:inline">Editor</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminView('learner');
                  setEditingBlockId(null);
                }}
                className={cn(
                  'inline-flex items-center gap-2 rounded-lg px-4 py-2 text-sm font-semibold transition-all',
                  adminView === 'learner'
                    ? 'bg-background text-foreground shadow-sm'
                    : 'text-muted-foreground hover:text-foreground'
                )}
              >
                <Eye className="h-4 w-4" />
                <span className="hidden sm:inline">Learner</span>
              </button>
            </div>

            {/* Quick Guide Popover */}
            <Popover>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="inline-flex shrink-0 items-center gap-2 rounded-lg border border-border/60 bg-background px-3 py-2 text-sm font-medium text-muted-foreground shadow-sm transition-all hover:border-primary/40 hover:bg-primary/5 hover:text-primary"
                >
                  <HelpCircle className="h-4 w-4" />
                  <span className="hidden sm:inline">Guide</span>
                </button>
              </PopoverTrigger>
              <PopoverContent className="w-[420px] p-0" align="center" sideOffset={12}>
                <div className="rounded-xl border border-border/60 bg-card shadow-2xl">
                  <div className="border-b border-border/60 bg-gradient-to-r from-primary/5 to-[var(--sn-red-soft)] px-5 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
                        <Info className="h-5 w-5 text-primary" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-foreground">Quick Guide</h3>
                        <p className="text-xs text-muted-foreground">How this editor works</p>
                      </div>
                    </div>
                  </div>
                  <div className="space-y-4 p-5">
                    <div className="flex gap-3">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                        1
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-foreground">Set the summary</p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          Describe what learners will do in the "Learner Summary" section
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                        2
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-foreground">Choose your view</p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          Use "All blocks" to see everything, or "One at a time" to focus on a single step
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                        3
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-foreground">Edit individual blocks</p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          Click "Edit" on any block to modify its content. Changes save automatically
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-3">
                      <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-xs font-bold text-primary">
                        4
                      </div>
                      <div className="space-y-1">
                        <p className="text-sm font-semibold text-foreground">Preview & publish</p>
                        <p className="text-xs leading-relaxed text-muted-foreground">
                          Switch to "Learner" to preview, then "Mark ready" when done
                        </p>
                      </div>
                    </div>
                  </div>
                </div>
              </PopoverContent>
            </Popover>
          </div>

          {/* Right: Actions */}
          <div className="flex shrink-0 items-center gap-2">
            {/* Auto-save indicator */}
            {saving && (
              <span className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span className="hidden sm:inline">Saving</span>
              </span>
            )}
            {!saving && showSaved && (
              <span className="flex items-center gap-2 text-xs font-medium text-emerald-700 dark:text-emerald-400">
                <Check className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Saved</span>
              </span>
            )}

            <Button
              type="button"
              variant={showHistory ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setShowHistory((s) => !s)}
              disabled={adminView === 'learner'}
              className={cn(
                'h-9',
                !showHistory && 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              History
            </Button>
            <Button
              type="button"
              variant={status === 'ready' ? 'success' : 'outline'}
              size="sm"
              onClick={handleStatusToggle}
              className={cn(
                'h-9 gap-2',
                status !== 'ready' &&
                  'border-border/80 bg-background text-foreground hover:border-border hover:bg-muted hover:text-foreground'
              )}
            >
              {status === 'ready' && <Check className="h-4 w-4" />}
              {status === 'ready' ? 'Ready' : 'Mark ready'}
            </Button>
            <Button
              type="button"
              variant={aiOpen ? 'secondary' : 'ghost'}
              size="sm"
              onClick={() => setAiOpen((o) => !o)}
              className={cn(
                'h-9 gap-2',
                !aiOpen && 'text-muted-foreground hover:bg-muted hover:text-foreground'
              )}
            >
              <Sparkles className="h-4 w-4" />
              AI
            </Button>
          </div>
        </div>

        {/* Mobile title (shows below on small screens) */}
        <div className="border-t border-border/40 px-6 py-3 lg:hidden">
          <textarea
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Module title"
            rows={1}
            className="w-full resize-none bg-transparent text-lg font-bold leading-tight text-foreground outline-none placeholder:text-muted-foreground/40"
          />
        </div>
      </header>

      {/* ── BODY ────────────────────────────────────────────────────────── */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* ── CANVAS ── */}
        <main
          className={cn(
            'min-w-0 flex-1',
            adminView === 'learner'
              ? 'flex min-h-0 flex-col overflow-hidden p-6'
              : 'sn-scrollbar-none overflow-y-auto bg-muted/5'
          )}
        >
          {adminView === 'learner' ? (
            <AdminModuleLearnerView
              moduleId={moduleId}
              courseId={courseId}
              embedded
              onExitLearnerView={() => setAdminView('editor')}
            />
          ) : (
            <div className="mx-auto max-w-4xl px-6 py-8 pb-32">
              {/* Module summary section */}
              <section className="mb-8 rounded-2xl border border-border/60 bg-card shadow-sm">
                <div className="border-b border-border/60 bg-muted/20 px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10 border border-primary/20">
                      <Layers className="h-5 w-5 text-primary" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">Learner Summary</h2>
                      <p className="text-xs text-muted-foreground">What reps see before starting</p>
                    </div>
                  </div>
                </div>
                <div className="p-6">
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="Describe what learners will gain from this module..."
                    rows={3}
                    className="w-full resize-y rounded-xl border border-border/60 bg-background px-4 py-3 text-sm leading-relaxed outline-none ring-offset-background placeholder:text-muted-foreground/50 focus:border-primary/40 focus:ring-2 focus:ring-primary/20"
                  />
                </div>
              </section>

              {/* Blocks control section */}
              <section className="mb-8 rounded-2xl border border-border/60 bg-card shadow-sm">
                <div className="flex items-center justify-between border-b border-border/60 bg-muted/20 px-6 py-4">
                  <div className="flex items-center gap-3">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-emerald-500/10 border border-emerald-500/20">
                      <LayoutList className="h-5 w-5 text-emerald-600" />
                    </div>
                    <div>
                      <h2 className="text-sm font-semibold text-foreground">Module Blocks</h2>
                      <p className="text-xs text-muted-foreground">
                        {blocksLayout === 'single' ? 'Viewing one at a time' : 'Viewing all blocks'}
                      </p>
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRegenerate}
                    disabled={generatingContent || (blocksLayout === 'single' && adaptedBlocks.length === 0)}
                    className="gap-2"
                  >
                    <RefreshCw className={cn('h-4 w-4', generatingContent && 'animate-spin')} />
                    {generatingContent
                      ? 'Regenerating...'
                      : blocksLayout === 'single'
                      ? 'Regenerate this'
                      : 'Regenerate all'}
                  </Button>
                </div>
                <div className="p-6">
                  <div className="inline-flex w-full max-w-md rounded-xl border border-border/60 bg-muted/20 p-1">
                    <button
                      type="button"
                      onClick={() => setBlocksLayout('all')}
                      className={cn(
                        'inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-all',
                        blocksLayout === 'all'
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <LayoutList className="h-4 w-4" />
                      All blocks
                    </button>
                    <button
                      type="button"
                      onClick={() => setBlocksLayout('single')}
                      className={cn(
                        'inline-flex flex-1 items-center justify-center gap-2 rounded-lg px-4 py-2.5 text-sm font-semibold transition-all',
                        blocksLayout === 'single'
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground'
                      )}
                    >
                      <SquareStack className="h-4 w-4" />
                      One at a time
                    </button>
                  </div>
                </div>
              </section>

              {/* Version history */}
              {showHistory && (
                <div className="mb-8">
                  <VersionHistoryPanel courseId={courseId} moduleId={moduleId} />
                </div>
              )}

              {/* Blocks area */}
              <div>
                <h2 className="mb-6 text-lg font-semibold text-foreground">Module Steps</h2>

                {/* Empty state */}
                {adaptedBlocks.length === 0 && (
                  <div className="mb-8 flex min-h-[240px] flex-col items-center justify-center gap-4 rounded-2xl border-2 border-dashed border-border/60 bg-muted/10 px-6 py-12 text-center">
                    <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-muted/50 text-3xl">
                      📦
                    </div>
                    <div className="max-w-md space-y-2">
                      <p className="text-sm font-semibold text-foreground">No blocks yet</p>
                      <p className="text-sm text-muted-foreground">
                        Add introduction, readings, activities, or wrap-up steps to build your module
                      </p>
                    </div>
                    <AddBlockDropdown onAdd={(type) => handleAddBlock(type, -1)} />
                  </div>
                )}

                {/* Single block view */}
                {blocksLayout === 'single' && adaptedBlocks.length > 0 && (
                  <div className="space-y-6">
                    {editorBlockAt(singleBlockIndex)}

                    {/* Navigation */}
                    <div className="flex items-center justify-between rounded-2xl border border-border/60 bg-card px-6 py-4 shadow-sm">
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={singleBlockIndex <= 0}
                        onClick={() => setSingleBlockIndex((i) => Math.max(0, i - 1))}
                        className="gap-2"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Previous
                      </Button>
                      <span className="text-sm font-semibold tabular-nums text-muted-foreground">
                        Step {singleBlockIndex + 1} of {adaptedBlocks.length}
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={singleBlockIndex >= adaptedBlocks.length - 1}
                        onClick={() => setSingleBlockIndex((i) => Math.min(adaptedBlocks.length - 1, i + 1))}
                        className="gap-2"
                      >
                        Next
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                )}

                {/* All blocks view */}
                {blocksLayout === 'all' && (
                  <div>
                    {adaptedBlocks.length > 0 && <AddBlockDropdown onAdd={(type) => handleAddBlock(type, -1)} />}
                    {adaptedBlocks.map((row, index) => (
                      <Fragment key={row.original.id}>
                        {editorBlockAt(index)}
                        <AddBlockDropdown onAdd={(type) => handleAddBlock(type, index)} />
                      </Fragment>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </main>

        {/* AI panel */}
        {aiOpen && (
          <AISidePanel courseId={courseId} moduleTitle={currentModule.title} onClose={() => setAiOpen(false)} />
        )}
      </div>

      {/* Floating AI button */}
      {adminView === 'editor' && !aiOpen && (
        <button
          type="button"
          onClick={() => setAiOpen(true)}
          className="fixed bottom-8 right-8 z-50 flex items-center gap-2 rounded-full border border-border/60 bg-card px-5 py-3 text-sm font-semibold shadow-2xl backdrop-blur-sm transition-all hover:scale-105 hover:shadow-2xl active:scale-95"
        >
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="hidden sm:inline">Open AI</span>
        </button>
      )}
    </div>
  );
}