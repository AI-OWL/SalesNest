'use client';

import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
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
} from 'lucide-react';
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

const ADD_BLOCK_TYPES = [
  { type: 'intro',                           label: 'Introduction'          },
  { type: 'read',                            label: 'Read'                  },
  { type: 'quiz',                            label: 'Quiz'                  },
  { type: 'activity_so_what',                label: 'So What'               },
  { type: 'activity_pitch_judge',            label: 'Pitch Judge'           },
  { type: 'activity_prospect_newspaper',     label: 'Prospect Newspaper'    },
  { type: 'activity_signal_decoder',         label: 'Signal Decoder'        },
  { type: 'activity_call_kill',              label: 'Call Kill'             },
  { type: 'activity_objection_autopsy',      label: 'Objection Autopsy'     },
  { type: 'activity_qualification_funnel',   label: 'Qualification Funnel'  },
  { type: 'activity_linkedin_autopsy',       label: 'LinkedIn Autopsy'      },
  { type: 'activity_discovery_call_scanner', label: 'Discovery Call Scanner'},
  { type: 'read_personality_types',          label: 'Read (personality)'    },
  { type: 'note_icp_verify',                 label: 'ICP checkpoint'        },
  { type: 'note_personality_adapt',          label: 'Personality mindset' },
  { type: 'activity_bridge_builder',         label: 'Bridge Builder'      },
  { type: 'arena_intro',                     label: 'Arena Intro'           },
  { type: 'situation_brief',                 label: 'Situation Brief'       },
  { type: 'situation_brief_2',               label: 'Situation Brief 2'     },
  { type: 'arena_call',                      label: 'Arena Call'            },
  { type: 'arena_mentor',                    label: 'Arena Mentor'          },
  { type: 'complete',                        label: 'Complete'              },
] as const;

// ─── Add Block Button ─────────────────────────────────────────────────────────
function AddBlockButton({ onAdd }: { onAdd: (blockType: string) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative flex items-center justify-center py-1.5">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative flex items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium text-muted-foreground transition-colors hover:bg-muted/60 hover:text-foreground"
      >
        <Plus className="h-3 w-3 opacity-70" />
        Add block
      </button>

      {open && (
        <>
          <div className="fixed inset-0 z-30" onClick={() => setOpen(false)} />
          <div
            className="absolute left-1/2 -translate-x-1/2 z-40 rounded-2xl border p-1.5"
            style={{
              top: 'calc(100% + 4px)',
              width: 340,
              background: 'hsl(var(--card))',
              borderColor: 'rgba(255,255,255,0.1)',
              boxShadow: '0 24px 60px rgba(0,0,0,0.65)',
            }}
          >
            <div className="grid grid-cols-2 gap-0.5 max-h-72 overflow-y-auto">
              {ADD_BLOCK_TYPES.map(({ type, label }) => (
                <button
                  key={type}
                  type="button"
                  onClick={() => { onAdd(type); setOpen(false); }}
                  className="flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-left transition-colors hover:bg-white/[0.05]"
                >
                  <span className="text-xs font-medium text-foreground">{label}</span>
                </button>
              ))}
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              className="mt-1 w-full rounded-xl py-1.5 text-xs text-muted-foreground transition-colors hover:bg-white/[0.04]"
            >
              Cancel
            </button>
          </div>
        </>
      )}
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
    <div className="flex w-[min(100%,360px)] shrink-0 flex-col overflow-hidden border-l border-border/40 bg-muted/20">
      <div className="flex shrink-0 items-center justify-between gap-2 border-b border-border/40 px-3 py-2.5">
        <div className="flex min-w-0 items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
          <span className="truncate text-xs font-semibold text-foreground">AI assistant</span>
          <span
            className="h-1.5 w-1.5 shrink-0 rounded-full bg-emerald-500/90"
            title="Ready"
            aria-hidden
          />
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
          aria-label="Close AI panel"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="min-h-0 flex-1 overflow-hidden [&>div>div:first-child]:hidden">
        <ModuleAiChat courseId={courseId} moduleTitle={moduleTitle} />
      </div>
    </div>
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
    reorderBlocks,
    generateContent,
  } = useHatchCourseStore();

  const [title, setTitle]                                   = useState('');
  const [description, setDescription]                       = useState('');
  const [status, setStatus]                                 = useState('draft');
  const [editingBlockId, setEditingBlockId]                 = useState<string | null>(null);
  const [selectedBlockId, setSelectedBlockId]               = useState<string | null>(null);
  const [showAddBelowForBlockId, setShowAddBelowForBlockId] = useState<string | null>(null);
  const [showHistory, setShowHistory]                       = useState(false);
  const [aiOpen, setAiOpen]                                 = useState(false);
  const [showSaved, setShowSaved]                           = useState(false);
  const [adminView, setAdminView]                           = useState<'editor' | 'learner'>('editor');

  const debouncedTitle       = useDebounce(title, 800);
  const debouncedDescription = useDebounce(description, 800);
  const hasSynced            = useRef(false);
  const serverValues         = useRef({ title: '', description: '' });

  useEffect(() => { fetchModule(moduleId); }, [moduleId, fetchModule]);

  useEffect(() => {
    if (!currentModule) return;
    setTitle(currentModule.title);
    setDescription(currentModule.description ?? '');
    setStatus(currentModule.status);
    serverValues.current = { title: currentModule.title, description: currentModule.description ?? '' };
    hasSynced.current = true;
  }, [currentModule]);

  useEffect(() => {
    if (!hasSynced.current || !debouncedTitle) return;
    const titleChanged = debouncedTitle !== serverValues.current.title;
    const descChanged  = (debouncedDescription || null) !== (serverValues.current.description || null);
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
    [currentModule?.content_blocks],
  );

  const adaptedBlocks = useMemo(
    () => sortedBlocks.map((cb) => ({
      original: cb,
      adapted: adaptBlock({
        id:          cb.id,
        block_type:  cb.block_type,
        order_index: cb.order_index,
        title:       null,
        content:     cb.content,
      }),
    })),
    [sortedBlocks],
  );

  const handleStatusToggle = async () => {
    const next = status === 'ready' ? 'draft' : 'ready';
    setStatus(next);
    await updateModule(courseId, moduleId, { status: next });
  };

  const handleAddBlock = useCallback(
    async (blockType: string, afterIndex: number) => {
      await addContentBlock(moduleId, {
        block_type:  blockType,
        order_index: afterIndex + 1,
        content:     {},
      });
    },
    [moduleId, addContentBlock],
  );

  const handleDeleteBlock = useCallback(
    async (blockId: string) => {
      await deleteContentBlock(moduleId, blockId);
      if (selectedBlockId === blockId) setSelectedBlockId(null);
      if (editingBlockId  === blockId) setEditingBlockId(null);
    },
    [moduleId, deleteContentBlock, selectedBlockId, editingBlockId],
  );

  const handleMoveBlock = useCallback(
    async (blockIndex: number, direction: 'up' | 'down') => {
      const swapIndex = direction === 'up' ? blockIndex - 1 : blockIndex + 1;
      if (swapIndex < 0 || swapIndex >= sortedBlocks.length) return;
      const items = sortedBlocks.map((b, i) => {
        if (i === blockIndex) return { id: b.id, order_index: sortedBlocks[swapIndex].order_index };
        if (i === swapIndex)  return { id: b.id, order_index: sortedBlocks[blockIndex].order_index };
        return { id: b.id, order_index: b.order_index };
      });
      await reorderBlocks(moduleId, items);
    },
    [sortedBlocks, moduleId, reorderBlocks],
  );

  if (!currentModule) {
    return (
      <div className="flex min-h-[400px] items-center justify-center">
        <Loader2 className="h-6 w-6 animate-spin text-primary" />
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-hidden">

      {/* ── TOP BAR ───────────────────────────────────────────────────────── */}
      <header className="flex shrink-0 flex-col gap-2 border-b border-border/50 bg-background/95 px-4 py-3 backdrop-blur-sm sm:flex-row sm:items-center sm:justify-between sm:gap-4">
        <div className="flex min-w-0 flex-1 flex-col gap-1.5 sm:flex-row sm:items-center sm:gap-3">
          <div className="flex min-w-0 items-center gap-2">
            <Link
              href="/hatch/admin/course"
              className="flex shrink-0 items-center gap-1 rounded-md px-1.5 py-1 text-xs text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Course</span>
            </Link>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Module title"
              className="min-w-0 flex-1 bg-transparent text-base font-semibold tracking-tight text-foreground outline-none placeholder:text-muted-foreground/40 sm:text-sm"
            />
          </div>
          <div className="flex items-center gap-2 pl-0 sm:pl-0">
            {saving && (
              <span className="flex items-center gap-1 text-[10px] text-muted-foreground">
                <Loader2 className="h-2.5 w-2.5 animate-spin" /> Saving
              </span>
            )}
            {!saving && showSaved && (
              <span className="flex items-center gap-1 text-[10px] text-emerald-600 dark:text-emerald-400">
                <Check className="h-2.5 w-2.5" /> Saved
              </span>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 sm:justify-end">
          <div
            className="flex rounded-lg border border-border/50 bg-muted/25 p-0.5"
            role="group"
            aria-label="Preview mode"
          >
            <button
              type="button"
              onClick={() => {
                setAdminView('editor');
                setEditingBlockId(null);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors',
                adminView === 'editor'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Pencil className="h-3.5 w-3.5" />
              Editor
            </button>
            <button
              type="button"
              onClick={() => {
                setAdminView('learner');
                setEditingBlockId(null);
              }}
              className={cn(
                'inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors',
                adminView === 'learner'
                  ? 'bg-background text-foreground shadow-sm'
                  : 'text-muted-foreground hover:text-foreground',
              )}
            >
              <Eye className="h-3.5 w-3.5" />
              Learner
            </button>
          </div>
          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            disabled={adminView === 'learner'}
            className={cn(
              'rounded-md px-2 py-1.5 text-xs font-medium transition-colors hover:bg-muted',
              showHistory ? 'bg-muted text-foreground' : 'text-muted-foreground',
              adminView === 'learner' && 'pointer-events-none opacity-40',
            )}
          >
            History
          </button>
          <button
            type="button"
            onClick={() => generateContent(courseId, moduleId)}
            disabled={generatingContent || adminView === 'learner'}
            className="rounded-md px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground disabled:opacity-50"
          >
            {generatingContent ? 'Regenerating…' : 'Regenerate'}
          </button>
          <button
            type="button"
            onClick={handleStatusToggle}
            className={`rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              status === 'ready'
                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-400'
                : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            {status === 'ready' ? 'Ready' : 'Mark ready'}
          </button>
          <button
            type="button"
            onClick={() => setAiOpen((o) => !o)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1.5 text-xs font-semibold transition-colors ${
              aiOpen ? 'bg-muted text-foreground' : 'text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            <Sparkles className="h-3.5 w-3.5" />
            AI
          </button>
        </div>
      </header>

      {/* ── BODY ──────────────────────────────────────────────────────────── */}
      <div className="flex min-h-0 flex-1 overflow-hidden">

        {/* ── CANVAS ── */}
        <main
          className={cn(
            'min-w-0 flex-1 bg-muted/15',
            adminView === 'learner'
              ? 'flex min-h-0 flex-col overflow-hidden p-3 sm:p-4'
              : 'overflow-y-auto',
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
            <div className="mx-auto max-w-3xl px-4 py-5 sm:px-6">
              {/* Module description — one calm field */}
              <label className="mb-4 block">
                <span className="mb-1.5 block text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Learner summary
                </span>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="Short description learners see before starting this module…"
                  rows={2}
                  className="w-full resize-y rounded-xl border border-border/40 bg-background/80 px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none ring-offset-background transition-shadow placeholder:text-muted-foreground/40 focus:border-border focus:ring-2 focus:ring-ring/20"
                />
              </label>

              {/* Version history (collapsible) */}
              {showHistory && (
                <div className="mb-5">
                  <VersionHistoryPanel courseId={courseId} moduleId={moduleId} />
                </div>
              )}

              {/* Empty state */}
              {adaptedBlocks.length === 0 && (
                <div className="mb-4 flex min-h-[140px] items-center justify-center rounded-xl border border-dashed border-border/50 bg-background/50 px-4 text-center text-sm text-muted-foreground">
                  No blocks yet. Use <span className="font-medium text-foreground/80">Add block</span> below to
                  start.
                </div>
              )}

              {/* Add before first */}
              <AddBlockButton onAdd={(type) => handleAddBlock(type, -1)} />

              {/* Block list */}
              {adaptedBlocks.map(({ original, adapted }, index) => {
                const isEditing = editingBlockId === original.id;
                const isSelected = selectedBlockId === original.id;

                return (
                  <div key={original.id} id={`block-${original.id}`}>
                    <div
                      className="relative rounded-2xl transition-all duration-200 ring-offset-background"
                      style={{
                        outline: isSelected ? '2px solid hsl(var(--primary) / 0.22)' : '2px solid transparent',
                        outlineOffset: 2,
                      }}
                      onClick={() => setSelectedBlockId(original.id)}
                    >
                      <AdminBlockWrapper
                        blockId={original.id}
                        blockType={original.block_type}
                        isFirst={index === 0}
                        isLast={index === adaptedBlocks.length - 1}
                        onEdit={() =>
                          setEditingBlockId((prev) => (prev === original.id ? null : original.id))
                        }
                        onDelete={() => handleDeleteBlock(original.id)}
                        onMoveUp={() => handleMoveBlock(index, 'up')}
                        onMoveDown={() => handleMoveBlock(index, 'down')}
                        isEditing={isEditing}
                        onCancelEdit={() => setEditingBlockId(null)}
                        onAiEdit={() => {
                          const prompt = `Edit the '${original.block_type}' block (block_id=${original.id}) in module '${currentModule.title}'. Keep the same structure but improve clarity.`;
                          window.dispatchEvent(new CustomEvent('hatch-ai-draft', { detail: { text: prompt } }));
                          setAiOpen(true);
                        }}
                        onAddBelow={() => setShowAddBelowForBlockId(original.id)}
                        editPanel={
                          <ContentBlockEditor
                            block={original}
                            moduleId={moduleId}
                            courseId={courseId}
                          />
                        }
                      >
                        <BlockPreview
                          block={adapted}
                          editable={{
                            moduleId,
                            blockId: original.id,
                            blockType: original.block_type,
                            content: original.content ?? null,
                          }}
                          isEditing={isEditing}
                        />
                      </AdminBlockWrapper>
                    </div>

                    {showAddBelowForBlockId === original.id && (
                      <div className="mt-1">
                        <AddBlockButton
                          onAdd={(type) => {
                            handleAddBlock(type, index);
                            setShowAddBelowForBlockId(null);
                          }}
                        />
                      </div>
                    )}

                    <AddBlockButton onAdd={(type) => handleAddBlock(type, index)} />
                  </div>
                );
              })}
            </div>
          )}
        </main>

        {/* AI panel (right) */}
        {aiOpen && (
          <AISidePanel
            courseId={courseId}
            moduleTitle={currentModule.title}
            onClose={() => setAiOpen(false)}
          />
        )}
      </div>

      {/* Floating AI restore pill */}
      {!aiOpen && (
        <button
          type="button"
          onClick={() => setAiOpen(true)}
          className="fixed bottom-6 right-6 z-50 flex items-center gap-2 rounded-full border border-border/60 bg-card px-4 py-2.5 text-xs font-semibold text-foreground shadow-md transition-transform hover:scale-[1.02] active:scale-[0.98]"
        >
          <Sparkles className="h-3.5 w-3.5 text-muted-foreground" />
          Open AI
        </button>
      )}
    </div>
  );
}