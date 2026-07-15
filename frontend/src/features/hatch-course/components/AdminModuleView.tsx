'use client';

import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  MoreHorizontal,
  RefreshCw,
  Sparkles,
  Type,
  X,
} from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { cn } from '@/lib/utils';
import { libraryCourseDetailHref } from '@/lib/library/moduleEditorHref';
import { pickEditorModule } from '@/lib/hatch/pickEditorModule';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { ContentBlockEditor } from './ContentBlockEditor';
import { EditorStyleNotepad } from './EditorStyleNotepad';
import { LiveLessonPreview } from './LiveLessonPreview';
import { blockLabel } from './moduleStepLabels';
import {
  editorOutlineBtnClass,
  editorPrimaryBtnClass,
  moduleEditorDetailPanelClass,
  moduleEditorLessonCardWidth,
} from './adminEditorStyles';
import { ModuleAiChat } from './ModuleAiChat';
import { AddStepMenu, ModuleEditorStepsSidebar } from './ModuleEditorStepsSidebar';
import { ModuleEditorStepHeader } from './ModuleEditorStepHeader';
import { MODULE_EDITOR_ADD_STEP_TYPES, stepDisplayTitle } from './moduleEditorStepTypes';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import UniqueLoading from '@/components/ui/morph-loading';

const MODULE_EDITOR_OUTLINE_BTN = editorOutlineBtnClass;

function addStepTypeLabel(blockType: string): string {
  return MODULE_EDITOR_ADD_STEP_TYPES.find((t) => t.type === blockType)?.label ?? blockLabel(blockType);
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
      className="flex h-full min-h-0 w-[min(100%,300px)] shrink-0 flex-col border-l border-[color:var(--line)] bg-[color:var(--s1)]"
      aria-label="Hatch assistant"
    >
      <div className="flex h-11 shrink-0 items-center justify-between gap-2 px-3">
        <p className="text-[13px] font-medium text-[color:var(--t1)]">Ask Hatch</p>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-7 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
          aria-label="Close assistant"
        >
          <X className="size-3.5" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden border-t border-[color:var(--line)]">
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
  /** Google Docs–style notepad — off until the user focuses the editor. */
  const [styleOpen, setStyleOpen] = useState(false);
  const [draftContent, setDraftContent] = useState<Record<string, unknown> | null>(null);
  const [showSaved, setShowSaved] = useState(false);
  const [saveToast, setSaveToast] = useState<string | null>(null);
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
  const titleRef = useRef<HTMLInputElement>(null);

  const [moduleLoadPhase, setModuleLoadPhase] = useState<'loading' | 'ready' | 'missing'>('loading');

  useEffect(() => {
    if (!courseId || course?.id !== courseId) return;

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
  }, [moduleId, courseId, course?.id, fetchModule]);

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

  const activeIndex = useMemo(
    () => sortedBlocks.findIndex((b) => b.id === editingBlockId),
    [sortedBlocks, editingBlockId],
  );
  const prevLesson = activeIndex > 0 ? sortedBlocks[activeIndex - 1]! : null;
  const nextLesson =
    activeIndex >= 0 && activeIndex < sortedBlocks.length - 1
      ? sortedBlocks[activeIndex + 1]!
      : null;

  const goToLesson = useCallback((blockId: string) => {
    setEditingBlockId(blockId);
  }, []);

  const appliedInitialBlock = useRef(false);

  useEffect(() => {
    appliedInitialBlock.current = false;
  }, [moduleId, initialBlockId]);

  useEffect(() => {
    setDraftContent(null);
    setStyleOpen(false);
  }, [editingBlockId]);

  const handleDraftChange = useCallback((content: Record<string, unknown>) => {
    setDraftContent(content);
  }, []);

  const handleSaved = useCallback((ok: boolean) => {
    setSaveToast(ok ? 'Lesson saved successfully.' : 'Could not save. Try again.');
    window.setTimeout(() => setSaveToast(null), 4000);
  }, []);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && aiOpen) {
        e.preventDefault();
        setAiOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [aiOpen]);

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
      const label = addStepTypeLabel(blockType);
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
      const block = sortedBlocks.find((b) => b.id === blockId);
      const label = block
        ? stepDisplayTitle(block.content, block.block_type)
        : 'this lesson';
      if (!window.confirm(`Delete “${label}”? This can’t be undone.`)) return;
      const ok = await deleteContentBlock(moduleId, blockId);
      if (!ok) return;
      const remaining = (useHatchCourseStore.getState().currentModule?.content_blocks ?? [])
        .slice()
        .sort((a, b) => a.order_index - b.order_index);
      setEditingBlockId(remaining[0]?.id ?? null);
    },
    [sortedBlocks, moduleId, deleteContentBlock],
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
    <div className="flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)]">
      {addBlockPending && (
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center bg-[color:var(--bg)]/90"
          role="alertdialog"
          aria-busy="true"
          aria-live="polite"
          aria-labelledby="add-block-progress-title"
        >
          <div className="mx-4 flex w-full max-w-sm flex-col items-center rounded-2xl bg-[color:var(--s1)] p-8 text-center shadow-[0_12px_40px_-16px_rgba(16,24,40,0.2)] ring-1 ring-[color:var(--line)]">
            <UniqueLoading variant="morph" size="md" />
            <p id="add-block-progress-title" className="mt-4 text-[15px] font-semibold text-[color:var(--t1)]">
              Adding lesson…
            </p>
            <p className="mt-1 text-[13px] text-[color:var(--t2)]">{addBlockPending.label}</p>
          </div>
        </div>
      )}

      <header className="flex h-14 shrink-0 items-center gap-3 border-b border-[color:var(--line)] bg-[color:var(--s1)] px-4">
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[color:var(--t3)]">
              Editing module
            </p>
            <span
              className={cn(
                'inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-medium',
                status === 'ready'
                  ? 'bg-[color:var(--gt)] text-[color:var(--g)]'
                  : 'bg-[color:var(--s3)] text-[color:var(--t2)]',
              )}
            >
              {status === 'ready' ? 'Ready' : 'Draft'}
            </span>
          </div>
          <input
            ref={titleRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Untitled module"
            className="w-full max-w-xl truncate bg-transparent text-[15px] font-semibold tracking-[-0.01em] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
            aria-label="Module title"
          />
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          {(saving || showSaved) && (
            <span className="hidden text-[12px] text-[color:var(--t3)] sm:inline">
              {saving ? 'Saving…' : 'Saved'}
            </span>
          )}

          <button
            type="button"
            onClick={() => {
              if (
                !window.confirm(
                  'Regenerate this module from Company DNA? Existing lesson content may be replaced.',
                )
              ) {
                return
              }
              handleRegenerate()
            }}
            disabled={generatingContent}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[13px] font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)] disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={cn('size-3.5', generatingContent && 'animate-spin')} aria-hidden />
            <span className="hidden sm:inline">
              {generatingContent ? 'Regenerating…' : 'Regenerate'}
            </span>
          </button>

          <button
            type="button"
            onClick={() => setAiOpen((o) => !o)}
            aria-pressed={aiOpen}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-colors',
              aiOpen
                ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
            )}
          >
            <Sparkles className="size-3.5" aria-hidden />
            <span className="hidden sm:inline">Ask Hatch</span>
          </button>

          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="inline-flex size-9 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                aria-label="More actions"
              >
                <MoreHorizontal className="size-4" aria-hidden />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="z-[500] w-44 rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] p-1 shadow-lg"
            >
              <DropdownMenuItem
                className="cursor-pointer rounded-md px-2.5 py-2 text-[13px]"
                onSelect={() => void handleStatusToggle()}
              >
                {status === 'ready' ? 'Mark as draft' : 'Mark as ready'}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>

          <Link
            href={courseDetailHref}
            className="inline-flex size-9 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            aria-label="Close editor"
            title="Close editor"
          >
            <X className="size-5" aria-hidden />
          </Link>
        </div>
      </header>

      {saveToast ? (
        <p
          className={cn(
            'shrink-0 px-4 py-2.5 text-[13px] font-medium',
            saveToast.toLowerCase().includes('could not')
              ? 'bg-[color:var(--rt)] text-[color:var(--r)]'
              : 'bg-[color:var(--gt)] text-[color:var(--g)]',
          )}
          role="status"
        >
          {saveToast}
        </p>
      ) : null}

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {sortedBlocks.length === 0 ? (
            <div className="flex min-h-0 flex-1 flex-col items-center justify-center overflow-y-auto px-6 py-16 text-center">
              <div className={cn('w-full max-w-lg px-10 py-16', moduleEditorDetailPanelClass)}>
                <p className="text-[26px] font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
                  No lessons yet
                </p>
                <p className="mx-auto mt-3 max-w-sm text-[15px] leading-relaxed text-[color:var(--t2)]">
                  Generate content from your course DNA, or add a lesson and start writing.
                </p>
                <div className="mt-8 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    onClick={handleRegenerate}
                    disabled={generatingContent}
                    className={editorPrimaryBtnClass}
                  >
                    {generatingContent ? (
                      <Loader2 className="size-3.5 animate-spin" aria-hidden />
                    ) : null}
                    {generatingContent ? 'Generating…' : 'Generate content'}
                  </button>
                  <AddStepMenu onAdd={(type) => handleAddBlock(type, -1)} />
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
              <div className="flex min-h-0 w-full flex-1 overflow-hidden">
                <ModuleEditorStepsSidebar
                  steps={sortedBlocks}
                  activeStepId={editingBlockId}
                  onSelect={goToLesson}
                  onAdd={(type) => handleAddBlock(type, sortedBlocks.length - 1)}
                  onDeleteRequest={(id) => void handleDeleteBlock(id)}
                  className="hidden lg:flex"
                />

                <section
                  className="flex h-full min-h-0 min-w-0 flex-1 flex-col bg-[color:var(--s1)]"
                  aria-label="Lesson editor"
                >
                  {activeBlock ? (
                    <>
                      <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-6">
                        <ModuleEditorStepHeader
                          blockType={activeBlock.block_type}
                          title={stepDisplayTitle(activeBlock.content, activeBlock.block_type)}
                          stepIndex={activeIndex + 1}
                          totalSteps={sortedBlocks.length}
                        />
                        <button
                          type="button"
                          onClick={() => setStyleOpen((o) => !o)}
                          aria-pressed={styleOpen}
                          title="Format text"
                          className={cn(
                            'inline-flex size-8 items-center justify-center rounded-md transition-colors',
                            styleOpen
                              ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                              : 'text-[color:var(--t3)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
                          )}
                        >
                          <Type className="size-3.5" aria-hidden />
                        </button>
                      </div>
                      <EditorStyleNotepad open={styleOpen} onClose={() => setStyleOpen(false)} />
                      <div
                        className={cn(
                          'sn-v3-scrollbar h-0 min-h-0 flex-1 overflow-y-auto overflow-x-hidden',
                          'overscroll-y-auto px-6 pb-8 pt-2 sm:px-8',
                          'touch-pan-y',
                        )}
                      >
                        <div
                          className={cn(
                            moduleEditorLessonCardWidth,
                            'p-1 sm:p-2',
                          )}
                        >
                          <ContentBlockEditor
                            key={`${activeBlock.id}:${activeBlock.updated_at}`}
                            block={activeBlock}
                            moduleId={moduleId}
                            courseId={courseId}
                            onDraftChange={handleDraftChange}
                            onEditorFocus={() => setStyleOpen(true)}
                            onSaved={handleSaved}
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-1 items-center justify-center text-[14px] text-[color:var(--t3)]">
                      Select a lesson to edit
                    </div>
                  )}
                </section>

                {activeBlock ? (
                  <LiveLessonPreview
                    block={activeBlock}
                    draftContent={draftContent}
                    moduleId={moduleId}
                    className="flex-1"
                  />
                ) : (
                  <div className="flex min-w-0 flex-1 items-center justify-center bg-[color:var(--bg)] text-[14px] text-[color:var(--t3)]">
                    Preview
                  </div>
                )}
              </div>

              {(prevLesson || nextLesson) && activeBlock ? (
                <footer className="flex shrink-0 items-center justify-between gap-3 border-t border-[color:var(--line)] bg-[color:var(--s1)] px-4 py-2.5">
                  {prevLesson ? (
                    <button
                      type="button"
                      onClick={() => goToLesson(prevLesson.id)}
                      className="inline-flex h-9 min-w-0 max-w-[45%] items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                    >
                      <ChevronLeft className="size-4 shrink-0" aria-hidden />
                      <span className="truncate">
                        Previous · {stepDisplayTitle(prevLesson.content, prevLesson.block_type)}
                      </span>
                    </button>
                  ) : (
                    <span />
                  )}
                  <span className="shrink-0 text-[12px] tabular-nums text-[color:var(--t3)]">
                    {activeIndex + 1} / {sortedBlocks.length}
                  </span>
                  {nextLesson ? (
                    <button
                      type="button"
                      onClick={() => goToLesson(nextLesson.id)}
                      className="inline-flex h-9 min-w-0 max-w-[45%] items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                    >
                      <span className="truncate">
                        Next · {stepDisplayTitle(nextLesson.content, nextLesson.block_type)}
                      </span>
                      <ChevronRight className="size-4 shrink-0" aria-hidden />
                    </button>
                  ) : (
                    <span />
                  )}
                </footer>
              ) : null}
            </div>
          )}
        </div>

        {aiOpen ? (
          <AISidePanel
            courseId={courseId}
            moduleTitle={editorModule.title}
            onClose={() => setAiOpen(false)}
          />
        ) : null}
      </div>
    </div>
  );
}
