'use client';

import { useEffect, useLayoutEffect, useState, useMemo, useCallback, useRef } from 'react';
import Link from 'next/link';
import {
  ArrowLeft,
  Loader2,
  RefreshCw,
  Check,
  Sparkles,
  X,
} from 'lucide-react';
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import { HatchCourseEnrollModal } from '@/components/library/HatchCourseEnrollModal';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { cn } from '@/lib/utils';
import { libraryCourseDetailHref } from '@/lib/library/moduleEditorHref';
import { pickEditorModule } from '@/lib/hatch/pickEditorModule';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { ContentBlockEditor } from './ContentBlockEditor';
import { blockLabel } from './moduleStepLabels';
import {
  editorOutlineBtnClass,
  editorGhostBtnClass,
  editorPrimaryBtnClass,
  moduleEditorMetaLabel,
  moduleEditorDetailPanelClass,
  moduleEditorDetailPanelWidth,
} from './adminEditorStyles';
import { ModuleAiChat } from './ModuleAiChat';
import { AdminModuleLearnerView } from './AdminModuleLearnerView';
import { ModuleEditorStepsSidebar, AddStepMenu } from './ModuleEditorStepsSidebar';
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
      className="flex h-full min-h-0 w-[min(100%,380px)] shrink-0 flex-col border-l border-[color:var(--line)] bg-[color:var(--bg)]"
      aria-label="Hatch assistant"
    >
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[color:var(--line)] px-4 py-3">
        <p className="text-[13px] font-medium text-[color:var(--t1)]">Assistant</p>
        <button
          type="button"
          onClick={onClose}
          className="flex size-7 items-center justify-center rounded-md text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
          aria-label="Close assistant"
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
  const [deleteConfirm, setDeleteConfirm] = useState<{ blockId: string; title: string } | null>(null);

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
  }, [moduleId, courseId, course?.id, fetchModule]);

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

  const requestDeleteBlock = useCallback(
    (blockId: string) => {
      const block = sortedBlocks.find((b) => b.id === blockId);
      if (!block) return;
      setDeleteConfirm({
        blockId,
        title: stepDisplayTitle(block.content, block.block_type),
      });
    },
    [sortedBlocks],
  );

  const handleDeleteBlock = useCallback(
    async (blockId: string) => {
      await deleteContentBlock(moduleId, blockId);
      if (editingBlockId === blockId) setEditingBlockId(null);
      setDeleteConfirm(null);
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
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)] antialiased [font-family:var(--font-inter),system-ui,sans-serif]">
      {addBlockPending && (
        <div
          className="fixed inset-0 z-[250] flex items-center justify-center bg-[color:var(--bg)]/90"
          role="alertdialog"
          aria-busy="true"
          aria-live="polite"
          aria-labelledby="add-block-progress-title"
        >
          <div className="mx-4 flex w-full max-w-sm flex-col items-center rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] p-8 text-center">
            <UniqueLoading variant="morph" size="md" />
            <p id="add-block-progress-title" className="mt-4 text-[15px] font-medium text-[color:var(--t1)]">
              Adding lesson…
            </p>
            <p className="mt-1 text-[13px] text-[color:var(--t2)]">{addBlockPending.label}</p>
          </div>
        </div>
      )}

      <header className="shrink-0 border-b border-[color:var(--line)]">
        <div className={cn('mx-auto w-full px-6 py-4', WORKSPACE_CONTENT_MAX)}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Link
              href={courseDetailHref}
              className="inline-flex items-center gap-1.5 text-[13px] text-[color:var(--t2)] transition-colors hover:text-[color:var(--t1)]"
            >
              <ArrowLeft className="size-3.5" aria-hidden />
              {course?.title?.trim() || 'Back'}
            </Link>

            <div className="flex flex-wrap items-center gap-2">
              {saving ? (
                <span className={cn(moduleEditorMetaLabel, 'inline-flex items-center gap-1.5')}>
                  <Loader2 className="size-3 animate-spin" aria-hidden />
                  Saving
                </span>
              ) : showSaved ? (
                <span className="inline-flex items-center gap-1 text-[12px] text-[color:var(--g)]">
                  <Check className="size-3.5" aria-hidden />
                  Saved
                </span>
              ) : null}

              <button
                type="button"
                onClick={() => {
                  setAdminView(adminView === 'learner' ? 'editor' : 'learner');
                  if (adminView === 'editor') setEditingBlockId(null);
                }}
                className={editorOutlineBtnClass}
              >
                {adminView === 'learner' ? 'Edit' : 'Preview'}
              </button>
              <button type="button" onClick={() => setEnrollOpen(true)} className={editorOutlineBtnClass}>
                Assign
              </button>
              <button
                type="button"
                onClick={handleStatusToggle}
                className={cn(
                  editorOutlineBtnClass,
                  status === 'ready' && 'border-[color:var(--gb)] text-[color:var(--g)]',
                )}
              >
                {status === 'ready' ? 'Ready' : 'Mark ready'}
              </button>
              <button
                type="button"
                onClick={() => setAiOpen((o) => !o)}
                aria-label="Assistant"
                aria-pressed={aiOpen}
                className={cn(editorOutlineBtnClass, 'px-2.5', aiOpen && 'bg-[color:var(--s2)]')}
              >
                <Sparkles className="size-3.5" aria-hidden />
              </button>
            </div>
          </div>

          <textarea
            ref={titleRef}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Module title"
            rows={1}
            className="mt-4 w-full resize-none bg-transparent text-[22px] font-semibold leading-tight text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
          />
          <textarea
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Add a short description"
            rows={1}
            className="mt-1 w-full max-w-xl resize-none bg-transparent text-[14px] leading-relaxed text-[color:var(--t2)] outline-none placeholder:text-[color:var(--t3)]"
          />
          <p className={cn(moduleEditorMetaLabel, 'mt-2')}>
            {sortedBlocks.length} {sortedBlocks.length === 1 ? 'lesson' : 'lessons'}
            <span className="mx-1.5 text-[color:var(--line2)]">·</span>
            {status === 'ready' ? 'Ready' : 'Draft'}
          </p>
        </div>
      </header>

      <div className="flex min-h-0 flex-1 overflow-hidden">
        <div className="flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
          {adminView === 'learner' ? (
            <div className={cn('mx-auto min-h-0 w-full flex-1 overflow-hidden px-6 py-4', WORKSPACE_CONTENT_MAX)}>
              <AdminModuleLearnerView
                moduleId={moduleId}
                courseId={courseId}
                embedded
                onExitLearnerView={() => setAdminView('editor')}
              />
            </div>
          ) : sortedBlocks.length === 0 ? (
            <div className="flex flex-1 flex-col items-center justify-center px-6 py-16 text-center">
              <p className="text-[15px] font-medium text-[color:var(--t1)]">No lessons yet</p>
              <p className="mt-1 max-w-sm text-[14px] text-[color:var(--t2)]">
                Generate content from your course DNA, or add lessons manually.
              </p>
              <div className="mt-6 flex flex-wrap items-center justify-center gap-2">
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
          ) : (
            <div
              className={cn(
                'mx-auto flex min-h-0 w-full flex-1 gap-6 overflow-hidden px-6',
                WORKSPACE_CONTENT_MAX,
              )}
            >
              <ModuleEditorStepsSidebar
                steps={sortedBlocks}
                activeStepId={editingBlockId}
                onSelect={setEditingBlockId}
                onAdd={(type) => handleAddBlock(type, sortedBlocks.length - 1)}
                onDeleteRequest={requestDeleteBlock}
              />

              <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
                <main className="min-h-0 flex-1 overflow-y-auto p-6 sn-scrollbar-none">
                  {activeBlock ? (
                    <div
                      className={cn(
                        'mx-auto px-6 py-6 sm:px-8 sm:py-7',
                        moduleEditorDetailPanelWidth,
                        moduleEditorDetailPanelClass,
                      )}
                    >
                      <ModuleEditorStepHeader
                        blockType={activeBlock.block_type}
                        title={stepDisplayTitle(activeBlock.content, activeBlock.block_type)}
                        stepIndex={sortedBlocks.findIndex((b) => b.id === activeBlock.id) + 1}
                        totalSteps={sortedBlocks.length}
                        onDeleteRequest={() => requestDeleteBlock(activeBlock.id)}
                      />
                      <ContentBlockEditor
                        key={`${activeBlock.id}:${activeBlock.updated_at}`}
                        block={activeBlock}
                        moduleId={moduleId}
                        courseId={courseId}
                      />
                    </div>
                  ) : (
                    <div className="flex h-full min-h-[200px] items-center justify-center text-[14px] text-[color:var(--t3)]">
                      Select a lesson to edit
                    </div>
                  )}
                </main>

                <div className="shrink-0 border-t border-[color:var(--line)] px-6 py-3">
                  <button
                    type="button"
                    onClick={handleRegenerate}
                    disabled={generatingContent}
                    className={cn(editorGhostBtnClass, 'text-[12px] text-[color:var(--t3)]')}
                  >
                    <RefreshCw className={cn('size-3.5', generatingContent && 'animate-spin')} aria-hidden />
                    Regenerate module
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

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

      <ConfirmModal
        open={deleteConfirm !== null}
        onOpenChange={(open) => {
          if (!open) setDeleteConfirm(null);
        }}
        title="Delete lesson?"
        description={
          deleteConfirm
            ? `"${deleteConfirm.title}" will be removed from this module. This cannot be undone.`
            : undefined
        }
        confirmLabel="Delete lesson"
        cancelLabel="Cancel"
        confirmVariant="destructive"
        onConfirm={() => {
          if (deleteConfirm) void handleDeleteBlock(deleteConfirm.blockId);
        }}
      />
    </div>
  );
}
