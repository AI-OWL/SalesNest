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
  ChevronDown,
  LayoutList,
  SquareStack,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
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

const MODULE_EDITOR_GUIDE_DISMISSED_KEY = 'sn-hatch-module-editor-guide-dismissed';

// ─── Add Block Button ─────────────────────────────────────────────────────────
function AddBlockButton({
  onAdd,
  emphasis = false,
}: {
  onAdd: (blockType: string) => void;
  emphasis?: boolean;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className="relative flex items-center justify-center py-2">
      <Button
        type="button"
        variant={emphasis ? 'default' : 'outline'}
        size="sm"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-haspopup="dialog"
        className={cn(
          'relative gap-1.5 shadow-sm',
          !emphasis && 'border-border/60 bg-background/90',
        )}
      >
        <Plus className="!h-3.5 !w-3.5" />
        Add block
        <ChevronDown
          className={cn('!h-3.5 !w-3.5 opacity-60 transition-transform', open && 'rotate-180')}
        />
      </Button>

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
            <div className="sn-scrollbar-none grid max-h-72 grid-cols-2 gap-0.5 overflow-y-auto">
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
  const [blocksLayout, setBlocksLayout]                   = useState<'all' | 'single'>('all');
  const [singleBlockIndex, setSingleBlockIndex]             = useState(0);
  /** Open by default until the user dismisses (persisted). */
  const [editorTipsOpen, setEditorTipsOpen]                 = useState(false);

  const debouncedTitle       = useDebounce(title, 800);
  const debouncedDescription = useDebounce(description, 800);
  const hasSynced            = useRef(false);
  const serverValues         = useRef({ title: '', description: '' });
  const titleRef             = useRef<HTMLTextAreaElement>(null);

  useEffect(() => { fetchModule(moduleId); }, [moduleId, fetchModule]);

  useEffect(() => {
    try {
      if (localStorage.getItem(MODULE_EDITOR_GUIDE_DISMISSED_KEY) !== '1') {
        setEditorTipsOpen(true);
      }
    } catch {
      setEditorTipsOpen(true);
    }
  }, []);

  const dismissEditorGuide = useCallback(() => {
    setEditorTipsOpen(false);
    try {
      localStorage.setItem(MODULE_EDITOR_GUIDE_DISMISSED_KEY, '1');
    } catch {
      /* ignore */
    }
  }, []);

  useLayoutEffect(() => {
    const el = titleRef.current;
    if (!el) return;
    el.style.height = '0px';
    el.style.height = `${Math.min(el.scrollHeight, 140)}px`;
  }, [title]);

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

  useEffect(() => {
    if (adaptedBlocks.length === 0) {
      setSingleBlockIndex(0);
      return;
    }
    setSingleBlockIndex((i) => Math.min(Math.max(0, i), adaptedBlocks.length - 1));
  }, [adaptedBlocks.length]);

  const activateSingleBlockLayout = useCallback(() => {
    setBlocksLayout('single');
    if (selectedBlockId) {
      const idx = adaptedBlocks.findIndex(({ original }) => original.id === selectedBlockId);
      if (idx >= 0) setSingleBlockIndex(idx);
    }
  }, [adaptedBlocks, selectedBlockId]);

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

  const handleRegenerateFromBlockControls = useCallback(() => {
    if (blocksLayout === 'single') {
      const row = adaptedBlocks[singleBlockIndex];
      if (!row) return;
      void generateContent(courseId, moduleId, row.original.id);
      return;
    }
    void generateContent(courseId, moduleId);
  }, [blocksLayout, adaptedBlocks, singleBlockIndex, courseId, moduleId, generateContent]);

  const editorBlockAt = (index: number) => {
    const row = adaptedBlocks[index];
    if (!row) return null;
    const { original, adapted } = row;
    const isEditing = editingBlockId === original.id;
    const isSelected = selectedBlockId === original.id;
    return (
      <div id={`block-${original.id}`}>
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
            onEdit={() =>
              setEditingBlockId((prev) => (prev === original.id ? null : original.id))
            }
            onDelete={() => handleDeleteBlock(original.id)}
            isEditing={isEditing}
            onCancelEdit={() => setEditingBlockId(null)}
            onAiEdit={() => {
              const prompt = `Edit the '${original.block_type}' block (block_id=${original.id}) in module '${currentModule?.title ?? ''}'. Keep the same structure but improve clarity.`;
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
      </div>
    );
  };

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
      <header className="flex shrink-0 flex-col gap-3 border-b border-border/60 bg-background/95 px-4 py-3 shadow-sm backdrop-blur-md supports-[backdrop-filter]:bg-background/85 sm:px-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Link
            href="/hatch/admin/course"
            className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-transparent px-2 py-1.5 text-xs font-medium text-muted-foreground transition-colors hover:border-border/50 hover:bg-muted/60 hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Course</span>
          </Link>
          <div className="flex flex-wrap items-center justify-end gap-1.5 sm:gap-2">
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
        </div>

        <div className="flex min-w-0 flex-col gap-1.5 sm:flex-row sm:items-start sm:gap-4">
          <div className="min-w-0 flex-1">
            <label htmlFor="admin-module-title" className="sr-only">
              Module title
            </label>
            <textarea
              id="admin-module-title"
              ref={titleRef}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Module title"
              rows={1}
              autoComplete="off"
              className="w-full resize-none overflow-hidden bg-transparent py-0.5 text-base font-semibold leading-snug tracking-tight text-foreground outline-none ring-offset-background placeholder:text-muted-foreground/45 focus-visible:ring-2 focus-visible:ring-ring/20 focus-visible:ring-offset-2 rounded-sm sm:text-[15px]"
            />
          </div>
          <div className="flex shrink-0 items-center gap-2 sm:pt-2">
            {saving && (
              <span className="flex items-center gap-1.5 text-[11px] tabular-nums text-muted-foreground">
                <Loader2 className="h-3 w-3 animate-spin shrink-0" /> Saving
              </span>
            )}
            {!saving && showSaved && (
              <span className="flex items-center gap-1.5 text-[11px] font-medium tabular-nums text-emerald-600 dark:text-emerald-400">
                <Check className="h-3 w-3 shrink-0" /> Saved
              </span>
            )}
          </div>
        </div>

        <p
          className="text-xs leading-relaxed text-muted-foreground"
          role="note"
          aria-live="polite"
        >
          {adminView === 'editor' ? (
            <>
              <span className="font-medium text-foreground">Editor:</span> Set the summary and blocks below.
              Use <span className="font-medium text-foreground">Learner</span> when you want to preview the rep
              experience.
            </>
          ) : (
            <>
              <span className="font-medium text-foreground">Learner:</span> Preview only — go back to{' '}
              <span className="font-medium text-foreground">Editor</span> to change content or order.
            </>
          )}
        </p>
      </header>

      {/* ── BODY ──────────────────────────────────────────────────────────── */}
      <div className="flex min-h-0 flex-1 overflow-hidden">

        {/* ── CANVAS ── */}
        <main
          className={cn(
            'min-w-0 flex-1 bg-muted/15',
            adminView === 'learner'
              ? 'flex min-h-0 flex-col overflow-hidden p-3 sm:p-4'
              : 'sn-scrollbar-none overflow-y-auto overflow-x-hidden',
          )}
        >
          {adminView === 'learner' ? (
            <AdminModuleLearnerView
              moduleId={moduleId}
              courseId={courseId}
              embedded
              onExitLearnerView={() => setAdminView('editor')}
              onOpenAi={() => setAiOpen(true)}
            />
          ) : (
            <div className="mx-auto max-w-3xl px-4 py-6 pb-28 sm:px-6 sm:pb-32">
              <div
                className="mb-5 overflow-hidden rounded-2xl border border-border/50 bg-card/90 shadow-sm"
                role="region"
                aria-label="Editor instructions"
              >
                <button
                  type="button"
                  onClick={() => setEditorTipsOpen((o) => !o)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-muted/25 sm:px-5"
                  aria-expanded={editorTipsOpen}
                >
                  <span
                    className="mt-0.5 h-1.5 w-1.5 shrink-0 rounded-full bg-hatchFlow-accent"
                    aria-hidden
                  />
                  <div className="min-w-0 flex-1">
                    <p className="text-xs font-semibold text-foreground">Editor tips</p>
                    {!editorTipsOpen && (
                      <p className="mt-0.5 text-[11px] leading-snug text-muted-foreground">
                        1) Summary &amp; blocks · 2) Edit on each block · 3) Learner to preview
                      </p>
                    )}
                  </div>
                  <ChevronDown
                    className={cn(
                      'h-4 w-4 shrink-0 text-muted-foreground transition-transform duration-200',
                      editorTipsOpen && 'rotate-180',
                    )}
                    aria-hidden
                  />
                </button>
                {editorTipsOpen && (
                  <div className="border-t border-border/40 px-4 pb-4 pt-3 sm:px-5">
                    <ul className="list-none space-y-2.5 text-xs leading-relaxed text-muted-foreground">
                      <li className="flex gap-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-bold text-primary">
                          1
                        </span>
                        <span>
                          <span className="font-medium text-foreground">Title</span> (above) and{' '}
                          <span className="font-medium text-foreground">learner summary</span> save automatically
                          when you pause typing.
                        </span>
                      </li>
                      <li className="flex gap-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-bold text-primary">
                          2
                        </span>
                        <span>
                          Click a block to select it, then open <span className="font-medium text-foreground">Edit</span>{' '}
                          to change fields. <span className="font-medium text-foreground">Add block</span> inserts
                          steps in the lesson flow.
                        </span>
                      </li>
                      <li className="flex gap-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-bold text-primary">
                          3
                        </span>
                        <span>
                          <span className="font-medium text-foreground">One at a time</span> focuses a single step;{' '}
                          <span className="font-medium text-foreground">All blocks</span> shows everything.{' '}
                          <span className="font-medium text-foreground">Regenerate</span> rebuilds AI content for
                          what you see.
                        </span>
                      </li>
                      <li className="flex gap-2">
                        <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-primary/15 text-[10px] font-bold text-primary">
                          4
                        </span>
                        <span>
                          Use <span className="font-medium text-foreground">Learner</span> to preview like a rep.{' '}
                          <span className="font-medium text-foreground">AI</span> helps draft edits.
                        </span>
                      </li>
                    </ul>
                    <div className="mt-4 flex flex-wrap gap-2">
                      <Button type="button" variant="secondary" size="sm" className="h-8 text-xs" onClick={dismissEditorGuide}>
                        Got it — hide this guide
                      </Button>
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        className="h-8 text-xs text-muted-foreground"
                        onClick={() => setEditorTipsOpen(false)}
                      >
                        Collapse
                      </Button>
                    </div>
                  </div>
                )}
              </div>

              {/* Module description — one calm field */}
              <label className="mb-5 block rounded-2xl border border-border/40 bg-card/40 p-4 shadow-sm">
                <span className="mb-2 block text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                  Learner summary
                </span>
                <textarea
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="One or two sentences: what learners will do in this module (they see this before starting)."
                  rows={3}
                  className="sn-scrollbar-none w-full resize-y rounded-xl border border-border/30 bg-background/90 px-3 py-2.5 text-sm leading-relaxed text-foreground outline-none ring-offset-background transition-shadow placeholder:text-muted-foreground/45 focus:border-primary/30 focus:ring-2 focus:ring-ring/20"
                />
              </label>

              {/* Version history (collapsible) */}
              {showHistory && (
                <div className="mb-5">
                  <VersionHistoryPanel courseId={courseId} moduleId={moduleId} />
                </div>
              )}

              {/* One block vs all blocks + regenerate */}
              <div className="mb-5 rounded-2xl border border-border/40 bg-card/50 p-3 shadow-sm sm:p-4">
                <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                    Block list
                  </span>
                  <p className="text-[11px] text-muted-foreground sm:max-w-[55%] sm:text-right">
                    {blocksLayout === 'single'
                      ? 'Focus one step at a time; regenerate targets the block on screen.'
                      : 'See the full module; regenerate rebuilds content for every block.'}
                  </p>
                </div>
                <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between">
                  <div
                    className="flex w-full rounded-lg border border-border/50 bg-muted/20 p-0.5 sm:w-auto"
                    role="group"
                    aria-label="Show one block or all blocks"
                  >
                    <button
                      type="button"
                      onClick={activateSingleBlockLayout}
                      className={cn(
                        'inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors sm:flex-initial sm:px-2.5 sm:py-1.5',
                        blocksLayout === 'single'
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <SquareStack className="h-3.5 w-3.5" />
                      One at a time
                    </button>
                    <button
                      type="button"
                      onClick={() => setBlocksLayout('all')}
                      className={cn(
                        'inline-flex flex-1 items-center justify-center gap-1.5 rounded-md px-3 py-2 text-xs font-semibold transition-colors sm:flex-initial sm:px-2.5 sm:py-1.5',
                        blocksLayout === 'all'
                          ? 'bg-background text-foreground shadow-sm'
                          : 'text-muted-foreground hover:text-foreground',
                      )}
                    >
                      <LayoutList className="h-3.5 w-3.5" />
                      All blocks
                    </button>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={handleRegenerateFromBlockControls}
                    disabled={
                      generatingContent ||
                      (blocksLayout === 'single' && adaptedBlocks.length === 0)
                    }
                    className="w-full shrink-0 sm:w-auto"
                  >
                    <RefreshCw
                      className={cn('h-3.5 w-3.5', generatingContent && 'animate-spin')}
                    />
                    {generatingContent
                      ? 'Regenerating…'
                      : blocksLayout === 'single'
                        ? 'Regenerate this block'
                        : 'Regenerate entire module'}
                  </Button>
                </div>
              </div>

              {/* Empty state */}
              {adaptedBlocks.length === 0 && (
                <div className="mb-6 flex min-h-[160px] flex-col items-center justify-center gap-4 rounded-2xl border border-dashed border-border/60 bg-muted/10 px-6 py-8 text-center">
                  <p className="max-w-sm text-sm text-muted-foreground">
                    No blocks yet. Add an introduction, readings, activities, or wrap-up steps to build the
                    module flow.
                  </p>
                  <AddBlockButton emphasis onAdd={(type) => handleAddBlock(type, -1)} />
                </div>
              )}

              {blocksLayout === 'single' && adaptedBlocks.length > 0 ? (
                <div className="space-y-8">
                  <div className="flex flex-col items-center gap-2 border-b border-border/30 pb-8">
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                      Insert above
                    </span>
                    <AddBlockButton
                      onAdd={(type) =>
                        handleAddBlock(type, singleBlockIndex <= 0 ? -1 : singleBlockIndex - 1)
                      }
                    />
                    <span className="max-w-xs text-center text-xs text-muted-foreground">
                      New block goes before this step in the flow
                    </span>
                  </div>
                  {editorBlockAt(singleBlockIndex)}
                  <section
                    className="rounded-2xl border border-border/50 bg-card/60 p-5 shadow-sm"
                    aria-label="Add a block or move to another step"
                  >
                    <div className="flex flex-col items-center gap-2 border-b border-border/40 pb-5">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-muted-foreground">
                        Insert below
                      </span>
                      <AddBlockButton onAdd={(type) => handleAddBlock(type, singleBlockIndex)} />
                      <span className="max-w-xs text-center text-xs text-muted-foreground">
                        New block goes after this step in the flow
                      </span>
                    </div>
                    <nav
                      className="mt-5 flex flex-col gap-4 sm:mt-6 sm:flex-row sm:items-center sm:justify-between sm:gap-4"
                      aria-label="Move between blocks"
                    >
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={singleBlockIndex <= 0}
                        onClick={() => setSingleBlockIndex((i) => Math.max(0, i - 1))}
                        className="order-2 h-9 w-full gap-1.5 sm:order-1 sm:w-auto sm:min-w-[7.5rem]"
                      >
                        <ChevronLeft className="h-4 w-4" />
                        Previous
                      </Button>
                      <span className="order-1 flex justify-center sm:order-2 sm:flex-1 sm:px-2">
                        <span className="inline-flex items-center rounded-full border border-border/60 bg-background/90 px-3.5 py-1.5 text-xs font-semibold tabular-nums text-foreground shadow-sm">
                          Block {singleBlockIndex + 1} of {adaptedBlocks.length}
                        </span>
                      </span>
                      <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        disabled={singleBlockIndex >= adaptedBlocks.length - 1}
                        onClick={() =>
                          setSingleBlockIndex((i) => Math.min(adaptedBlocks.length - 1, i + 1))
                        }
                        className="order-3 h-9 w-full gap-1.5 sm:order-3 sm:w-auto sm:min-w-[7.5rem]"
                      >
                        Next
                        <ChevronRight className="h-4 w-4" />
                      </Button>
                    </nav>
                  </section>
                </div>
              ) : (
                <>
                  {adaptedBlocks.length > 0 && (
                    <AddBlockButton onAdd={(type) => handleAddBlock(type, -1)} />
                  )}
                  {adaptedBlocks.map((row, index) => (
                    <Fragment key={row.original.id}>
                      {editorBlockAt(index)}
                      <AddBlockButton onAdd={(type) => handleAddBlock(type, index)} />
                    </Fragment>
                  ))}
                </>
              )}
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

      {/* Floating AI restore pill (editor only) */}
      {adminView === 'editor' && !aiOpen && (
        <button
          type="button"
          onClick={() => setAiOpen(true)}
          className="fixed bottom-6 right-6 z-[100] flex items-center gap-2 rounded-full border border-border/60 bg-card/95 px-4 py-2.5 text-xs font-semibold text-foreground shadow-lg backdrop-blur-sm transition-transform hover:scale-[1.02] active:scale-[0.98] max-sm:bottom-20"
        >
          <Sparkles className="h-3.5 w-3.5 text-muted-foreground" />
          Open AI
        </button>
      )}
    </div>
  );
}