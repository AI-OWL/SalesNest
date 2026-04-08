'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Pencil, Trash2, X, Sparkles, Plus, ChevronDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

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

const BLOCK_TYPE_EMOJIS: Record<string, string> = {
  intro: '📖',
  read: '📄',
  quiz: '✓',
  complete: '🎯',
  activity_so_what: '🤔',
  activity_pitch_judge: '⚖️',
  activity_prospect_newspaper: '📰',
  activity_signal_decoder: '🔍',
  activity_call_kill: '☎️',
  activity_objection_autopsy: '🔬',
  activity_qualification_funnel: '🎯',
  activity_linkedin_autopsy: '🔗',
  activity_discovery_call_scanner: '📞',
  arena_intro: '🏟️',
  situation_brief: '📋',
  situation_brief_2: '📋',
  arena_call: '🎤',
  arena_mentor: '👨‍🏫',
  read_personality_types: '🧠',
  note_icp_verify: '✓',
  note_personality_adapt: '🎭',
  activity_bridge_builder: '🌉',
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
  const [showActions, setShowActions] = useState(false);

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
      className="group relative mb-6"
      onMouseLeave={() => {
        setConfirmDelete(false);
        if (!isEditing) setShowActions(false);
      }}
      onMouseEnter={() => !isEditing && setShowActions(true)}
    >
      {/* Block header - cleaner design */}
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-3">
          {/* Icon badge */}
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-muted/50 text-xl shadow-sm">
            {BLOCK_TYPE_EMOJIS[blockType] || '📦'}
          </div>
          {/* Label */}
          <div>
            <h3 className="text-sm font-semibold text-foreground">
              {BLOCK_TYPE_LABELS[blockType] ?? blockType}
            </h3>
            <p className="text-xs text-muted-foreground">
              {isEditing ? 'Editing mode' : 'Preview mode'}
            </p>
          </div>
        </div>

        {/* Action buttons - only show on hover or when editing */}
        <AnimatePresence>
          {(showActions || isEditing) && (
            <motion.div
              initial={{ opacity: 0, x: 10 }}
              animate={{ opacity: 1, x: 0 }}
              exit={{ opacity: 0, x: 10 }}
              className="flex items-center gap-2"
            >
              {!isEditing ? (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={onEdit}
                  className="h-9 gap-2 shadow-sm"
                >
                  <Pencil className="h-3.5 w-3.5" />
                  Edit
                </Button>
              ) : (
                <>
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={onCancelEdit}
                    className="h-9 gap-2"
                  >
                    Done editing
                  </Button>
                  <div className="h-6 w-px bg-border" />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onAiEdit}
                    className="h-9 gap-2 text-primary hover:bg-primary/10 hover:text-primary"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    AI edit
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={handleDelete}
                    className={cn(
                      'h-9 gap-2',
                      confirmDelete
                        ? 'bg-destructive text-destructive-foreground hover:bg-destructive/90'
                        : 'text-muted-foreground hover:bg-destructive/10 hover:text-destructive'
                    )}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    {confirmDelete ? 'Confirm?' : 'Delete'}
                  </Button>
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onAddBelow}
                    className="h-9 gap-2 text-muted-foreground hover:bg-muted hover:text-foreground"
                  >
                    <Plus className="h-3.5 w-3.5" />
                    Add below
                  </Button>
                </>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Preview card */}
      <div
        className={cn(
          'relative rounded-2xl border transition-all duration-200',
          isEditing
            ? 'border-primary/40 bg-card shadow-lg shadow-primary/5'
            : 'border-border/60 bg-card/50 shadow-sm hover:border-border hover:bg-card hover:shadow-md'
        )}
      >
        <div className="p-5">
          {children}
        </div>
      </div>

      {/* Edit panel - opens below with better spacing */}
      <AnimatePresence>
        {isEditing && editPanel && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: 'auto' }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.3, ease: [0.4, 0, 0.2, 1] }}
            className="overflow-hidden"
          >
            <div className="mt-4">
              {/* Edit panel header */}
              <div className="mb-3 flex items-center justify-between rounded-t-2xl border-x border-t border-border/60 bg-muted/30 px-5 py-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-primary/10">
                    <Pencil className="h-3.5 w-3.5 text-primary" />
                  </div>
                  <span className="text-sm font-semibold text-foreground">
                    Edit {BLOCK_TYPE_LABELS[blockType] ?? blockType}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
                  title="Close editor"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Edit form container */}
              <div className="sn-scrollbar-none max-h-[min(70vh,720px)] overflow-y-auto rounded-b-2xl border border-border/60 bg-card shadow-sm">
                <div className="p-6">
                  {editPanel}
                </div>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}