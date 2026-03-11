'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Pencil, Trash2, ChevronUp, ChevronDown, X } from 'lucide-react';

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
      {/* Block type label */}
      <div className="flex items-center gap-2 mb-2">
        <span className="text-[10px] font-bold uppercase tracking-wider text-muted-foreground">
          {BLOCK_TYPE_LABELS[blockType] ?? blockType}
        </span>
      </div>

      {/* Preview card with hover border */}
      <div
        className={`relative rounded-2xl border-2 transition-all duration-200 ${
          isEditing
            ? 'border-primary shadow-lg shadow-primary/10'
            : isHovered
              ? 'border-primary/30 shadow-md'
              : 'border-transparent'
        }`}
      >
        {/* Floating toolbar — top right */}
        <AnimatePresence>
          {isHovered && !isEditing && (
            <motion.div
              initial={{ opacity: 0, y: -5 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -5 }}
              className="absolute -top-3 right-3 z-20 flex items-center gap-1 rounded-lg border border-border bg-card shadow-elevated px-1 py-1"
            >
              {!isFirst && (
                <button
                  type="button"
                  onClick={onMoveUp}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-surface transition-colors"
                  title="Move up"
                >
                  <ChevronUp className="w-3.5 h-3.5" />
                </button>
              )}
              {!isLast && (
                <button
                  type="button"
                  onClick={onMoveDown}
                  className="p-1.5 rounded-md text-muted-foreground hover:text-foreground hover:bg-surface transition-colors"
                  title="Move down"
                >
                  <ChevronDown className="w-3.5 h-3.5" />
                </button>
              )}
              <div className="w-px h-4 bg-border mx-0.5" />
              <button
                type="button"
                onClick={onEdit}
                className="p-1.5 rounded-md text-muted-foreground hover:text-primary hover:bg-primary/5 transition-colors"
                title="Edit block"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={handleDelete}
                className={`p-1.5 rounded-md transition-colors ${
                  confirmDelete
                    ? 'text-destructive-foreground bg-destructive'
                    : 'text-muted-foreground hover:text-destructive hover:bg-destructive/10'
                }`}
                title={confirmDelete ? 'Click again to confirm' : 'Delete block'}
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Block card preview */}
        <div className="p-5">
          {children}
        </div>

        {/* Close edit button when editing */}
        {isEditing && (
          <button
            type="button"
            onClick={onCancelEdit}
            className="absolute -top-3 right-3 z-20 p-1.5 rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground shadow-sm transition-colors"
            title="Close editor"
          >
            <X className="w-4 h-4" />
          </button>
        )}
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
              </div>
              {editPanel}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
