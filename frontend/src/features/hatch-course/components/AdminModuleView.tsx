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
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { cn } from '@/lib/utils';
import { WORKSPACE_CARD_CLASS } from '@/components/hatch/hatchUiTokens';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { AdminBlockWrapper } from './AdminBlockWrapper';
import { ContentBlockEditor } from './ContentBlockEditor';
import { blockLabel } from './moduleStepLabels';
import { ModuleAiChat } from './ModuleAiChat';
import { AdminModuleLearnerView } from './AdminModuleLearnerView';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import UniqueLoading from '@/components/ui/morph-loading';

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

/** Module editor chrome — use app blue tokens, not shadcn `primary` (reads teal/off in dark). */
const MODULE_EDITOR_ICON_WELL =
  'flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-[color:var(--bt)] ring-1 ring-[color:var(--bb)]';
/** Softer than `Button` outline (`dark:border-input` hairline). */
const MODULE_EDITOR_OUTLINE_BTN =
  'rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/40 text-[color:var(--t1)] shadow-none hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)] dark:bg-[color:var(--s3)]/50';

// ─── Add Block Dropdown ───────────────────────────────────────────────────────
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
        <Button type="button" variant="outline" size="sm" className={cn(MODULE_EDITOR_OUTLINE_BTN, 'gap-2')}>
          <Plus className="h-4 w-4" />
          {label}
          <ChevronDown className="h-3.5 w-3.5 opacity-60" />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent
        side="bottom"
        align="start"
        sideOffset={8}
        collisionPadding={16}
        className={cn(
          'z-[500] w-[min(360px,calc(100vw-1.5rem))]',
          'grid grid-cols-2 gap-1 border-[color:var(--line)] bg-[color:var(--s3)] p-2 text-[color:var(--t1)] shadow-lg',
          'max-h-[min(420px,70vh)] overflow-y-auto rounded-xl sn-scrollbar-none',
        )}
      >
        <DropdownMenuLabel className="col-span-2 px-1 pb-1 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
          Step type
        </DropdownMenuLabel>
        {ADD_BLOCK_TYPES.map(({ type, label: blockLabel }) => (
          <DropdownMenuItem
            key={type}
            className="cursor-pointer rounded-lg px-3 py-2 text-xs font-medium"
            onSelect={() => onAdd(type)}
          >
            {blockLabel}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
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
      className="flex h-full min-h-0 w-[min(100%,420px)] shrink-0 flex-col border-l border-[color:var(--line)] bg-[color:var(--bg)]"
      aria-label="AI assistant"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[color:var(--line)] px-5 py-4">
        <div className="flex min-w-0 items-center gap-3">
          <div className={MODULE_EDITOR_ICON_WELL}>
            <Sparkles className="h-5 w-5 text-[color:var(--blue)]" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-semibold text-[color:var(--t1)]">AI Assistant</p>
            <p className="text-xs text-[color:var(--t2)]">Edit this module with AI</p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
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
  /** While POST /blocks runs — show overlay (store also syncs currentModule on success). */
  const [addBlockPending, setAddBlockPending] = useState<{ label: string } | null>(null);

  const courseDetailHref = `/library/courses/${encodeURIComponent(courseId)}`;

  const debouncedTitle = useDebounce(title, 800);
  const debouncedDescription = useDebounce(description, 800);
  const hasSynced = useRef(false);
  const serverValues = useRef({ title: '', description: '' });
  const titleRef = useRef<HTMLTextAreaElement>(null);

  const [moduleLoadPhase, setModuleLoadPhase] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    let cancelled = false;
    setModuleLoadPhase('loading');
    void (async () => {
      await fetchModule(moduleId);
      if (cancelled) return;
      const mod = useHatchCourseStore.getState().currentModule;
      setModuleLoadPhase(mod?.id === moduleId ? 'ready' : 'missing');
    })();
    return () => {
      cancelled = true;
    };
  }, [moduleId, courseId, fetchModule]);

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

  const activeBlock = useMemo(
    () => sortedBlocks.find((b) => b.id === editingBlockId) ?? null,
    [sortedBlocks, editingBlockId],
  );

  useEffect(() => {
    if (sortedBlocks.length === 0) {
      setEditingBlockId(null);
      return;
    }
    if (!editingBlockId || !sortedBlocks.some((b) => b.id === editingBlockId)) {
      setEditingBlockId(sortedBlocks[0]!.id);
    }
  }, [moduleId, sortedBlocks, editingBlockId]);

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
    void generateContent(courseId, moduleId);
  }, [courseId, moduleId, generateContent]);

  if (moduleLoadPhase === 'loading') {
    return (
      <div className="flex min-h-[min(480px,70dvh)] flex-1 flex-col bg-[color:var(--bg)]">
        <RouteMorphLoading label="Loading editor" variant="embedded" />
      </div>
    );
  }

  if (moduleLoadPhase === 'missing' || !currentModule) {
    return (
      <div className="flex min-h-0 flex-1 flex-col items-center justify-center gap-4 bg-[color:var(--bg)] px-6 py-16 text-center">
        <p className="max-w-md text-[16px] font-medium leading-snug text-[color:var(--t1)]">Module not in the loaded Hatch program</p>
        <p className="max-w-lg text-[14px] leading-relaxed text-[color:var(--t2)]">
          Open this module from <span className="font-medium text-[color:var(--t1)]">Library → Courses → your program</span>, then use{' '}
          <span className="font-medium text-[color:var(--t1)]">Edit</span> next to the module. That loads the correct course. If you used an old bookmark, the draft/active program in your workspace may not include this module.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/library?tab=courses"
            className={cn(
              MODULE_EDITOR_OUTLINE_BTN,
              'inline-flex px-4 py-2.5 text-[13px] font-semibold hover:text-[color:var(--t1)]'
            )}
          >
            Back to library
          </Link>
          <Button
            type="button"
            variant="outline"
            className={cn(MODULE_EDITOR_OUTLINE_BTN)}
            onClick={() => {
              setModuleLoadPhase('loading');
              void (async () => {
                await fetchModule(moduleId);
                const mod = useHatchCourseStore.getState().currentModule;
                setModuleLoadPhase(mod?.id === moduleId ? 'ready' : 'missing');
              })();
            }}
          >
            Retry
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)]">
      {addBlockPending && (
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center bg-[color:var(--bg)]/90 backdrop-blur-sm"
          role="alertdialog"
          aria-busy="true"
          aria-live="polite"
          aria-labelledby="add-block-progress-title"
        >
          <div className={cn(WORKSPACE_CARD_CLASS, 'mx-4 flex w-full max-w-sm flex-col items-center rounded-2xl p-8 text-center shadow-lg dark:shadow-[0_20px_50px_-20px_rgba(0,0,0,0.65)]')}>
            <div className="flex justify-center" aria-hidden>
              <UniqueLoading variant="morph" size="md" />
            </div>
            <p
              id="add-block-progress-title"
              className="mt-5 text-base font-semibold text-[color:var(--t1)]"
            >
              Adding block
            </p>
            <p className="mt-2 text-sm text-[color:var(--t2)]">
              Creating <span className="font-medium text-[color:var(--t1)]">{addBlockPending.label}</span>…
            </p>
            <p className="mt-4 text-xs text-[color:var(--t2)]">
              Saving the block with starter content from the curriculum catalog. You can edit or use AI regen
              afterward.
            </p>
          </div>
        </div>
      )}
      <header className="sticky top-0 z-40 shrink-0 border-b border-[color:var(--line)] bg-[color:var(--bg)]">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-6">
          <Link
            href={courseDetailHref}
            className="inline-flex items-center gap-1 text-[13px] font-medium text-[color:var(--blue)] hover:underline"
          >
            <ArrowLeft className="h-4 w-4" />
            Course
          </Link>
          <div className="ml-auto flex flex-wrap items-center gap-2">
            {saving ? (
              <span className="flex items-center gap-1 text-[11px] text-[color:var(--t2)]">
                <Loader2 className="size-3 animate-spin text-[color:var(--blue)]" />
                Saving
              </span>
            ) : showSaved ? (
              <span className="flex items-center gap-1 text-[11px] text-[color:var(--blue)]">
                <Check className="size-3" />
                Saved
              </span>
            ) : null}
            <div className="inline-flex rounded-lg border border-[color:var(--line)] p-0.5">
              <button
                type="button"
                onClick={() => setAdminView('editor')}
                className={cn(
                  'rounded-md px-2.5 py-1 text-[12px] font-semibold',
                  adminView === 'editor' ? 'bg-[color:var(--s3)] text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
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
                  'rounded-md px-2.5 py-1 text-[12px] font-semibold',
                  adminView === 'learner' ? 'bg-[color:var(--s3)] text-[color:var(--t1)]' : 'text-[color:var(--t2)]',
                )}
              >
                Preview
              </button>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => setEnrollOpen(true)} className={cn('h-8 gap-1', MODULE_EDITOR_OUTLINE_BTN)}>
              <Users className="h-3.5 w-3.5" />
              Assign
            </Button>
            <Button
              type="button"
              variant={status === 'ready' ? 'success' : 'outline'}
              size="sm"
              onClick={handleStatusToggle}
              className={cn('h-8', status !== 'ready' && MODULE_EDITOR_OUTLINE_BTN)}
            >
              {status === 'ready' ? 'Ready' : 'Mark ready'}
            </Button>
            <Button type="button" variant="ghost" size="sm" onClick={() => setAiOpen((o) => !o)} className="h-8 w-8 p-0" aria-label="AI">
              <Sparkles className="h-4 w-4 text-[color:var(--blue)]" />
            </Button>
          </div>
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
              : 'sn-scrollbar-none overflow-y-auto bg-[color:var(--s1)]/20'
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
            <div className="mx-auto flex h-full max-w-6xl flex-col px-4 py-5 pb-8 sm:px-6">
              <textarea
                ref={titleRef}
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Module title"
                rows={1}
                className="w-full resize-none bg-transparent text-xl font-bold text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] sm:text-2xl"
              />
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="What reps learn in this module…"
                rows={2}
                className="mt-2 w-full resize-y rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2 text-[14px] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] focus:border-[color:var(--bb)]"
              />

              <div className="mt-5 flex flex-wrap items-center justify-between gap-2">
                <p className="text-[12px] text-[color:var(--t2)]">
                  {sortedBlocks.length} steps · auto-save on
                </p>
                <div className="flex gap-2">
                  <AddBlockDropdown onAdd={(type) => handleAddBlock(type, -1)} />
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleRegenerate}
                    disabled={generatingContent || sortedBlocks.length === 0}
                    className={cn('h-8 gap-1', MODULE_EDITOR_OUTLINE_BTN)}
                  >
                    <RefreshCw className={cn('h-3.5 w-3.5', generatingContent && 'animate-spin')} />
                    Regenerate
                  </Button>
                </div>
              </div>

              {sortedBlocks.length === 0 ? (
                <div className="mt-10 flex flex-col items-center justify-center rounded-xl border border-dashed border-[color:var(--line)] py-16 text-center">
                  <p className="text-[15px] font-medium text-[color:var(--t1)]">No steps yet</p>
                  <p className="mt-1 text-[13px] text-[color:var(--t2)]">Add your first lesson, quiz, or certification.</p>
                  <div className="mt-4">
                    <AddBlockDropdown onAdd={(type) => handleAddBlock(type, -1)} label="Add first step" />
                  </div>
                </div>
              ) : (
                <div className="mt-4 flex min-h-0 flex-1 flex-col gap-4 lg:flex-row lg:gap-6">
                  <aside className="lg:w-64 lg:shrink-0">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Steps</p>
                    <nav className="flex max-h-[min(420px,50vh)] flex-col gap-0.5 overflow-y-auto rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] p-1.5 sn-scrollbar-none lg:max-h-[calc(100dvh-280px)]">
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
                  </aside>

                  <section className="min-w-0 flex-1 rounded-xl border border-[color:var(--line)] bg-[color:var(--s1)]">
                    {activeBlock ? (
                      <>
                        <div className="flex items-center justify-between border-b border-[color:var(--line)] px-4 py-3">
                          <div>
                            <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">Editing</p>
                            <p className="text-[15px] font-semibold text-[color:var(--t1)]">{blockLabel(activeBlock.block_type)}</p>
                          </div>
                          <button
                            type="button"
                            className="text-[12px] font-medium text-[color:var(--blue)] hover:underline"
                            onClick={() => {
                              const prompt = `Edit the '${activeBlock.block_type}' block in module '${currentModule?.title ?? ''}'. Improve clarity while keeping structure.`;
                              window.dispatchEvent(new CustomEvent('hatch-ai-draft', { detail: { text: prompt } }));
                              setAiOpen(true);
                            }}
                          >
                            <Sparkles className="mr-1 inline size-3.5" />
                            AI help
                          </button>
                        </div>
                        <div className="sn-scrollbar-none max-h-[min(640px,calc(100dvh-240px))] overflow-y-auto p-4">
                          <ContentBlockEditor block={activeBlock} moduleId={moduleId} courseId={courseId} />
                        </div>
                      </>
                    ) : (
                      <div className="flex min-h-[280px] flex-col items-center justify-center px-6 py-12 text-center">
                        <p className="text-[15px] font-medium text-[color:var(--t1)]">Select a step</p>
                        <p className="mt-1 max-w-xs text-[13px] text-[color:var(--t2)]">
                          Choose a step on the left to edit. Use Preview in the header to see the learner experience.
                        </p>
                      </div>
                    )}
                  </section>
                </div>
              )}
            </div>
          )}
        </main>

        {/* AI panel */}
        {aiOpen && (
          <AISidePanel courseId={courseId} moduleTitle={currentModule.title} onClose={() => setAiOpen(false)} />
        )}
      </div>

      {enrollOpen ? (
        <HatchCourseEnrollModal
          courseId={courseId}
          courseTitle={course?.title ?? currentModule.title}
          onClose={() => setEnrollOpen(false)}
          onEnrolled={() => window.dispatchEvent(new CustomEvent('hatch-enrollments-changed'))}
        />
      ) : null}
    </div>
  );
}