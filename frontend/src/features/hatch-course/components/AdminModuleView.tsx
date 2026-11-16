'use client';

import {
  useEffect,
  useState,
  useMemo,
  useCallback,
  useRef,
  type MouseEvent as ReactMouseEvent,
  type PointerEvent as ReactPointerEvent,
} from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import {
  AlertTriangle,
  ArrowLeft,
  GripVertical,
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
import { moduleHasCompleteLessons, hatchModuleEditorialLabel } from '@/features/hatch-course/lib/moduleContentComplete';
import {
  filterLessonVideoBlocks,
  resolveVisibleLessonBlockId,
} from '@/features/hatch-course/lib/filterLessonVideoBlocks';
import { ContentBlockEditor } from './ContentBlockEditor';
import { EditorStyleNotepad } from './EditorStyleNotepad';
import { LiveLessonPreview } from './LiveLessonPreview';
import type { LessonFooterNavHandlers } from '@/features/hatch-course-rooms/screenFlow/screenFlowTypes';
import { blockLabel } from './moduleStepLabels';
import {
  editorOutlineBtnClass,
  editorOverlayBackdropClass,
  editorOverlaySurfaceClass,
  editorPrimaryBtnClass,
  editorSecondaryBtnClass,
  moduleEditorCompletionCardWidth,
  moduleEditorDetailPanelClass,
  moduleEditorLessonCardWidth,
} from './adminEditorStyles';
import { ModuleAiChat } from './ModuleAiChat';
import { ModuleEditorStepsSidebar } from './ModuleEditorStepsSidebar';
import { ModuleEditorStepHeader } from './ModuleEditorStepHeader';
import { MODULE_EDITOR_ADD_STEP_TYPES } from './moduleEditorStepTypes';
import { RouteMorphLoading } from '@/components/ui/route-morph-loading';
import { hatchGenerateLog, summarizeLessonContent } from '@/lib/hatch/hatchGenerateDebug';
import { parseTutorPageLabel } from '@/features/hatch-course/lib/parseTutorPageLabel';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';

type ConfirmDialogState = {
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
};

const MODULE_EDITOR_OUTLINE_BTN = editorOutlineBtnClass;

/** Editor ↔ preview split (horizontal drag). Persisted per browser. */
const EDITOR_SPLIT_STORAGE_KEY = 'hatch-module-editor-split-pct';
const EDITOR_SPLIT_DEFAULT = 50;
const EDITOR_SPLIT_MIN = 28;
const EDITOR_SPLIT_MAX = 72;

function clampEditorSplitPct(value: number): number {
  return Math.min(EDITOR_SPLIT_MAX, Math.max(EDITOR_SPLIT_MIN, value));
}

function readStoredEditorSplitPct(): number {
  if (typeof window === 'undefined') return EDITOR_SPLIT_DEFAULT;
  try {
    const raw = window.localStorage.getItem(EDITOR_SPLIT_STORAGE_KEY);
    if (!raw) return EDITOR_SPLIT_DEFAULT;
    const n = Number(raw);
    return Number.isFinite(n) ? clampEditorSplitPct(n) : EDITOR_SPLIT_DEFAULT;
  } catch {
    return EDITOR_SPLIT_DEFAULT;
  }
}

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
      className={cn(
        'flex h-full min-h-0 w-[min(420px,calc(100vw-24px))] shrink-0 flex-col',
        editorOverlaySurfaceClass,
        'rounded-none border-y-0 border-r-0',
      )}
      aria-label="Hatch assistant"
    >
      <div className="flex h-14 shrink-0 items-center justify-between gap-3 bg-[color:var(--s2)] px-4">
        <div>
          <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Ask Hatch</p>
          <p className="text-sn-xs text-[color:var(--t3)]">Edit this module with AI</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex size-8 items-center justify-center rounded-lg text-[color:var(--t3)] outline-none transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
          aria-label="Close assistant"
        >
          <X className="size-4" />
        </button>
      </div>
      <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--s3)]">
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
  const router = useRouter();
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
  /** Google Docs, style notepad , off until the user focuses the editor. */
  const [styleOpen, setStyleOpen] = useState(false);
  const [editorSplitPct, setEditorSplitPct] = useState(EDITOR_SPLIT_DEFAULT);
  const [draftContent, setDraftContent] = useState<Record<string, unknown> | null>(null);
  const draftBaselineRef = useRef<string | null>(null);
  const splitRowRef = useRef<HTMLDivElement>(null);
  const draggingSplitRef = useRef(false);
  const editorSplitPctRef = useRef(editorSplitPct);
  editorSplitPctRef.current = editorSplitPct;
  const [saveToast, setSaveToast] = useState<string | null>(null);
  const [addBlockPending, setAddBlockPending] = useState<{ label: string } | null>(null);
  const [confirmDialog, setConfirmDialog] = useState<ConfirmDialogState | null>(null);
  const outlineTriggerRef = useRef<HTMLButtonElement>(null);
  const lessonDirtyRef = useRef(false);
  const tutorNavRef = useRef<LessonFooterNavHandlers | null>(null);
  const [tutorPageLabel, setTutorPageLabel] = useState<string | null>(null);
  const [tutorContinueLabel, setTutorContinueLabel] = useState<string | null>(null);
  const [readEditorPageIndex, setReadEditorPageIndex] = useState(0);

  const registerTutorNav = useCallback((handlers: LessonFooterNavHandlers | null) => {
    tutorNavRef.current = handlers;
    setTutorPageLabel(handlers?.pageLabel ?? null);
    setTutorContinueLabel(handlers?.continueLabel ?? null);
  }, []);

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

  const allBlocksSorted = useMemo(
    () =>
      [...(editorModule?.content_blocks ?? [])].sort((a, b) => a.order_index - b.order_index),
    [editorModule?.content_blocks],
  );
  const sortedBlocks = useMemo(
    () => filterLessonVideoBlocks(allBlocksSorted),
    [allBlocksSorted],
  );
  const activeBlock = useMemo(
    () => sortedBlocks.find((b) => b.id === editingBlockId) ?? null,
    [sortedBlocks, editingBlockId],
  );

  const activeBlockIsReadLike = useMemo(() => {
    const t = activeBlock?.block_type ?? '';
    return t === 'read' || t === 'read_personality_types' || t.startsWith('read_');
  }, [activeBlock?.block_type]);

  useEffect(() => {
    setReadEditorPageIndex(0);
  }, [activeBlock?.id]);

  useEffect(() => {
    if (!activeBlockIsReadLike) return;
    setReadEditorPageIndex(parseTutorPageLabel(tutorPageLabel));
  }, [tutorPageLabel, activeBlockIsReadLike, activeBlock?.id]);

  const handleReadEditorPageIndexChange = useCallback((target: number) => {
    const nav = tutorNavRef.current;
    const current = readEditorPageIndex;
    if (target === current) return;
    if (nav) {
      const delta = target - current;
      const step = delta > 0 ? nav.onContinue : nav.onBack;
      for (let i = 0; i < Math.abs(delta); i++) {
        step?.();
      }
    }
    setReadEditorPageIndex(target);
  }, [readEditorPageIndex]);

  const activeIndex = useMemo(
    () => sortedBlocks.findIndex((b) => b.id === editingBlockId),
    [sortedBlocks, editingBlockId],
  );
  const prevLesson = activeIndex > 0 ? sortedBlocks[activeIndex - 1]! : null;
  const nextLesson =
    activeIndex >= 0 && activeIndex < sortedBlocks.length - 1
      ? sortedBlocks[activeIndex + 1]!
      : null;

  useEffect(() => {
    lessonDirtyRef.current = lessonDirty;
  }, [lessonDirty]);

  useEffect(() => {
    setEditorSplitPct(readStoredEditorSplitPct());
  }, []);

  const persistEditorSplitPct = useCallback((pct: number) => {
    try {
      window.localStorage.setItem(EDITOR_SPLIT_STORAGE_KEY, String(Math.round(pct)));
    } catch {
      /* ignore quota / private mode */
    }
  }, []);

  const onSplitPointerDown = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    event.preventDefault();
    draggingSplitRef.current = true;
    event.currentTarget.setPointerCapture(event.pointerId);
    document.body.style.cursor = 'col-resize';
    document.body.style.userSelect = 'none';
  }, []);

  const onSplitPointerMove = useCallback((event: ReactPointerEvent<HTMLDivElement>) => {
    if (!draggingSplitRef.current || !splitRowRef.current) return;
    const rect = splitRowRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const next = clampEditorSplitPct(((event.clientX - rect.left) / rect.width) * 100);
    setEditorSplitPct(next);
  }, []);

  const onSplitPointerUp = useCallback(
    (event: ReactPointerEvent<HTMLDivElement>) => {
      if (!draggingSplitRef.current) return;
      draggingSplitRef.current = false;
      try {
        event.currentTarget.releasePointerCapture(event.pointerId);
      } catch {
        /* already released */
      }
      document.body.style.cursor = '';
      document.body.style.userSelect = '';
      persistEditorSplitPct(editorSplitPctRef.current);
    },
    [persistEditorSplitPct],
  );

  const resetEditorSplit = useCallback(() => {
    setEditorSplitPct(EDITOR_SPLIT_DEFAULT);
    persistEditorSplitPct(EDITOR_SPLIT_DEFAULT);
  }, [persistEditorSplitPct]);

  const openConfirm = useCallback((dialog: ConfirmDialogState) => {
    setConfirmDialog(dialog);
  }, []);

  const closeConfirm = useCallback(() => {
    setConfirmDialog(null);
  }, []);

  /** If the lesson is clean, run immediately; otherwise ask to discard via in-app modal. */
  const runAfterDiscardConfirm = useCallback(
    (onContinue: () => void, options?: { description?: string; confirmLabel?: string }) => {
      if (!lessonDirtyRef.current) {
        onContinue();
        return;
      }
      openConfirm({
        title: 'Unsaved changes',
        description:
          options?.description ??
          'You have unsaved lesson changes. Discard them and continue?',
        confirmLabel: options?.confirmLabel ?? 'Discard',
        onConfirm: () => {
          setLessonDirty(false);
          setConfirmDialog(null);
          onContinue();
        },
      });
    },
    [openConfirm],
  );

  const guardLinkNavigation = useCallback(
    (event: ReactMouseEvent<HTMLAnchorElement>, href: string) => {
      if (!lessonDirtyRef.current) return;
      event.preventDefault();
      openConfirm({
        title: 'Unsaved changes',
        description: 'You have unsaved lesson changes. Leave without saving?',
        confirmLabel: 'Leave',
        onConfirm: () => {
          setLessonDirty(false);
          setConfirmDialog(null);
          router.push(href);
        },
      });
    },
    [openConfirm, router],
  );

  const goToLesson = useCallback(
    (blockId: string, closeOutline = false) => {
      if (blockId === editingBlockId) {
        if (closeOutline) setOutlineOpen(false);
        return;
      }
      runAfterDiscardConfirm(() => {
        setEditingBlockId(blockId);
        if (closeOutline) {
          setAddPopoverOpen(false);
          setOutlineOpen(false);
          window.setTimeout(() => outlineTriggerRef.current?.focus(), 0);
        }
      });
    },
    [editingBlockId, runAfterDiscardConfirm],
  );

  const handlePreviewBack = useCallback(() => {
    if (tutorNavRef.current?.onBack() === 'consumed') return;
    if (prevLesson) goToLesson(prevLesson.id);
  }, [goToLesson, prevLesson]);

  const handlePreviewContinue = useCallback(() => {
    if (tutorNavRef.current?.onContinue() === 'consumed') return;
    if (nextLesson) goToLesson(nextLesson.id);
  }, [goToLesson, nextLesson]);

  const appliedInitialBlock = useRef(false);

  useEffect(() => {
    appliedInitialBlock.current = false;
  }, [moduleId, initialBlockId]);

  useEffect(() => {
    setDraftContent(null);
    draftBaselineRef.current = null;
    setLessonDirty(false);
    setStyleOpen(false);
    tutorNavRef.current = null;
    setTutorPageLabel(null);
    setTutorContinueLabel(null);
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
      if (e.key === 'Escape' && addPopoverOpen) {
        e.preventDefault();
        setAddPopoverOpen(false);
        return;
      }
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
  }, [addPopoverOpen, aiOpen, outlineOpen]);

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
      if (!lessonDirtyRef.current) return;
      event.preventDefault();
      event.stopImmediatePropagation();
      const href = anchor.getAttribute('href');
      if (!href) return;
      openConfirm({
        title: 'Unsaved changes',
        description: 'You have unsaved lesson changes. Leave without saving?',
        confirmLabel: 'Leave',
        onConfirm: () => {
          setLessonDirty(false);
          setConfirmDialog(null);
          router.push(href);
        },
      });
    };
    const onPopState = () => {
      if (!lessonDirtyRef.current) return;
      window.history.forward();
      openConfirm({
        title: 'Unsaved changes',
        description: 'You have unsaved lesson changes. Leave without saving?',
        confirmLabel: 'Leave',
        onConfirm: () => {
          setLessonDirty(false);
          setConfirmDialog(null);
          window.setTimeout(() => window.history.back(), 0);
        },
      });
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    window.addEventListener('popstate', onPopState);
    document.addEventListener('click', onDocumentClick, true);
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload);
      window.removeEventListener('popstate', onPopState);
      document.removeEventListener('click', onDocumentClick, true);
    };
  }, [lessonDirty, openConfirm, router]);

  useEffect(() => {
    if (sortedBlocks.length === 0) {
      setEditingBlockId(null);
      return;
    }
    if (initialBlockId && !appliedInitialBlock.current) {
      appliedInitialBlock.current = true;
      const resolvedId =
        resolveVisibleLessonBlockId(allBlocksSorted, initialBlockId) ?? sortedBlocks[0]!.id;
      setEditingBlockId(resolvedId);
      if (resolvedId !== initialBlockId) {
        router.replace(libraryModuleEditorHref(moduleId, courseId, resolvedId), { scroll: false });
      }
      return;
    }
    if (!editingBlockId || !sortedBlocks.some((b) => b.id === editingBlockId)) {
      setEditingBlockId(sortedBlocks[0]!.id);
    }
  }, [moduleId, sortedBlocks, allBlocksSorted, editingBlockId, initialBlockId, courseId, router]);

  const lessonsComplete = editorModule ? moduleHasCompleteLessons(editorModule) : false;
  const editorialStatus = editorModule
    ? hatchModuleEditorialLabel({ ...editorModule, status })
    : { label: status === 'ready' ? 'Ready' : 'Draft', tone: status === 'ready' ? 'ready' as const : 'draft' as const };

  const handleStatusToggle = async () => {
    const next: HatchModuleStatus = status === 'ready' ? 'draft' : 'ready';
    if (next === 'ready' && editorModule && !lessonsComplete) {
      window.alert(
        'This module cannot be marked ready until every lesson has content.',
      );
      return;
    }
    const previous = status;
    setStatus(next);
    const ok = await updateModule(courseId, moduleId, { status: next });
    if (!ok) setStatus(previous);
  };

  const handleAddBlock = useCallback(
    async (blockType: string, afterIndex: number) => {
      const runAdd = async () => {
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
      };
      runAfterDiscardConfirm(() => {
        void runAdd();
      });
    },
    [addContentBlock, moduleId, reorderBlocks, runAfterDiscardConfirm, sortedBlocks],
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
    const runRegenerate = () => {
      void (async () => {
        const ok = await generateContent(courseId, moduleId);
        hatchGenerateLog('admin regenerate module done', { ok, courseId, moduleId });
        if (ok) {
          await fetchModule(moduleId, { force: true });
          setDraftContent(null);
          draftBaselineRef.current = null;
        }
      })();
    };
    openConfirm({
      title: 'Regenerate module?',
      description: lessonDirtyRef.current
        ? 'You have unsaved lesson changes. Regenerating from Company Information may replace existing lesson content and discard those edits.'
        : 'Regenerate this module from Company Information? Existing lesson content may be replaced.',
      confirmLabel: lessonDirtyRef.current ? 'Discard & regenerate' : 'Regenerate',
      onConfirm: () => {
        setLessonDirty(false);
        setDraftContent(null);
        draftBaselineRef.current = null;
        setConfirmDialog(null);
        runRegenerate();
      },
    });
  }, [courseId, fetchModule, generateContent, moduleId, openConfirm]);

  const handleLessonContentGenerated = useCallback(async () => {
    console.log('[hatch-generate] AdminModuleView onLessonContentGenerated → fetchModule', {
      moduleId,
    });
    await fetchModule(moduleId, { force: true });
    console.log('[hatch-generate] AdminModuleView fetchModule done, clearing draft');
    setDraftContent(null);
    draftBaselineRef.current = null;
    setLessonDirty(false);
    setSaveToast('Lesson generated');
    window.setTimeout(() => setSaveToast(null), 4000);
  }, [fetchModule, moduleId]);

  const handleRegenerateLesson = useCallback(() => {
    if (!activeBlock) return;
    const blockId = activeBlock.id;
    const runRegenerate = () => {
      void (async () => {
        const ok = await generateContent(courseId, moduleId, blockId);
        hatchGenerateLog('admin regenerate lesson done', {
          ok,
          courseId,
          moduleId,
          blockId,
          before: summarizeLessonContent(activeBlock?.content),
        });
        if (ok) {
          await fetchModule(moduleId, { force: true });
          setDraftContent(null);
          draftBaselineRef.current = null;
          setSaveToast('Lesson regenerated');
          window.setTimeout(() => setSaveToast(null), 4000);
        }
      })();
    };
    openConfirm({
      title: 'Regenerate this lesson?',
      description: lessonDirtyRef.current
        ? 'You have unsaved changes. Regenerating from Company Information will replace this lesson and discard those edits.'
        : 'Regenerate this lesson from Company Information? Content on this screen may be replaced.',
      confirmLabel: lessonDirtyRef.current ? 'Discard & regenerate' : 'Regenerate',
      onConfirm: () => {
        setLessonDirty(false);
        setDraftContent(null);
        draftBaselineRef.current = null;
        setConfirmDialog(null);
        runRegenerate();
      },
    });
  }, [activeBlock, courseId, fetchModule, generateContent, moduleId, openConfirm]);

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
        <p className="max-w-md text-sn-md font-medium leading-snug text-[color:var(--t1)]">
          Module not in the loaded Hatch program
        </p>
        <p className="max-w-lg text-sn-base leading-relaxed text-[color:var(--t2)]">
          Open this module from{' '}
          <span className="font-medium text-[color:var(--t1)]">Library → Courses → your program</span>, then use{' '}
          <span className="font-medium text-[color:var(--t1)]">Edit</span> next to the module.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-2">
          <Link
            href="/library?tab=courses"
            className={cn(MODULE_EDITOR_OUTLINE_BTN, 'px-4 py-2.5 text-sn-sm font-semibold')}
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
    <div className="module-editor-surface flex h-full min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)]">
      {addBlockPending && (
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center sn-modal-blur-backdrop"
          role="alertdialog"
          aria-busy="true"
          aria-live="polite"
          aria-labelledby="add-block-progress-title"
        >
          <div className="mx-4 flex w-full max-w-sm flex-col items-center rounded-2xl bg-[color:var(--s1)] p-8 text-center shadow-[var(--shadow-modal)] ring-1 ring-[color:var(--line)]">
            <div className="h-1 w-36 overflow-hidden rounded-full bg-[color:var(--s4)]" aria-hidden>
              <div className="sn-route-loading-progress h-full w-2/5 rounded-full bg-[color:var(--blue)]" />
            </div>
            <p id="add-block-progress-title" className="mt-4 text-sn-base font-semibold text-[color:var(--t1)]">
              Adding lesson…
            </p>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">{addBlockPending.label}</p>
          </div>
        </div>
      )}

      <header className="flex min-h-[72px] shrink-0 items-center gap-4 bg-[color:var(--bg)] px-5">
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-1.5 text-sn-sm text-[color:var(--t2)]">
            <ArrowLeft className="size-3.5 shrink-0" aria-hidden />
            <Link
              href={courseDetailHref}
              data-editor-guard="handled"
              onClick={(event) => guardLinkNavigation(event, courseDetailHref)}
              className="truncate font-medium outline-none transition-colors hover:text-[color:var(--t1)] focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]"
            >
              {course?.title || 'Course'}
            </Link>
            <span aria-hidden>/</span>
            <span className="truncate">{editorModule.title}</span>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5 sm:gap-2">
          <button
            type="button"
            onClick={() => void handleStatusToggle()}
            disabled={editorialStatus.tone === 'needs' && status !== 'ready'}
            title={
              editorialStatus.tone === 'needs'
                ? 'Generate content for every lesson before marking Ready'
                : status === 'ready'
                  ? 'Mark module as draft'
                  : 'Mark module as ready'
            }
            className={cn(
              'inline-flex h-9 shrink-0 items-center rounded-lg px-3 text-sn-xs font-semibold outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
              editorialStatus.tone === 'ready'
                ? 'bg-[color:var(--gt)] text-[color:var(--g)]'
                : editorialStatus.tone === 'needs'
                  ? 'bg-[color:var(--at)] text-[color:var(--a)] disabled:opacity-100'
                  : 'bg-[color:var(--at)] text-[color:var(--a)]',
            )}
          >
            {editorialStatus.label}
          </button>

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
            aria-label={`Lessons (${sortedBlocks.length})`}
            className={cn(
              editorSecondaryBtnClass,
              'gap-2 outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]',
              outlineOpen && 'bg-[color:var(--bt)] text-[color:var(--blue)]',
            )}
          >
            <ListTree className="size-4" aria-hidden />
            <span className="hidden sm:inline">Lessons ({sortedBlocks.length})</span>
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
              editorSecondaryBtnClass,
              aiOpen
                ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                : '',
            )}
          >
            <span className="hidden sm:inline">Ask Hatch</span>
          </button>

          <Link
            href={courseDetailHref}
            data-editor-guard="handled"
            onClick={(event) => guardLinkNavigation(event, courseDetailHref)}
            className="inline-flex size-9 items-center justify-center rounded-lg text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
            aria-label="Close editor"
            title="Close editor"
          >
            <X className="size-4" aria-hidden />
          </Link>
        </div>
      </header>

      {saveToast ? (
        <p
          className={cn(
            'shrink-0 px-4 py-2.5 text-sn-sm font-medium',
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
          className="fixed inset-0 z-[120]"
          role="dialog"
          aria-modal="true"
          aria-label="Lessons"
        >
          <button
            type="button"
            className={cn('absolute inset-0', editorOverlayBackdropClass)}
            aria-label="Close lessons"
            onClick={() => {
              setAddPopoverOpen(false);
              setOutlineOpen(false);
              window.setTimeout(() => outlineTriggerRef.current?.focus(), 0);
            }}
          />
          <div className="absolute inset-y-0 right-0 z-10 animate-in fade-in-0 slide-in-from-right-4 duration-200">
            <ModuleEditorStepsSidebar
              steps={sortedBlocks}
              activeStepId={editingBlockId}
              moduleTitle={editorModule.title}
              disabled={saving}
              className="rounded-none border-y-0 border-r-0"
              addPopoverOpen={addPopoverOpen}
              onAddPopoverOpenChange={(open) => {
                setAiOpen(false);
                setAddPopoverOpen(open);
              }}
              onAdd={(type) => void handleAddBlock(type, sortedBlocks.length - 1)}
              onClose={() => {
                setAddPopoverOpen(false);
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
                <p className="text-sn-xl font-semibold tracking-[-0.03em] text-[color:var(--t1)]">
                  No lessons yet
                </p>
                <p className="mx-auto mt-3 max-w-sm text-sn-base leading-relaxed text-[color:var(--t2)]">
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
              <div
                ref={splitRowRef}
                className="flex min-h-0 w-full flex-1 overflow-hidden"
              >
                <section
                  className="flex h-full min-h-0 min-w-0 flex-col bg-[color:var(--bg)]"
                  style={{ width: `${editorSplitPct}%`, flex: '0 0 auto' }}
                  aria-label="Lesson editor"
                >
                  {activeBlock ? (
                    <>
                      <div className="flex h-14 shrink-0 items-center justify-between gap-2 px-6">
                        <ModuleEditorStepHeader
                          blockType={activeBlock.block_type}
                          stepIndex={activeIndex + 1}
                          totalSteps={sortedBlocks.length}
                        />
                        <div className="flex shrink-0 items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleRegenerateLesson()}
                            disabled={generatingContent}
                            title="Regenerate this lesson from Company Information"
                            className={editorSecondaryBtnClass}
                          >
                            <RefreshCw
                              className={cn('size-3.5', generatingContent && 'animate-spin')}
                              aria-hidden
                            />
                            <span className="hidden sm:inline">
                              {generatingContent ? 'Regenerating…' : 'Regenerate'}
                            </span>
                          </button>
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
                      </div>
                      <EditorStyleNotepad open={styleOpen} onClose={() => setStyleOpen(false)} />
                      <div
                        className={cn(
                          'sn-v3-scrollbar h-0 min-h-0 flex-1 overflow-y-auto overflow-x-hidden',
                          'overscroll-y-auto px-6 pb-12 pt-2 sm:px-8',
                          'touch-pan-y',
                        )}
                      >
                        <div
                          className={cn(
                            activeBlock.block_type === 'complete'
                              ? moduleEditorCompletionCardWidth
                              : moduleEditorLessonCardWidth,
                            'flex min-h-full flex-col p-1 sm:p-2',
                          )}
                        >
                          <ContentBlockEditor
                            key={`${activeBlock.id}:${activeBlock.updated_at}:${JSON.stringify(activeBlock.content ?? {}).length}`}
                            block={activeBlock}
                            moduleId={moduleId}
                            courseId={courseId}
                            moduleDisplayTitle={editorModule?.title ?? null}
                            onDraftChange={handleDraftChange}
                            onDirtyChange={setLessonDirty}
                            onEditorFocus={() => setStyleOpen(true)}
                            onSaved={handleSaved}
                            readPreviewPageIndex={
                              activeBlockIsReadLike ? readEditorPageIndex : undefined
                            }
                            onReadPreviewPageIndexChange={
                              activeBlockIsReadLike ? handleReadEditorPageIndexChange : undefined
                            }
                          />
                        </div>
                      </div>
                    </>
                  ) : (
                    <div className="flex flex-1 items-center justify-center text-sn-base text-[color:var(--t3)]">
                      Select a lesson to edit
                    </div>
                  )}
                </section>

                <div
                  role="separator"
                  aria-orientation="vertical"
                  aria-label="Resize editor and preview"
                  aria-valuemin={EDITOR_SPLIT_MIN}
                  aria-valuemax={EDITOR_SPLIT_MAX}
                  aria-valuenow={Math.round(editorSplitPct)}
                  title="Drag to resize · double click to reset"
                  tabIndex={0}
                  onPointerDown={onSplitPointerDown}
                  onPointerMove={onSplitPointerMove}
                  onPointerUp={onSplitPointerUp}
                  onPointerCancel={onSplitPointerUp}
                  onDoubleClick={resetEditorSplit}
                  onKeyDown={(event) => {
                    if (event.key === 'ArrowLeft') {
                      event.preventDefault();
                      const next = clampEditorSplitPct(editorSplitPctRef.current - 2);
                      setEditorSplitPct(next);
                      persistEditorSplitPct(next);
                    } else if (event.key === 'ArrowRight') {
                      event.preventDefault();
                      const next = clampEditorSplitPct(editorSplitPctRef.current + 2);
                      setEditorSplitPct(next);
                      persistEditorSplitPct(next);
                    } else if (event.key === 'Enter' || event.key === ' ') {
                      event.preventDefault();
                      resetEditorSplit();
                    }
                  }}
                  className={cn(
                    'group relative z-[2] flex w-2 shrink-0 cursor-col-resize items-center justify-center',
                    'bg-[color:var(--bg)] outline-none',
                    'before:absolute before:inset-y-0 before:-left-1 before:-right-1 before:content-[""]',
                    'hover:bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--bg))]',
                    'focus-visible:bg-[color:color-mix(in_oklab,var(--blue)_16%,var(--bg))]',
                    'active:bg-[color:color-mix(in_oklab,var(--blue)_20%,var(--bg))]',
                  )}
                >
                  <span
                    className={cn(
                      'pointer-events-none absolute inset-y-3 w-px rounded-full bg-[color:var(--line2)]',
                      'transition-colors group-hover:bg-[color:var(--blue)] group-focus-visible:bg-[color:var(--blue)] group-active:bg-[color:var(--blue)]',
                    )}
                    aria-hidden
                  />
                  <GripVertical
                    className="relative size-3.5 text-[color:var(--t3)] opacity-50 transition-opacity group-hover:opacity-100 group-hover:text-[color:var(--blue)] group-focus-visible:opacity-100"
                    aria-hidden
                  />
                </div>

                {activeBlock ? (
                  <LiveLessonPreview
                    block={activeBlock}
                    draftContent={draftContent}
                    moduleId={moduleId}
                    courseId={courseId}
                    moduleTitle={editorModule?.title ?? null}
                    onRegisterTutorNav={registerTutorNav}
                    onLessonContentGenerated={handleLessonContentGenerated}
                    className="min-w-0"
                    style={{ width: `${100 - editorSplitPct}%`, flex: '0 0 auto' }}
                  />
                ) : (
                  <div
                    className="flex min-w-0 items-center justify-center bg-[color:var(--bg)] text-sn-base text-[color:var(--t2)]"
                    style={{ width: `${100 - editorSplitPct}%`, flex: '0 0 auto' }}
                  >
                    Preview
                  </div>
                )}
              </div>

              {(prevLesson || nextLesson || nextModule) && activeBlock ? (
                <footer className="flex shrink-0 items-center justify-between gap-3 bg-[color:var(--bg)] px-4 py-2.5">
                  {prevLesson || tutorPageLabel ? (
                    <button
                      type="button"
                      onClick={handlePreviewBack}
                      disabled={!prevLesson && !tutorPageLabel}
                      className="inline-flex h-9 shrink-0 items-center rounded-lg px-3 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)] disabled:opacity-40"
                    >
                      Back
                    </button>
                  ) : (
                    <span />
                  )}
                  <span className="shrink-0 text-sn-xs tabular-nums text-[color:var(--t3)]">
                    {tutorPageLabel ?? `${activeIndex + 1} / ${sortedBlocks.length}`}
                  </span>
                  {nextLesson || tutorContinueLabel ? (
                    <button
                      type="button"
                      onClick={handlePreviewContinue}
                      className="inline-flex h-9 shrink-0 items-center rounded-lg px-3 text-sn-sm font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
                    >
                      Continue
                    </button>
                  ) : nextModule ? (
                    <Link
                      href={libraryModuleEditorHref(nextModule.id, courseId)}
                      data-editor-guard="handled"
                      onClick={(event) =>
                        guardLinkNavigation(
                          event,
                          libraryModuleEditorHref(nextModule.id, courseId),
                        )
                      }
                      className="inline-flex h-9 shrink-0 items-center rounded-lg bg-[color:var(--blue)] px-4 text-sn-sm font-semibold text-[color:var(--color-primary-text)] transition-opacity hover:opacity-90"
                    >
                      Continue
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
          <div
            className="fixed inset-0 z-[120]"
            role="dialog"
            aria-modal="true"
            aria-label="Ask Hatch"
          >
            <button
              type="button"
              className={cn('absolute inset-0', editorOverlayBackdropClass)}
              aria-label="Close assistant"
              onClick={() => setAiOpen(false)}
            />
            <div className="absolute inset-y-0 right-0 z-10 animate-in fade-in-0 slide-in-from-right-4 duration-200">
              <AISidePanel
                courseId={courseId}
                moduleTitle={editorModule.title}
                onClose={() => setAiOpen(false)}
              />
            </div>
          </div>
        ) : null}
      </div>

      <Dialog open={confirmDialog !== null} onOpenChange={(open) => !open && closeConfirm()}>
        <DialogContent
          overlayClassName="sn-modal-blur-backdrop"
          className="gap-0 overflow-hidden rounded-2xl border-0 bg-[color:var(--s1)] p-0 text-[color:var(--t1)] shadow-[var(--shadow-modal)] ring-1 ring-[color:var(--line)] sm:max-w-[420px]"
        >
          <div className="border-b border-[color:var(--line)] bg-[color:var(--s2)] px-6 pb-5 pt-6">
            <div className="flex items-start gap-3 pr-8">
              <span className="mt-0.5 flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:var(--at)] text-[color:var(--a)] ring-1 ring-[color:var(--ab)]">
                <AlertTriangle className="size-5" aria-hidden />
              </span>
              <DialogHeader className="gap-1.5 space-y-0 text-left">
                <DialogTitle className="text-sn-lg font-semibold tracking-[-0.025em]">
                  {confirmDialog?.title}
                </DialogTitle>
                <DialogDescription className="text-sn-sm leading-relaxed text-[color:var(--t2)]">
                  {confirmDialog?.description}
                </DialogDescription>
              </DialogHeader>
            </div>
          </div>
          <DialogFooter className="!m-0 !gap-2 !rounded-none !border-t !border-[color:var(--line)] !bg-[color:var(--s2)]/40 !p-4 sm:!flex-row sm:!justify-end">
            <Button
              type="button"
              variant="ghost"
              className="h-10 rounded-xl px-4 text-[color:var(--t2)]"
              onClick={closeConfirm}
            >
              Cancel
            </Button>
            <Button
              type="button"
              className="h-10 rounded-xl bg-[color:var(--blue)] px-5 font-semibold text-[color:var(--color-primary-text)] hover:opacity-90"
              onClick={() => confirmDialog?.onConfirm()}
            >
              {confirmDialog?.confirmLabel}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
