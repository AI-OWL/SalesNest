'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Pencil, Trash2, X, Sparkles, Plus, PenLine } from 'lucide-react';
import { Button } from '@/components/ui/button';

interface AdminBlockWrapperProps {
  blockId: string;
  blockType: string;
  onEdit: () => void;
  onDelete: () => void;
  isEditing: boolean;
  onCancelEdit: () => void;
  onAiEdit?: () => void;
  onAddBelow?: () => void;
  children: React.ReactNode;
  editPanel?: React.ReactNode;
}

const BLOCK_TYPE_LABELS: Record<string, string> = {
  intro: 'Introduction',
  read: 'Read',
  quiz: 'Quiz',
  complete: 'Complete',
  activity_so_what: 'So What',
  activity_pitch_judge: 'Pitch Judge',
  activity_prospect_newspaper: 'Prospect Newspaper',
  activity_signal_decoder: 'Signal Decoder',
  activity_call_kill: 'Call Kill',
  activity_objection_autopsy: 'Objection Autopsy',
  activity_qualification_funnel: 'Qualification Funnel',
  activity_linkedin_autopsy: 'LinkedIn Autopsy',
  activity_discovery_call_scanner: 'Discovery Call Scanner',
  arena_intro: 'Arena Intro',
  situation_brief: 'Situation Brief',
  situation_brief_2: 'Situation Brief 2',
  arena_call: 'Arena Call',
  arena_mentor: 'Arena Mentor',
  read_personality_types: 'Read (personality types)',
  note_icp_verify: 'ICP checkpoint',
  note_personality_adapt: 'Personality mindset',
  activity_bridge_builder: 'Bridge Builder',
};

export function AdminBlockWrapper({
  blockId,
  blockType,
  onEdit,
  onDelete,
  isEditing,
  onCancelEdit,
  onAiEdit,
  onAddBelow,
  children,
  editPanel,
}: AdminBlockWrapperProps) {
  const [confirmDelete, setConfirmDelete] = useState(false);

  const handleDelete = () => {
    if (confirmDelete) {
      onDelete();
      setConfirmDelete(false);
    } else {
      setConfirmDelete(true);
    }
  };

  return (
    <div
      className="group relative"
      onMouseLeave={() => setConfirmDelete(false)}
    >
      <div className="min-w-0 flex-1">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
          {BLOCK_TYPE_LABELS[blockType] ?? blockType}
        </span>
        {!isEditing && (
          <Button
            type="button"
            variant="outline"
            size="sm"
            className="h-8 gap-1.5 text-xs"
            onClick={(e) => {
              e.stopPropagation();
              onEdit();
            }}
          >
            <PenLine className="h-3.5 w-3.5" />
            Edit form
          </Button>
        )}
      </div>

      {/* Preview card — read-only; editing is only in the form panel */}
      <div
        className={`relative rounded-2xl border transition-all duration-200 ${
          isEditing
            ? 'border-primary/40 shadow-md shadow-primary/5'
            : 'border-border/40 bg-card/20 hover:border-border/70'
        }`}
      >
        {/* Floating mini toolbar — only in edit mode */}
        <AnimatePresence>
          {isEditing && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="absolute -top-4 left-4 z-30 flex items-center gap-1 rounded-xl border border-border bg-card shadow-elevated px-1.5 py-1"
              onClick={(e) => e.stopPropagation()}
            >
              <button
                type="button"
                onClick={onCancelEdit}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-surface transition-colors"
                title="Close form and return to preview"
              >
                <Pencil className="w-3 h-3" />
                Done
              </button>
              <button
                type="button"
                onClick={onAiEdit}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-muted-foreground hover:text-primary hover:bg-primary/5 transition-colors"
                title="Draft an AI edit instruction"
              >
                <Sparkles className="w-3 h-3" />
                AI edit
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs transition-colors ${
                  confirmDelete
                    ? 'bg-destructive text-destructive-foreground'
                    : 'text-muted-foreground hover:text-destructive hover:bg-destructive/10'
                }`}
                title={confirmDelete ? 'Click again to confirm' : 'Remove block'}
              >
                <Trash2 className="w-3 h-3" />
                Remove
              </button>
              <button
                type="button"
                onClick={onAddBelow}
                className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-xs text-muted-foreground hover:text-foreground hover:bg-surface transition-colors"
                title="Add block below"
              >
                <Plus className="w-3 h-3" />
                Add below
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Block card preview */}
        <div className="p-4 sm:p-5">
          {children}
        </div>
      </div>

      {/* Inline editor panel — expands below preview */}
      <AnimatePresence>
        {isEditing && editPanel && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            className="overflow-hidden"
          >
            <div className="sn-scrollbar-none mt-4 max-h-[min(72vh,760px)] overflow-y-auto rounded-2xl border border-primary/25 bg-muted/15 p-1 shadow-sm sm:p-1.5">
              <div className="rounded-xl bg-card/95 p-4 sm:p-5">
                <div className="mb-4 flex items-center justify-between gap-3 border-b border-border/50 pb-3">
                  <span className="text-sm font-semibold text-foreground">
                    Block form — {BLOCK_TYPE_LABELS[blockType] ?? blockType}
                  </span>
                  <button
                    type="button"
                    onClick={onCancelEdit}
                    className="rounded-lg border border-border/60 bg-background p-2 text-muted-foreground transition-colors hover:border-border hover:text-foreground"
                    title="Close form"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>
                {editPanel}
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
      </div>
    </div>
  );
}
