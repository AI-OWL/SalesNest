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
  Sparkles,
  X,
} from 'lucide-react';
import { useDebounce } from '@/lib/hooks/useDebounce';
import { useHatchCourseStore } from '@/store/hatchCourseStore';
import { adaptBlock } from '@/features/hatch-course-rooms/adapter';
import { AdminBlockWrapper } from './AdminBlockWrapper';
import { BlockPreview } from './BlockPreview';
import { ContentBlockEditor } from './ContentBlockEditor';
import { ModuleAiChat } from './ModuleAiChat';
import { VersionHistoryPanel } from './VersionHistoryPanel';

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
    <div className="relative flex items-center justify-center py-2">
      <div className="absolute inset-x-0 top-1/2 -translate-y-1/2 h-px bg-white/5" />
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        className="relative flex items-center gap-1 rounded-full px-3.5 py-1 text-[11px] font-semibold transition-all"
        style={{
          background:  open ? 'hsl(var(--primary) / 0.12)' : 'hsl(var(--card))',
          border:      `1px dashed ${open ? 'hsl(var(--primary) / 0.5)' : 'rgba(255,255,255,0.12)'}`,
          color:       open ? 'hsl(var(--primary))' : 'hsl(var(--muted-foreground))',
        }}
      >
        <Plus className="h-3 w-3" />
        Add Block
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
    <div
      className="flex shrink-0 flex-col overflow-hidden"
      style={{
        width: 380,
        borderLeft: '1px solid hsl(var(--border))',
        background: 'hsl(var(--background))',
      }}
    >
      {/* Header */}
      <div
        className="flex shrink-0 items-center justify-between px-4 py-3"
        style={{ borderBottom: '1px solid hsl(var(--border))' }}
      >
        <div className="flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-primary" />
          <span className="text-sm font-bold text-foreground">AI Editor</span>
          <span className="rounded-full px-1.5 py-0.5 text-[9px] font-bold tracking-wider bg-primary/10 text-primary border border-primary/20">
            LIVE
          </span>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-6 w-6 items-center justify-center rounded-md text-muted-foreground transition-colors hover:text-primary hover:bg-primary/10"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* ModuleAiChat — hide its own internal header to avoid duplicate */}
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
  const [aiOpen, setAiOpen]                                 = useState(true);
  const [showSaved, setShowSaved]                           = useState(false);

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
    <div className="flex flex-col overflow-hidden" style={{ height: 'calc(100vh - 120px)' }}>

      {/* ── TOP BAR ───────────────────────────────────────────────────────── */}
      <div
        className="flex shrink-0 items-center justify-between px-5 py-2.5"
        style={{ borderBottom: '1px solid hsl(var(--border))', background: 'hsl(var(--background))' }}
      >
        {/* Left: back + inline title + save indicator */}
        <div className="flex min-w-0 flex-1 items-center gap-3">
          <Link
            href="/hatch/admin/course"
            className="flex shrink-0 items-center gap-1.5 text-xs text-muted-foreground transition-opacity hover:opacity-80"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Back
          </Link>
          <div className="h-4 w-px shrink-0 bg-border" />
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Module title"
            className="min-w-0 flex-1 truncate bg-transparent text-sm font-semibold text-foreground outline-none placeholder:text-muted-foreground/30"
          />
          {saving && (
            <span className="flex shrink-0 items-center gap-1 text-[10px] text-muted-foreground">
              <Loader2 className="h-2.5 w-2.5 animate-spin" /> Saving
            </span>
          )}
          {!saving && showSaved && (
            <span className="flex shrink-0 items-center gap-1 text-[10px] text-emerald-500">
              <Check className="h-2.5 w-2.5" /> Saved
            </span>
          )}
        </div>

        {/* Right: action buttons */}
        <div className="flex shrink-0 items-center gap-2">
          <button
            type="button"
            onClick={() => setShowHistory((s) => !s)}
            className={`flex h-7 w-7 items-center justify-center rounded-lg transition-colors hover:bg-muted ${showHistory ? 'text-primary' : 'text-muted-foreground'}`}
            title="Version history"
          >
            <History className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => generateContent(courseId, moduleId)}
            disabled={generatingContent}
            className="flex items-center gap-1.5 rounded-lg border border-border bg-transparent px-3 py-1.5 text-xs font-semibold text-muted-foreground transition-all hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw className={`h-3 w-3 ${generatingContent ? 'animate-spin' : ''}`} />
            {generatingContent ? 'Regenerating…' : 'Regenerate'}
          </button>

          <button
            type="button"
            onClick={handleStatusToggle}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              status === 'ready'
                ? 'bg-emerald-500/10 text-emerald-500 border border-emerald-500/30'
                : 'border border-border text-muted-foreground hover:bg-muted'
            }`}
          >
            <CheckCircle2 className="h-3 w-3" />
            {status === 'ready' ? 'Ready' : 'Mark Ready'}
          </button>

          <button
            type="button"
            onClick={() => setAiOpen((o) => !o)}
            className={`flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all ${
              aiOpen
                ? 'bg-primary/10 text-primary border border-primary/30'
                : 'border border-border text-muted-foreground hover:bg-muted hover:text-foreground'
            }`}
          >
            <Sparkles className="h-3 w-3" />
            AI Editor
          </button>
        </div>
      </div>

      {/* ── BODY ──────────────────────────────────────────────────────────── */}
      <div className="flex min-h-0 flex-1 overflow-hidden">

        {/* ── CANVAS ── */}
        <main className="min-w-0 flex-1 overflow-y-auto bg-background">
          <div className="mx-auto max-w-3xl px-6 py-6">

            {/* Module description */}
            <div className="mb-5 rounded-2xl border border-border/50 bg-card/30 px-5 py-4">
              <textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Module description…"
                rows={2}
                className="w-full resize-none bg-transparent text-sm text-muted-foreground outline-none placeholder:text-muted-foreground/30"
              />
            </div>

            {/* Version history (collapsible) */}
            {showHistory && (
              <div className="mb-5">
                <VersionHistoryPanel courseId={courseId} moduleId={moduleId} />
              </div>
            )}

            {/* Empty state */}
            {adaptedBlocks.length === 0 && (
              <div className="flex min-h-[200px] items-center justify-center rounded-2xl border-2 border-dashed border-border text-sm text-muted-foreground">
                No blocks yet — add one below.
              </div>
            )}

            {/* Add before first */}
            <AddBlockButton onAdd={(type) => handleAddBlock(type, -1)} />

            {/* Block list */}
            {adaptedBlocks.map(({ original, adapted }, index) => {
              const isEditing  = editingBlockId === original.id;
              const isSelected = selectedBlockId === original.id;

              return (
                <div key={original.id} id={`block-${original.id}`}>

                  <div
                    className="relative transition-all duration-200"
                    style={{
                      borderRadius: 16,
                      outline: isSelected ? '2px solid hsl(var(--primary) / 0.33)' : '2px solid transparent',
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
                        setEditingBlockId((prev) => prev === original.id ? null : original.id)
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
                          blockId:   original.id,
                          blockType: original.block_type,
                          content:   original.content ?? null,
                        }}
                        isEditing={isEditing}
                      />
                    </AdminBlockWrapper>
                  </div>

                  {/* Add below (from toolbar "Add below" button) */}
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

                  {/* Divider add button between every block */}
                  <AddBlockButton onAdd={(type) => handleAddBlock(type, index)} />
                </div>
              );
            })}
          </div>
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
          className="fixed bottom-5 right-5 z-50 flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-lg transition-transform hover:scale-105 active:scale-95"
          style={{ boxShadow: '0 8px 28px hsl(var(--primary) / 0.4)' }}
        >
          <Sparkles className="h-3.5 w-3.5" />
          AI Editor
        </button>
      )}
    </div>
  );
}