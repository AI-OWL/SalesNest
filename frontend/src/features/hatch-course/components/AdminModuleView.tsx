'use client';

import { useEffect, useLayoutEffect, useState, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Plus,
  Loader2,
  RefreshCw,
  Check,
  Sparkles,
  X,
  ChevronDown,
  Users,
} from 'lucide-react';
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { cn } from '@/lib/utils';
import { libraryCourseDetailHref } from '@/lib/library/moduleEditorHref';
import { pickEditorModule } from '@/lib/hatch/pickEditorModule';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { AdminBlockWrapper } from './AdminBlockWrapper';
import { ContentBlockEditor } from './ContentBlockEditor';
import { blockLabel } from './moduleStepLabels';
import { ModuleAiChat } from './ModuleAiChat';
import { AdminModuleLearnerView } from './AdminModuleLearnerView';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import UniqueLoading from '@/components/ui/morph-loading';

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

const MODULE_EDITOR_ICON_WELL =
  'flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[color:var(--bt)] ring-1 ring-inset ring-[color:var(--bb)]';

const MODULE_EDITOR_OUTLINE_BTN =
  'inline-flex h-8 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-[12px] font-medium text-[color:var(--t1)] transition-colors duration-150 hover:bg-[color:var(--s3)] hover:border-[color:var(--bb)]';

function AddBlockDropdown({
  onAdd,
  label = 'Add step',
}: {
  onAdd: (blockType: string) => void;
  label?: string;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button type="button" className={MODULE_EDITOR_OUTLINE_BTN}>
          <Plus className="size-3.5" />
          {label}
          <ChevronDown className="size-3 opacity-50" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="start"
        sideOffset={6}
        collisionPadding={12}
        className={cn(
          'z-[500] w-[min(360px,calc(100vw-1.5rem))]',
          'grid grid-cols-2 gap-1 rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-2 text-[color:var(--t1)] shadow-[0_8px_30px_rgba(0,0,0,0.28)]',
          'max-h-[min(420px,70vh)] overflow-y-auto sn-scrollbar-none',
        )}
      >
        <DropdownMenuLabel className="col-span-2 px-1 pb-1 text-[10px] font-semibold uppercase tracking-[0.07em] text-[color:var(--t3)]">
          Step type
        </DropdownMenuLabel>
        {ADD_BLOCK_TYPES.map(({ type, label: blockLabel }) => (
          <DropdownMenuItem
            key={type}
            className="cursor-pointer rounded-lg px-3 py-2 text-[12px] font-medium"
            onSelect={() => onAdd(type)}
          >
            {blockLabel}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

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
      className="flex h-full min-h-0 w-[min(100%,420px)] shrink-0 flex-col border-l border-[color:var(--line)] bg-[color:var(--bg)]"
      aria-label="Hatch assistant"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[color:var(--line)] px-5 py-3.5">
        <div className="flex min-w-0 items-center gap-3">
          <div className={MODULE_EDITOR_ICON_WELL}>
            <Sparkles className="size-4 text-[color:var(--blue)]" />
          </div>
          <div className="min-w-0">
            <p className="text-[10px] font-semibold uppercase tracking-[0.07em] text-[color:var(--blue)]">Hatch Assist</p>
            <p className="text-[13px] font-semibold leading-tight text-[color:var(--t1)]">Module Editor</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
          aria-label="Close Hatch panel"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
        <ModuleAiChat courseId={courseId} moduleTitle={moduleTitle} embeddedInSidePanel />
      </div>
    </aside>
  );
}

interface AdminModuleViewProps {
  moduleId: string;
  courseId: string;
  initialBlockId?: string;
}

export function AdminModuleView({ moduleId, courseId, initialBlockId }: AdminModuleViewProps) {
  const {
    course,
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
  const [aiOpen, setAiOpen] = useState(false);
  const [showSaved, setShowSaved] = useState(false);
  const [adminView, setAdminView] = useState<'editor' | 'learner'>('editor');
  const [enrollOpen, setEnrollOpen] = useState(false);
  const [addBlockPending, setAddBlockPending] = useState<{ label: string } | null>(null);

  const courseDetailHref = libraryCourseDetailHref(courseId, { moduleId });

  const editorModule = useMemo(
    () => pickEditorModule(course?.modules, currentModule, moduleId),
    [course?.modules, currentModule, moduleId],
  );

  const debouncedTitle = useDebounce(title, 800);
  const debouncedDescription = useDebounce(description, 800);
  const hasSynced = useRef(false);
  const serverValues = useRef({ title: '', description: '' });
  const titleRef = useRef<HTMLTextAreaElement>(null);

  const [moduleLoadPhase, setModuleLoadPhase] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    if (!courseId || !course || course.id !== courseId) return;

    let cancelled = false;
    setModuleLoadPhase('loading');
    void (async () => {
      await fetchModule(moduleId, { force: true });
      if (cancelled) return;
      const mod = pickEditorModule(
        useHatchCourseStore.getState().course?.modules,
        useHatchCourseStore.getState().currentModule,
        moduleId,
      );
      setModuleLoadPhase(mod?.id === moduleId ? 'ready' : 'missing');
    })();
    return () => {
      cancelled = true;
    };
  }, [moduleId, courseId, course?.id, course?.updated_at, fetchModule]);

  useLayoutEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${Math.min(el.scrollHeight, 120)}px`;
  }, [title]);

  useEffect(() => {
    if (!editorModule) return;
    setTitle(editorModule.title);
    setDescription(editorModule.description ?? '');
    setStatus(editorModule.status);
    serverValues.current = {
      title: editorModule.title,
      description: editorModule.description ?? '',
    };
    hasSynced.current = true;
  }, [editorModule]);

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
    () => [...(editorModule?.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index),
    [editorModule?.content_blocks],
  );

  const activeBlock = useMemo(
    () => sortedBlocks.find((b) => b.id === editingBlockId) ?? null,
    [sortedBlocks, editingBlockId],
  );

  const appliedInitialBlock = useRef(false);

  useEffect(() => {
    appliedInitialBlock.current = false;
  }, [moduleId, initialBlockId]);

  useEffect(() => {
    if (sortedBlocks.length === 0) {
      setEditingBlockId(null);
      return;
    }
    if (
      initialBlockId &&
      !appliedInitialBlock.current &&
      sortedBlocks.some((b) => b.id === initialBlockId)
    ) {
      setEditingBlockId(initialBlockId);
      appliedInitialBlock.current = true;
      return;
    }
    if (!editingBlockId || !sortedBlocks.some((b) => b.id === editingBlockId)) {
      setEditingBlockId(sortedBlocks[0]!.id);
    }
  }, [moduleId, sortedBlocks, editingBlockId, initialBlockId]);

  const handleStatusToggle = async () => {
    const next = status === 'ready' ? 'draft' : 'ready';
    setStatus(next);
    await updateModule(courseId, moduleId, { status: next });
  };

  const handleAddBlock = useCallback(
    async (blockType: string, afterIndex: number) => {
      const label = ADD_BLOCK_TYPES.find((t) => t.type === blockType)?.label ?? blockType;
      setAddBlockPending({ label });
      try {
        const ok = await addContentBlock(moduleId, {
          block_type: blockType,
          order_index: afterIndex + 1,
          content: {},
        });
        if (ok) {
          const blocks = useHatchCourseStore.getState().currentModule?.content_blocks ?? [];
          const newest = [...blocks].sort((a, b) => b.order_index - a.order_index)[0];
          if (newest) setEditingBlockId(newest.id);
        }
      } finally {
        setAddBlockPending(null);
      }
    },
    [moduleId, addContentBlock],
  );

  const handleDeleteBlock = useCallback(
    async (blockId: string) => {
      await deleteContentBlock(moduleId, blockId);
      if (editingBlockId === blockId) setEditingBlockId(null);
    },
    [moduleId, deleteContentBlock, editingBlockId],
  );

  const handleRegenerate = useCallback(() => {
    void (async () => {
      const ok = await generateContent(courseId, moduleId);
      if (ok) {
        await fetchModule(moduleId, { force: true });
      }
    })();
  }, [courseId, moduleId, generateContent, fetchModule]);

  if (moduleLoadPhase === 'loading') {
    return (
      <div className="flex min-h-[min(480px,70dvh)] flex-1 flex-col bg-[color:var(--bg)]">
        <RouteMorphLoading label="Loading editor" variant="embedded" />
      </div>
    );
  }

  if (moduleLoadPhase === 'missing' || !editorModule) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 bg-[color:var(--bg)] px-6 py-16 text-center">
        <p className="max-w-md text-[16px] font-medium leading-snug text-[color:var(--t1)]">
          Module not in the loaded Hatch program
        </p>
        <p className="max-w-lg text-[14px] leading-relaxed text-[color:var(--t2)]">
          Open this module from{' '}
          <span className="font-medium text-[color:var(--t1)]">Library → Courses → your program</span>, then use{' '}
          <span className="font-medium text-[color:var(--t1)]">Edit</span> next to the module.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/library?tab=courses"
            className={cn(MODULE_EDITOR_OUTLINE_BTN, 'px-4 py-2.5 text-[13px] font-semibold')}
          >
            Back to library
          </Link>
          <button
            type="button"
            className={MODULE_EDITOR_OUTLINE_BTN}
            onClick={() => {
              setModuleLoadPhase('loading');
              void (async () => {
                await fetchModule(moduleId, { force: true });
                const mod = pickEditorModule(
                  useHatchCourseStore.getState().course?.modules,
                  useHatchCourseStore.getState().currentModule,
                  moduleId,
                );
                setModuleLoadPhase(mod?.id === moduleId ? 'ready' : 'missing');
              })();
            }}
          >
            Retry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)] [font-family:var(--font-inter),system-ui,sans-serif]">
      {/* Add-block pending overlay */}
      {addBlockPending && (
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center bg-[color:var(--bg)]/80 backdrop-blur-sm"
          role="alertdialog"
          aria-busy="true"
          aria-live="polite"
          aria-labelledby="add-block-progress-title"
        >
          <div className="mx-4 flex w-full max-w-sm flex-col items-center rounded-[16px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-8 text-center shadow-[0_20px_60px_rgba(0,0,0,0.35)]">
            <div className="flex justify-center" aria-hidden>
              <UniqueLoading variant="morph" size="md" />
            </div>
            <p id="add-block-progress-title" className="mt-5 text-[15px] font-semibold text-[color:var(--t1)]">
              Adding block
            </p>
            <p className="mt-2 text-[13px] text-[color:var(--t2)]">
              Creating <span className="font-medium text-[color:var(--t1)]">{addBlockPending.label}</span>…
            </p>
            <p className="mt-3 text-[12px] leading-relaxed text-[color:var(--t3)]">
              Saving with starter content from the curriculum catalog.
            </p>
          </div>
        </div>
      )}

      {/* Top bar */}
      <header className="z-40 shrink-0 border-b border-[color:var(--line)] bg-[color:var(--bg)]/95 backdrop-blur-sm">
        <div className="flex flex-wrap items-center gap-2 px-7 py-2.5">
          <Link
            href={courseDetailHref}
            className="inline-flex items-center gap-1.5 text-[12px] font-medium text-[color:var(--t3)] transition-colors duration-150 hover:text-[color:var(--t1)]"
          >
            <ArrowLeft className="size-3.5" aria-hidden />
            {course?.title?.trim() || 'Course'}
          </Link>
          {title && (
            <span className="hidden max-w-[260px] truncate text-[12px] text-[color:var(--t3)] before:mr-2 before:content-['/'] sm:block">
              {title}
            </span>
          )}

          <div className="ml-auto flex flex-wrap items-center gap-2">
            {saving ? (
              <span className="flex items-center gap-1 text-[11px] text-[color:var(--t3)]">
                <Loader2 className="size-3 animate-spin text-[color:var(--blue)]" aria-hidden />
                Saving…
              </span>
            ) : showSaved ? (
              <span className="flex items-center gap-1 text-[11px] text-[color:var(--blue)]">
                <Check className="size-3" aria-hidden />
                Saved
              </span>
            ) : null}

            <div className="inline-flex rounded-lg border border-[color:var(--line2)] bg-[color:var(--s2)] p-0.5">
              <button
                type="button"
                onClick={() => setAdminView('editor')}
                className={cn(
                  'rounded-md px-3 py-1 text-[12px] font-semibold transition-colors duration-150',
                  adminView === 'editor'
                    ? 'bg-[color:var(--s4)] text-[color:var(--t1)] shadow-sm'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                Edit
              </button>
              <button
                type="button"
                onClick={() => {
                  setAdminView('learner');
                  setEditingBlockId(null);
                }}
                className={cn(
                  'rounded-md px-3 py-1 text-[12px] font-semibold transition-colors duration-150',
                  adminView === 'learner'
                    ? 'bg-[color:var(--s4)] text-[color:var(--t1)] shadow-sm'
                    : 'text-[color:var(--t2)] hover:text-[color:var(--t1)]',
                )}
              >
                Preview
              </button>
            </div>

            <button type="button" onClick={() => setEnrollOpen(true)} className={MODULE_EDITOR_OUTLINE_BTN}>
              <Users className="size-3.5" aria-hidden />
              Assign
            </button>

            <button
              type="button"
              onClick={handleStatusToggle}
              className={cn(
                'inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold transition-colors duration-150',
                status === 'ready'
                  ? 'border border-[color:var(--gb)] bg-[color:var(--gt)] text-[color:var(--g)] hover:brightness-110'
                  : 'border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:border-[color:var(--gb)] hover:bg-[color:var(--gt)] hover:text-[color:var(--g)]',
              )}
            >
              {status === 'ready' ? (
                <>
                  <Check className="size-3" aria-hidden />
                  Ready
                </>
              ) : (
                'Mark ready'
              )}
            </button>

            <button
              type="button"
              onClick={() => setAiOpen((o) => !o)}
              aria-label="Toggle Hatch assistant"
              aria-pressed={aiOpen}
              className={cn(
                'inline-flex size-8 items-center justify-center rounded-lg border transition-colors duration-150',
                aiOpen
                  ? 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]'
                  : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:border-[color:var(--bb)] hover:bg-[color:var(--bt)] hover:text-[color:var(--blue)]',
              )}
            >
              <Sparkles className="size-4" aria-hidden />
            </button>
          </div>
        </div>
      </header>

      {/* Body */}
      <div className="flex min-h-0 flex-1 overflow-hidden">
        {/* Main content */}
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {adminView === 'learner' ? (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-6">
              <AdminModuleLearnerView
                moduleId={moduleId}
                courseId={courseId}
                embedded
                onExitLearnerView={() => setAdminView('editor')}
              />
            </div>
          ) : (
            <div className="flex min-h-0 flex-1 flex-col overflow-hidden">
              {/* Module info card — fixed, non-scrolling */}
              <div className="shrink-0 bg-[color:var(--bg)] px-7 pb-3 pt-4">
                <div className="rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] p-5 shadow-[0_2px_10px_rgba(0,0,0,0.18)]">
                  <p className="mb-1.5 text-[10px] font-semibold uppercase tracking-[0.07em] text-[color:var(--blue)]">
                    Module
                  </p>
                  <textarea
                    ref={titleRef}
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                    placeholder="Module title"
                    rows={1}
                    className="w-full resize-none bg-transparent text-[20px] font-bold leading-[1.15] tracking-[-0.02em] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
                  />
                  <textarea
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    placeholder="What reps learn in this module…"
                    rows={2}
                    className="mt-2.5 w-full resize-none rounded-[8px] border border-[color:var(--line2)] bg-[color:var(--s3)] px-3 py-2 text-[12px] leading-snug text-[color:var(--t2)] outline-none placeholder:text-[color:var(--t3)] focus:border-[color:var(--bb)] focus:text-[color:var(--t1)] focus:ring-1 focus:ring-[color:var(--bb)]"
                  />
                </div>
              </div>

              {sortedBlocks.length === 0 ? (
                /* Empty state */
                <div className="flex min-h-0 flex-1 flex-col items-center justify-center px-7 py-16 text-center">
                  <div className="mx-auto mb-4 flex size-12 items-center justify-center rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)]">
                    <Sparkles className="size-5 text-[color:var(--blue)]" aria-hidden />
                  </div>
                  <p className="text-[15px] font-semibold text-[color:var(--t1)]">No steps yet</p>
                  <p className="mt-1 max-w-sm text-[13px] leading-relaxed text-[color:var(--t2)]">
                    Generate a full lesson flow from your course DNA, or add steps manually.
                  </p>
                  <div className="mt-6 flex flex-col items-center gap-3 sm:flex-row sm:justify-center">
                    <button
                      type="button"
                      onClick={handleRegenerate}
                      disabled={generatingContent}
                      className={cn(
                        'inline-flex h-10 items-center justify-center gap-2 rounded-lg px-5 text-[13px] font-semibold text-white transition-colors',
                        'bg-[color:var(--blue)] hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-50',
                      )}
                    >
                      <Sparkles
                        className={cn('size-4', generatingContent && 'animate-pulse')}
                        aria-hidden
                      />
                      {generatingContent ? 'Generating…' : 'Generate with AI'}
                    </button>
                    <AddBlockDropdown onAdd={(type) => handleAddBlock(type, -1)} label="+ Add manually" />
                  </div>
                </div>
              ) : (
                /* Split pane: step nav (left) + editor (right) */
                <div className="flex min-h-0 flex-1 gap-4 overflow-hidden px-7 py-3 pb-4">
                  {/* Left sidebar — step nav */}
                  <aside className="flex w-[250px] shrink-0 flex-col overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_2px_10px_rgba(0,0,0,0.18)]">
                    {/* Sidebar header: label + add button */}
                    <div className="flex shrink-0 items-center justify-between gap-2 border-b border-[color:var(--line)] px-3 py-2.5">
                      <div>
                        <p className="text-[10px] font-semibold uppercase tracking-[0.06em] text-[color:var(--t3)]">
                          Course content
                        </p>
                        <p className="mt-0.5 text-[11px] text-[color:var(--t2)]">
                          {sortedBlocks.length} {sortedBlocks.length === 1 ? 'step' : 'steps'}
                        </p>
                      </div>
                      <AddBlockDropdown onAdd={(type) => handleAddBlock(type, sortedBlocks.length - 1)} />
                    </div>

                    {/* Step list — scrollable */}
                    <nav className="flex-1 overflow-y-auto p-1.5 sn-scrollbar-none" aria-label="Module steps">
                      {sortedBlocks.map((block, index) => (
                        <AdminBlockWrapper
                          key={block.id}
                          stepIndex={index + 1}
                          blockType={block.block_type}
                          content={block.content}
                          isActive={editingBlockId === block.id}
                          onSelect={() => setEditingBlockId(block.id)}
                          onDelete={() => void handleDeleteBlock(block.id)}
                        />
                      ))}
                    </nav>

                    {/* Sidebar footer: regenerate */}
                    <div className="shrink-0 border-t border-[color:var(--line)] px-2.5 py-2.5">
                      <button
                        type="button"
                        onClick={handleRegenerate}
                        disabled={generatingContent}
                        className={cn(
                          MODULE_EDITOR_OUTLINE_BTN,
                          'w-full justify-center disabled:cursor-not-allowed disabled:opacity-40',
                        )}
                      >
                        <RefreshCw
                          className={cn('size-3.5', generatingContent && 'animate-spin')}
                          aria-hidden
                        />
                        Regenerate
                      </button>
                    </div>
                  </aside>

                  {/* Right panel — step editor */}
                  <section className="flex min-w-0 flex-1 flex-col overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s2)] shadow-[0_2px_10px_rgba(0,0,0,0.18)]">
                    {activeBlock ? (
                      <>
                        {/* Editor header */}
                        <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[color:var(--line)] px-5 py-3">
                          <div className="flex min-w-0 items-center gap-2.5">
                            <span
                              className="flex size-6 shrink-0 items-center justify-center rounded-lg text-[11px] font-bold tabular-nums bg-[color:var(--blue)] text-white shadow-[0_1px_4px_rgba(79,142,247,0.4)]"
                            >
                              {sortedBlocks.findIndex((b) => b.id === activeBlock.id) + 1}
                            </span>
                            <p className="truncate text-[14px] font-semibold leading-tight text-[color:var(--t1)]">
                              {blockLabel(activeBlock.block_type)}
                            </p>
                          </div>
                          <button
                            type="button"
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[color:var(--bb)] bg-[color:var(--bt)] px-3 py-1.5 text-[12px] font-medium text-[color:var(--blue)] transition-colors hover:brightness-110"
                            onClick={() => {
                              const prompt = `Edit the '${activeBlock.block_type}' block in module '${editorModule?.title ?? ''}'. Improve clarity while keeping structure.`;
                              window.dispatchEvent(
                                new CustomEvent('hatch-ai-draft', { detail: { text: prompt } }),
                              );
                              setAiOpen(true);
                            }}
                          >
                            <Sparkles className="size-3.5" aria-hidden />
                            Hatch help
                          </button>
                        </div>

                        {/* Content block editor — scrollable */}
                        <div className="flex-1 overflow-y-auto px-5 py-5 sn-scrollbar-none">
                          <ContentBlockEditor
                            block={activeBlock}
                            moduleId={moduleId}
                            courseId={courseId}
                          />
                        </div>
                      </>
                    ) : (
                      <div className="flex min-h-full flex-col items-center justify-center px-6 py-12 text-center">
                        <p className="text-[15px] font-semibold text-[color:var(--t1)]">Select a step</p>
                        <p className="mt-1.5 max-w-xs text-[13px] leading-snug text-[color:var(--t2)]">
                          Choose a step on the left to edit its content.
                        </p>
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}
        </div>

        {/* AI side panel */}
        {aiOpen && (
          <AISidePanel
            courseId={courseId}
            moduleTitle={editorModule.title}
            onClose={() => setAiOpen(false)}
          />
        )}
      </div>

      {enrollOpen ? (
        <HatchCourseEnrollModal
          courseId={courseId}
          courseTitle={course?.title ?? editorModule.title}
          onClose={() => setEnrollOpen(false)}
          onEnrolled={() => window.dispatchEvent(new CustomEvent('hatch-enrollments-changed'))}
        />
      ) : null}
    </div>
  );
}
