'use client';

import { motion, AnimatePresence } from 'framer-motion';
import {
  AudioLines,
  BookOpen,
  ClipboardCheck,
  ChevronDown,
  HelpCircle,
  Layers,
  Mic,
  PauseCircle,
  Phone,
  Radio,
  Shirt,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Badge } from '@/components/ui/badge';

type BadgeVariant =
  | 'default'
  | 'secondary'
  | 'accent'
  | 'outline'
  | 'success'
  | 'warning'
  | 'destructive';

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
  complete: { label: 'Complete', icon: ClipboardCheck, variant: 'success' },
};

export interface ScaffoldingModule {
  title: string;
  description: string;
  content_types: string[];
  has_milestone_call: boolean;
  has_assessment_quiz: boolean;
}

interface InlineModuleCardProps {
  module: ScaffoldingModule;
  index: number;
  isExpanded: boolean;
  onToggle: () => void;
  children?: React.ReactNode;
  className?: string;
}

export function InlineModuleCard({
  module,
  index,
  isExpanded,
  onToggle,
  children,
  className,
}: InlineModuleCardProps) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.08, ease: 'easeOut' }}
      className={cn(
        'app-surface-card overflow-hidden rounded-2xl transition-colors',
        isExpanded && 'border-primary/30',
        className
      )}
    >
      <button
        type="button"
        onClick={onToggle}
        className={cn(
          'w-full flex items-center gap-4 p-4 text-left',
          'hover:bg-surface-alt transition-colors'
        )}
      >
        <span className="flex-shrink-0 w-7 h-7 rounded-lg bg-primary/10 text-primary text-xs font-bold flex items-center justify-center">
          {index + 1}
        </span>

        <div className="flex-1 min-w-0">
          <h4 className="font-semibold text-foreground truncate">
            {module.title}
          </h4>
          <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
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

        <ChevronDown
          className={cn(
            'w-5 h-5 text-muted-foreground transition-transform',
            isExpanded && 'rotate-180'
          )}
        />
      </button>

      <AnimatePresence initial={false}>
        {isExpanded && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2, ease: 'easeOut' }}
            className="overflow-hidden"
          >
            <div className="px-4 pb-4 space-y-4 border-t border-border pt-4">
              {module.description && (
                <p className="text-sm text-muted-foreground">
                  {module.description}
                </p>
              )}
              {children}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </motion.div>
  );
}
