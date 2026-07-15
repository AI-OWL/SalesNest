'use client';

import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Check,
  ChevronLeft,
  ChevronRight,
  Loader2,
  ListTree,
  RefreshCw,
  Type,
  X,
} from 'lucide-react';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { cn } from '@/lib/utils';
import {
  libraryCourseDetailHref,
  libraryModuleEditorHref,
} from '@/lib/library/moduleEditorHref';
import { pickEditorModule } from '@/lib/hatch/pickEditorModule';
import {
  normalizeHatchModuleStatus,
  useHatchCourseStore,
  type HatchModuleStatus,
} from '@/store/hatchCourseStore';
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
import { ModuleEditorStepsSidebar } from './ModuleEditorStepsSidebar';
import { AddLessonPopover } from './AddLessonPopover';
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
    reorderBlocks,
    generateContent,
  } = useHatchCourseStore();

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [status, setStatus] = useState<HatchModuleStatus>('draft');
  const [editingBlockId, setEditingBlockId] = useState<string | null>(null);
  const [outlineOpen, setOutlineOpen] = useState(false);
  const [addPopoverOpen, setAddPopoverOpen] = useState(false);
  const [lessonDirty, setLessonDirty] = useState(false);
  const [aiOpen, setAiOpen] = useState(false);
  /** Google Docs–style notepad — off until the user focuses the editor. */
  const [styleOpen, setStyleOpen] = useState(false);
  const [draftContent, setDraftContent] = useState<Record<string, unknown> | null>(null);
  const draftBaselineRef = useRef<string | null>(null);
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [addBlockPending, setAddBlockPending] = useState<{ label: string } | null>(null);
  const outlineTriggerRef = useRef<HTMLButtonElement>(null);

  const courseDetailHref = libraryCourseDetailHref(courseId, { moduleId });

  const editorModule = useMemo(
    () => pickEditorModule(course?.modules, currentModule, moduleId),
    [course?.modules, currentModule, moduleId],
  );

  const nextModule = useMemo(() => {
    const modules = [...(course?.modules ?? [])].sort(
      (a, b) => (a.order_index ?? 0) - (b.order_index ?? 0),
    );
    const moduleIndex = modules.findIndex((module) => module.id === moduleId);
    return moduleIndex >= 0 ? modules[moduleIndex + 1] ?? null : null;
  }, [course?.modules, moduleId]);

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
    setStatus(normalizeHatchModuleStatus(editorModule.status));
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

  const confirmDiscardedChanges = useCallback(() => {
    if (!lessonDirty) return true;
    return window.confirm('You have unsaved lesson changes. Discard them and continue?');
  }, [lessonDirty]);

  const goToLesson = useCallback(
    (blockId: string, closeOutline = false) => {
      if (blockId === editingBlockId) {
        if (closeOutline) setOutlineOpen(false);
        return;
      }
      if (!confirmDiscardedChanges()) return;
      setLessonDirty(false);
      setEditingBlockId(blockId);
      if (closeOutline) {
        setOutlineOpen(false);
        window.setTimeout(() => outlineTriggerRef.current?.focus(), 0);
      }
    },
    [confirmDiscardedChanges, editingBlockId],
  );

  const appliedInitialBlock = useRef(false);

  useEffect(() => {
    appliedInitialBlock.current = false;
  }, [moduleId, initialBlockId]);

  useEffect(() => {
    setDraftContent(null);
    draftBaselineRef.current = null;
    setLessonDirty(false);
    setStyleOpen(false);
  }, [editingBlockId]);

  const handleDraftChange = useCallback((content: Record<string, unknown>) => {
    setDraftContent(content);
    const serialized = JSON.stringify(content);
    if (draftBaselineRef.current === null) {
      draftBaselineRef.current = serialized;
      setLessonDirty(false);
      return;
    }
    setLessonDirty(serialized !== draftBaselineRef.current);
  }, []);

  const handleSaved = useCallback((ok: boolean) => {
    if (ok) {
      draftBaselineRef.current = draftContent ? JSON.stringify(draftContent) : null;
      setLessonDirty(false);
    }
    if (!ok) {
      setSaveToast('Could not save. Try again.');
      window.setTimeout(() => setSaveToast(null), 4000);
    }
  }, [draftContent]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && outlineOpen) {
        e.preventDefault();
        setOutlineOpen(false);
        outlineTriggerRef.current?.focus();
        return;
      }
      if (e.key === 'Escape' && aiOpen) {
        e.preventDefault();
        setAiOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [aiOpen, outlineOpen]);

  useEffect(() => {
    if (!lessonDirty) return;
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    const onDocumentClick = (event: MouseEvent) => {
      const target = event.target as HTMLElement | null;
      const anchor = target?.closest('a[href]') as HTMLAnchorElement | null;
      if (!anchor || anchor.dataset.editorGuard === 'handled') return;
      if (!window.confirm('You have unsaved lesson changes. Leave without saving?')) {
        event.preventDefault();
        event.stopImmediatePropagation();
      }
    };
    const onPopState = () => {
      if (!window.confirm('You have unsaved lesson changes. Leave without saving?')) {
        window.history.forward();
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('popstate', onPopState);
    document.addEventListener('click', onDocumentClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('click', onDocumentClick, true);
    };
  }, [lessonDirty]);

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
    const next: HatchModuleStatus = status === 'ready' ? 'draft' : 'ready';
    setStatus(next);
    await updateModule(courseId, moduleId, { status: next });
  };

  const handleAddBlock = useCallback(
    async (blockType: string, afterIndex: number) => {
      if (!confirmDiscardedChanges()) return;
      const label = addStepTypeLabel(blockType);
      const previousIds = new Set(sortedBlocks.map((block) => block.id));
      setAddBlockPending({ label });
      try {
        const ok = await addContentBlock(moduleId, {
          block_type: blockType,
          order_index: afterIndex + 1,
          content: {},
        });
        if (ok) {
          const blocks = useHatchCourseStore.getState().currentModule?.content_blocks ?? [];
          const added = blocks.find((block) => !previousIds.has(block.id));
          if (added) {
            const existing = [...blocks]
              .filter((block) => block.id !== added.id)
              .sort((a, b) => a.order_index - b.order_index);
            const insertAt = Math.max(0, Math.min(afterIndex + 1, existing.length));
            existing.splice(insertAt, 0, added);
            await reorderBlocks(
              moduleId,
              existing.map((block, index) => ({ id: block.id, order_index: index })),
            );
            setLessonDirty(false);
            setEditingBlockId(added.id);
            setOutlineOpen(false);
          }
        }
      } finally {
        setAddBlockPending(null);
      }
    },
    [
      addContentBlock,
      confirmDiscardedChanges,
      moduleId,
      reorderBlocks,
      sortedBlocks,
    ],
  );

  const handleReorderBlocks = useCallback(
    async (orderedIds: string[]) => {
      const ok = await reorderBlocks(
        moduleId,
        orderedIds.map((id, order_index) => ({ id, order_index })),
      );
      if (!ok) {
        setSaveToast('Could not reorder lessons. Try again.');
        window.setTimeout(() => setSaveToast(null), 4000);
      }
    },
    [moduleId, reorderBlocks],
  );

  const handleRegenerate = useCallback(() => {
    if (!confirmDiscardedChanges()) return;
    void (async () => {
      const ok = await generateContent(courseId, moduleId);
      if (ok) {
        await fetchModule(moduleId, { force: true });
      }
    })();
  }, [
    confirmDiscardedChanges,
    courseId,
    fetchModule,
    generateContent,
    moduleId,
  ]);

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
          <div className="mx-4 flex w-full max-w-sm flex-col items-center rounded-2xl bg-[color:var(--s1)] p-8 text-center shadow-[var(--shadow-modal)] ring-1 ring-[color:var(--line)]">
            <UniqueLoading variant="morph" size="md" />
            <p id="add-block-progress-title" className="mt-4 text-[15px] font-semibold text-[color:var(--t1)]">
              Adding lesson…
            </p>
            <p className="mt-1 text-[13px] text-[color:var(--t2)]">{addBlockPending.label}</p>
          </div>
        </div>
      )}

      <header className="flex min-h-[72px] shrink-0 items-center gap-4 border-b border-[color:var(--line)] bg-[color:var(--s1)] px-5">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5 text-[12px] text-[color:var(--t3)]">
            <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
            <Link
              href={courseDetailHref}
              data-editor-guard="handled"
              onClick={(event) => {
                if (!confirmDiscardedChanges()) event.preventDefault();
              }}
              className="truncate font-medium outline-none transition-colors hover:text-[color:var(--t1)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
            >
              {course?.title || 'Course'}
            </Link>
            <span aria-hidden>/</span>
            <span className="truncate">{editorModule.title}</span>
          </div>
          <div className="mt-1 flex min-w-0 items-center gap-2">
            <input
              ref={titleRef}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Untitled module"
              className="min-w-0 max-w-xl flex-1 truncate bg-transparent text-[16px] font-semibold tracking-[-0.015em] text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
              aria-label="Module title"
            />
            <button
              type="button"
              onClick={() => void handleStatusToggle()}
              title={status === 'ready' ? 'Mark module as draft' : 'Mark module as ready'}
              className={cn(
                'inline-flex shrink-0 items-center rounded-md px-2 py-0.5 text-[11px] font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
                status === 'ready'
                  ? 'bg-[color:var(--gt)] text-[color:var(--g)]'
                  : 'bg-[color:var(--at)] text-[color:var(--a)]',
              )}
            >
              {status === 'ready' ? 'Ready' : 'Draft'}
            </button>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <span
            className={cn(
              'inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-[12px] font-medium',
              lessonDirty
                ? 'bg-[color:var(--at)] text-[color:var(--a)]'
                : 'text-[color:var(--t3)]',
            )}
            role="status"
            aria-live="polite"
          >
            {!saving && !lessonDirty ? <Check className="size-3.5" aria-hidden /> : null}
            {saving ? 'Saving…' : lessonDirty ? 'Unsaved changes' : 'Saved'}
          </span>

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
            onClick={() => {
              setOutlineOpen(false);
              setAddPopoverOpen(false);
              setAiOpen((open) => !open);
            }}
            aria-pressed={aiOpen}
            className={cn(
              'inline-flex h-9 items-center gap-1.5 rounded-lg px-3 text-[13px] font-medium transition-colors',
              aiOpen
                ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]',
            )}
          >
            <span className="hidden sm:inline">Ask Hatch</span>
          </button>

          <Link
            href={courseDetailHref}
            data-editor-guard="handled"
            onClick={(event) => {
              if (!confirmDiscardedChanges()) event.preventDefault();
            }}
            className="inline-flex size-9 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            aria-label="Close editor"
            title="Close editor"
          >
            <X className="size-5" aria-hidden />
          </Link>
        </div>
      </header>

      <div className="flex h-12 shrink-0 items-center gap-2 border-b border-[color:var(--line)] bg-[color:var(--s1)] px-5">
        <button
          ref={outlineTriggerRef}
          type="button"
          onClick={() => {
            setAddPopoverOpen(false);
            setAiOpen(false);
            setOutlineOpen((open) => !open);
          }}
          aria-expanded={outlineOpen}
          aria-controls="module-editor-outline"
          className={cn(
            'inline-flex h-9 items-center gap-2 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 text-[13px] font-medium text-[color:var(--t1)] outline-none transition-colors hover:bg-[color:var(--s3)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
            outlineOpen && 'border-[color:var(--bb)] bg-[color:var(--bt)] text-[color:var(--blue)]',
          )}
        >
          <ListTree className="size-4" aria-hidden />
          Lessons ({sortedBlocks.length})
        </button>
        <AddLessonPopover
          open={addPopoverOpen}
          disabled={saving}
          onOpenChange={(open) => {
            setOutlineOpen(false);
            setAiOpen(false);
            setAddPopoverOpen(open);
          }}
          onAdd={(type) => void handleAddBlock(type, sortedBlocks.length - 1)}
        />
      </div>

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

      {outlineOpen ? (
        <div
          id="module-editor-outline"
          className="fixed inset-y-0 left-0 right-0 z-[120] md:left-[72px]"
          role="dialog"
          aria-modal="true"
          aria-label="Lessons"
        >
          <button
            type="button"
            className="absolute inset-0 bg-black/60"
            aria-label="Close lessons"
            onClick={() => {
              setOutlineOpen(false);
              window.setTimeout(() => outlineTriggerRef.current?.focus(), 0);
            }}
          />
          <div className="absolute inset-y-0 left-0 z-10 animate-in slide-in-from-left-4 duration-200">
            <ModuleEditorStepsSidebar
              steps={sortedBlocks}
              activeStepId={editingBlockId}
              moduleTitle={editorModule.title}
              disabled={saving}
              onClose={() => {
                setOutlineOpen(false);
                window.setTimeout(() => outlineTriggerRef.current?.focus(), 0);
              }}
              onSelect={(blockId) => goToLesson(blockId, true)}
              onReorder={(orderedIds) => void handleReorderBlocks(orderedIds)}
            />
          </div>
        </div>
      ) : null}

      <div className="relative flex min-h-0 flex-1 overflow-hidden">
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
                </div>
              </div>
            </div>
          ) : (
            <div className="flex min-h-0 w-full flex-1 flex-col overflow-hidden">
              <div className="flex min-h-0 w-full flex-1 overflow-hidden">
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
                            'inline-flex size-8 items-center justify-center rounded-md outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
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
                            onDirtyChange={setLessonDirty}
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

              {(prevLesson || nextLesson || nextModule) && activeBlock ? (
                <footer className="flex shrink-0 items-center justify-between gap-3 bg-[color:var(--s1)] px-4 py-2.5">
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
                  ) : nextModule ? (
                    <Link
                      href={libraryModuleEditorHref(nextModule.id, courseId)}
                      data-editor-guard="handled"
                      onClick={(event) => {
                        if (!confirmDiscardedChanges()) event.preventDefault();
                      }}
                      className="inline-flex h-9 min-w-0 max-w-[45%] items-center gap-1.5 rounded-lg bg-[color:var(--blue)] px-4 text-[13px] font-semibold text-[color:var(--color-primary-text)] transition-opacity hover:opacity-90"
                    >
                      <span className="truncate">Next module · {nextModule.title}</span>
                      <ChevronRight className="size-4 shrink-0" aria-hidden />
                    </Link>
                  ) : (
                    <span />
                  )}
                </footer>
              ) : null}
            </div>
          )}
        </div>

        {aiOpen ? (
          <div className="absolute inset-y-0 right-0 z-[55] shadow-[var(--shadow-modal)]">
            <AISidePanel
              courseId={courseId}
              moduleTitle={editorModule.title}
              onClose={() => setAiOpen(false)}
            />
          </div>
        ) : null}
      </div>
    </div>
  );
}
