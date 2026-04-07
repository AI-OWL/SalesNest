'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Pencil, Trash2, X, Sparkles, Plus } from 'lucide-react';

interface AdminBlockWrapperProps {
  blockId: string;
  blockType: string;
  isFirst: boolean;
  isLast: boolean;
  onEdit: () => void;
  onDelete: () => void;
  onMoveUp: () => void;
  onMoveDown: () => void;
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
  isFirst,
  isLast,
  onEdit,
  onDelete,
  onMoveUp,
  onMoveDown,
  isEditing,
  onCancelEdit,
  onAiEdit,
  onAddBelow,
  children,
  editPanel,
}: AdminBlockWrapperProps) {
  const [isHovered, setIsHovered] = useState(false);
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
      className="relative group"
      onMouseEnter={() => setIsHovered(true)}
      onMouseLeave={() => {
        setIsHovered(false);
        setConfirmDelete(false);
      }}
    >
      {/* Block type — subtle; full label on hover */}
      <div className="mb-1.5 flex items-center gap-2 opacity-60 transition-opacity group-hover:opacity-100">
        <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
          {BLOCK_TYPE_LABELS[blockType] ?? blockType}
        </span>
      </div>

      {/* Preview card with hover border */}
      <div
        className={`relative rounded-2xl border transition-all duration-200 ${
          isEditing
            ? 'border-primary/40 shadow-md shadow-primary/5'
            : 'border-border/30 hover:border-border/60'
        }`}
        onClick={() => {
          if (!isEditing) onEdit();
        }}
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
                title="Close edit mode"
              >
                <Pencil className="w-3 h-3" />
                Edit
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
            <div className="mt-3 p-5 rounded-xl border border-primary/20 bg-card">
              <div className="flex items-center justify-between mb-4">
                <span className="text-sm font-semibold text-foreground">
                  Edit {BLOCK_TYPE_LABELS[blockType] ?? 'Block'}
                </span>
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground shadow-sm transition-colors"
                  title="Close editor"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
              {editPanel}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
