'use client';

import { motion } from 'framer-motion';
import { BookOpen, MessageSquare, Phone, CheckCircle, ChevronRight } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ModulePreview } from '@/features/hatch-admin/api';

interface ModulePreviewCardProps {
  module: ModulePreview;
  index: number;
  onClick: () => void;
}

export function ModulePreviewCard({ module, index, onClick }: ModulePreviewCardProps) {
  const readingCount = module.content_blocks.filter(b => b.block_type === 'reading').length;
  const quizCount = module.content_blocks.filter(b => b.block_type === 'inline_quiz').length;
  const callCount = module.content_blocks.filter(b => b.block_type === 'inline_call').length;
  const hasContent = module.content_blocks.length > 0;

  return (
    <motion.button
      initial={{ opacity: 0, y: 16 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3, delay: index * 0.05 }}
      onClick={onClick}
      className={cn(
        'w-full flex items-center gap-4 p-4 rounded-xl border bg-card text-left transition-all',
        'hover:border-primary/50 hover:shadow-soft',
        hasContent ? 'border-border' : 'border-dashed border-muted-foreground/30'
      )}
    >
      {/* Module number */}
      <div className="flex-shrink-0 w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center">
        <span className="text-sm font-bold text-primary">{index + 1}</span>
      </div>

      {/* Module info */}
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <h3 className="font-semibold text-foreground truncate">{module.title}</h3>
          {!module.is_required && (
            <span className="flex-shrink-0 text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
              Optional
            </span>
          )}
        </div>
        {module.description && (
          <p className="text-sm text-muted-foreground mt-0.5 line-clamp-1">
            {module.description}
          </p>
        )}

        {/* Content indicators */}
        <div className="flex items-center gap-3 mt-2">
          {readingCount > 0 && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <BookOpen className="w-3.5 h-3.5" />
              <span>{readingCount}</span>
            </div>
          )}
          {quizCount > 0 && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>{quizCount}</span>
            </div>
          )}
          {callCount > 0 && (
            <div className="flex items-center gap-1 text-xs text-muted-foreground">
              <Phone className="w-3.5 h-3.5" />
              <span>{callCount}</span>
            </div>
          )}
          {module.has_milestone_call && (
            <div className="flex items-center gap-1 text-xs text-accent">
              <Phone className="w-3.5 h-3.5" />
              <span>Milestone</span>
            </div>
          )}
          {module.has_assessment_quiz && (
            <div className="flex items-center gap-1 text-xs text-warning">
              <MessageSquare className="w-3.5 h-3.5" />
              <span>Assessment</span>
            </div>
          )}
          {!hasContent && !module.has_milestone_call && !module.has_assessment_quiz && (
            <span className="text-xs text-muted-foreground italic">No content yet</span>
          )}
        </div>
      </div>

      {/* Arrow */}
      <ChevronRight className="w-5 h-5 text-muted-foreground flex-shrink-0" />
    </motion.button>
  );
}
