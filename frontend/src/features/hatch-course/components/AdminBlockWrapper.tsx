'use client';

import { useState } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Pencil, Trash2, X, Sparkles, Plus, SquareStack } from 'lucide-react';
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
  activity_personality_jukebox: 'Personality Jukebox',
  activity_iceberg_dig: 'Iceberg Dig',
  activity_push_or_pause: 'Push or Pause',
  activity_wire_tap: 'Wire Tap',
  activity_dressing_room: 'Dressing Room',
  arena_intro: 'Arena Intro',
  situation_brief: 'Situation Brief',
  situation_brief_2: 'Situation Brief 2',
  arena_call: 'Arena Call',
  arena_mentor: 'Arena Mentor',
  module_assessment: 'Module assessment',
  module_assessment_report: 'Mentor debrief',
  read_personality_types: 'Read (personality types)',
  note_icp_verify: 'ICP checkpoint',
  note_personality_adapt: 'Personality mindset',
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
          <div className="flex h-10 w-10 items-center justify-center rounded-2xl bg-[color:var(--bt)] ring-1 ring-[color:var(--bb)] text-[color:var(--blue)]">
            <SquareStack className="h-4 w-4" aria-hidden />
          </div>
          {/* Label */}
          <div>
            <h3 className="text-sm font-semibold text-[color:var(--t1)]">
              {BLOCK_TYPE_LABELS[blockType] ?? blockType}
            </h3>
            <p className="text-xs text-[color:var(--t2)]">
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
                  className="h-9 gap-2 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/40 text-[color:var(--t1)] shadow-none hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)] dark:bg-[color:var(--s3)]/50"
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
                    className="h-9 gap-2 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)]/40 text-[color:var(--t1)] hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)] dark:bg-[color:var(--s3)]/50"
                  >
                    Done editing
                  </Button>
                  <div className="h-6 w-px bg-[color:var(--line)]" aria-hidden />
                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={onAiEdit}
                    className="h-9 gap-2 text-[color:var(--t2)] hover:bg-[color:var(--bt)] hover:text-[color:var(--blue)]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    AI edit
                  </Button>
                  <Button
                    type="button"
                    variant={confirmDelete ? 'destructive' : 'ghost'}
                    size="sm"
                    onClick={handleDelete}
                    className={cn(
                      'h-9 gap-2',
                      !confirmDelete &&
                        'text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--r)] dark:hover:bg-[color:var(--r)]/12'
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
                    className="h-9 gap-2 text-[color:var(--t2)] hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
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
            ? 'border-[color:var(--bb)] bg-[color:var(--s3)] shadow-md ring-1 ring-[color:var(--blue)]/15'
            : 'border border-[color:var(--line)] bg-[color:var(--s3)]/80 shadow-sm hover:border-[color:var(--bb)] hover:bg-[color:var(--s3)] hover:shadow-md'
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
              <div className="mb-3 flex items-center justify-between rounded-t-2xl border-x border-t border-[color:var(--line)] bg-[color:var(--s2)]/60 px-5 py-3">
                <div className="flex items-center gap-2">
                  <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[color:var(--bt)] ring-1 ring-[color:var(--bb)]">
                    <Pencil className="h-3.5 w-3.5 text-[color:var(--blue)]" />
                  </div>
                  <span className="text-sm font-semibold text-[color:var(--t1)]">
                    Edit {BLOCK_TYPE_LABELS[blockType] ?? blockType}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onCancelEdit}
                  className="flex h-7 w-7 items-center justify-center rounded-lg text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
                  title="Close editor"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Edit form container */}
              <div className="sn-scrollbar-none max-h-[min(70vh,720px)] overflow-y-auto rounded-b-2xl border border-[color:var(--line)] bg-[color:var(--s3)] shadow-sm dark:shadow-none">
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