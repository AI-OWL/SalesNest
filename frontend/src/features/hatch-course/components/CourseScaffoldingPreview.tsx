'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import {
  AudioLines,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  HelpCircle,
  Layers,
  Loader2,
  Mic,
  PauseCircle,
  Phone,
  Radio,
  RefreshCw,
  Shirt,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { CourseScaffolding } from '@/store/hatchCourseStore';

interface CourseScaffoldingPreviewProps {
  scaffolding: CourseScaffolding;
  onApprove: (overrides?: { title?: string; description?: string }) => void;
  onRegenerate: () => void;
  loading?: boolean;
}

const CONTENT_TYPE_CONFIG: Record<
  string,
  { label: string; icon: typeof BookOpen; variant: BadgeVariant }
> = {
  // ScreenFlow ScreenType values (module-level summary)
  intro: { label: 'Intro', icon: BookOpen, variant: 'secondary' },
  read: { label: 'Read', icon: BookOpen, variant: 'secondary' },
  quiz: { label: 'Quiz', icon: HelpCircle, variant: 'accent' },
  activity_so_what: { label: 'So What', icon: HelpCircle, variant: 'accent' },
  activity_pitch_judge: { label: 'Pitch Judge', icon: HelpCircle, variant: 'accent' },
  activity_prospect_newspaper: { label: 'Prospect News', icon: BookOpen, variant: 'secondary' },
  activity_signal_decoder: { label: 'Signal Decoder', icon: HelpCircle, variant: 'accent' },
  activity_call_kill: { label: 'Call Kill', icon: Phone, variant: 'default' },
  activity_objection_autopsy: { label: 'Objection Autopsy', icon: BookOpen, variant: 'secondary' },
  activity_qualification_funnel: { label: 'Qual Funnel', icon: HelpCircle, variant: 'accent' },
  activity_linkedin_autopsy: { label: 'LinkedIn Autopsy', icon: BookOpen, variant: 'secondary' },
  activity_discovery_call_scanner: { label: 'Call Scanner', icon: Phone, variant: 'default' },
  activity_personality_jukebox: { label: 'Personality Jukebox', icon: Radio, variant: 'accent' },
  activity_iceberg_dig: { label: 'Iceberg Dig', icon: Layers, variant: 'accent' },
  activity_push_or_pause: { label: 'Push or Pause', icon: PauseCircle, variant: 'accent' },
  activity_wire_tap: { label: 'Wire Tap', icon: AudioLines, variant: 'default' },
  activity_dressing_room: { label: 'Dressing Room', icon: Shirt, variant: 'accent' },
  read_personality_types: { label: 'Read · Personalities', icon: BookOpen, variant: 'secondary' },
  note_icp_verify: { label: 'ICP checkpoint', icon: ClipboardCheck, variant: 'outline' },
  note_personality_adapt: { label: 'Personality pause', icon: ClipboardCheck, variant: 'outline' },
  arena_intro: { label: 'Arena Intro', icon: BookOpen, variant: 'secondary' },
  situation_brief: { label: 'Situation Brief', icon: BookOpen, variant: 'secondary' },
  situation_brief_2: { label: 'Situation Brief', icon: BookOpen, variant: 'secondary' },
  arena_call: { label: 'Arena Call', icon: Phone, variant: 'default' },
  arena_mentor: { label: 'Arena Mentor', icon: BookOpen, variant: 'secondary' },
  module_assessment: { label: 'Voice assessment', icon: Mic, variant: 'destructive' },
  module_assessment_report: { label: 'Mentor debrief', icon: Mic, variant: 'destructive' },
  complete: { label: 'Complete', icon: CheckCircle2, variant: 'success' },
};

type BadgeVariant =
  | 'default'
  | 'secondary'
  | 'accent'
  | 'outline'
  | 'success'
  | 'warning'
  | 'destructive';

const containerVariants = {
  hidden: { opacity: 0 },
  visible: {
    opacity: 1,
    transition: {
      staggerChildren: 0.08,
    },
  },
} as const;

const itemVariants = {
  hidden: { opacity: 0, y: 16 },
  visible: {
    opacity: 1,
    y: 0,
    transition: { duration: 0.3, ease: 'easeOut' as const },
  },
} as const;

export function CourseScaffoldingPreview({
  scaffolding,
  onApprove,
  onRegenerate,
  loading = false,
}: CourseScaffoldingPreviewProps) {
  const [editedTitle, setEditedTitle] = useState(scaffolding.title);
  const [editedDescription, setEditedDescription] = useState(
    scaffolding.description,
  );

  const hasOverrides =
    editedTitle !== scaffolding.title ||
    editedDescription !== scaffolding.description;

  const handleApprove = () => {
    if (hasOverrides) {
      onApprove({ title: editedTitle, description: editedDescription });
    } else {
      onApprove();
    }
  };

  return (
    <motion.div
      variants={containerVariants}
      initial="hidden"
      animate="visible"
      className="flex flex-col gap-6 w-full max-w-3xl mx-auto"
    >
      {/* Editable title and description */}
      <motion.div variants={itemVariants} className="space-y-4">
        <input
          type="text"
          value={editedTitle}
          onChange={(e) => setEditedTitle(e.target.value)}
          className={cn(
            'w-full text-2xl font-bold bg-transparent text-foreground',
            'border-b-2 border-transparent px-1 py-1',
            'focus:outline-none focus:border-primary',
            'transition-colors placeholder:text-muted-foreground',
          )}
          placeholder="Course title"
        />
        <textarea
          value={editedDescription}
          onChange={(e) => setEditedDescription(e.target.value)}
          rows={3}
          className={cn(
            'w-full text-sm bg-transparent text-muted-foreground',
            'border rounded-lg border-border px-3 py-2',
            'focus:outline-none focus:ring-2 focus:ring-ring focus:border-primary',
            'resize-none transition-colors placeholder:text-muted-foreground',
          )}
          placeholder="Course description"
        />
      </motion.div>

      {/* Module list */}
      <motion.div variants={itemVariants} className="space-y-2">
        <h3 className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">
          Modules ({scaffolding.modules.length})
        </h3>
      </motion.div>

      <div className="flex flex-col gap-3">
        {scaffolding.modules.map((module, index) => (
          <motion.div
            key={index}
            variants={itemVariants}
            className={cn(
              'p-5 rounded-xl border border-border bg-card',
              'transition-colors hover:border-primary/30',
            )}
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex-1 min-w-0">
                {/* Module number and title */}
                <div className="flex items-center gap-2">
                  <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-primary/10 text-primary text-xs font-bold flex items-center justify-center">
                    {index + 1}
                  </span>
                  <h4 className="font-semibold text-foreground truncate">
                    {module.title}
                  </h4>
                </div>

                {/* Description */}
                {module.description && (
                  <p className="text-sm text-muted-foreground mt-2 ml-9">
                    {module.description}
                  </p>
                )}

                {/* Content type badges and indicators */}
                <div className="flex flex-wrap items-center gap-2 mt-3 ml-9">
                  {module.content_types.map((type) => {
                    const config = CONTENT_TYPE_CONFIG[type];
                    if (!config) return null;
                    const Icon = config.icon;
                    return (
                      <Badge
                        key={type}
                        variant={config.variant}
                        size="sm"
                        className="gap-1"
                      >
                        <Icon className="w-3 h-3" />
                        {config.label}
                      </Badge>
                    );
                  })}

                  {module.has_milestone_call && (
                    <Badge variant="warning" size="sm" className="gap-1">
                      <Phone className="w-3 h-3" />
                      Milestone
                    </Badge>
                  )}

                  {module.has_assessment_quiz && (
                    <Badge variant="success" size="sm" className="gap-1">
                      <ClipboardCheck className="w-3 h-3" />
                      Assessment
                    </Badge>
                  )}
                </div>
              </div>

              {/* Indicators on the right */}
              <div className="flex flex-col items-end gap-1 flex-shrink-0">
                {module.has_milestone_call && (
                  <CheckCircle2 className="w-4 h-4 text-warning" />
                )}
                {module.has_assessment_quiz && (
                  <CheckCircle2 className="w-4 h-4 text-success" />
                )}
              </div>
            </div>
          </motion.div>
        ))}
      </div>

      {/* Action buttons */}
      <motion.div
        variants={itemVariants}
        className="flex items-center gap-3 pt-4 border-t border-border"
      >
        <Button
          onClick={handleApprove}
          disabled={loading || !editedTitle.trim()}
          className="gap-2"
        >
          {loading ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              Creating Modules...
            </>
          ) : (
            <>
              <CheckCircle2 className="w-4 h-4" />
              Approve &amp; Create Modules
            </>
          )}
        </Button>

        <Button
          variant="outline"
          onClick={onRegenerate}
          disabled={loading}
          className="gap-2"
        >
          <RefreshCw className="w-4 h-4" />
          Regenerate
        </Button>
      </motion.div>
    </motion.div>
  );
}
