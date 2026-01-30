'use client';

import { motion } from 'framer-motion';
import { ArrowLeft, ArrowRight, BookOpen, MessageSquare, Phone, AlertCircle, ChevronLeft, ChevronRight } from 'lucide-react';
import { Button } from '@/components/ui/button';
import type { ModulePreview } from '@/features/hatch-admin/api';
import { PreviewContentBlock } from './PreviewContentBlock';

interface ModulePreviewViewProps {
  module: ModulePreview;
  moduleIndex: number;
  totalModules?: number;
  onBack: () => void;
  onPrev?: () => void;
  onNext?: () => void;
  prevModuleTitle?: string;
  nextModuleTitle?: string;
}

export function ModulePreviewView({
  module,
  moduleIndex,
  totalModules,
  onBack,
  onPrev,
  onNext,
  prevModuleTitle,
  nextModuleTitle,
}: ModulePreviewViewProps) {
  const sortedBlocks = [...module.content_blocks].sort(
    (a, b) => a.order_index - b.order_index
  );

  const readingCount = module.content_blocks.filter(b => b.block_type === 'reading').length;
  const quizCount = module.content_blocks.filter(b => b.block_type === 'inline_quiz').length;
  const callCount = module.content_blocks.filter(b => b.block_type === 'inline_call').length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex items-start gap-4">
        <Button
          variant="ghost"
          size="sm"
          onClick={onBack}
          className="flex-shrink-0 mt-1"
        >
          <ArrowLeft className="w-4 h-4 mr-1" />
          Back
        </Button>

        <div className="flex-1">
          <div className="flex items-center gap-3">
            <div className="flex-shrink-0 w-8 h-8 rounded-full bg-primary/10 flex items-center justify-center">
              <span className="text-sm font-bold text-primary">{moduleIndex + 1}</span>
            </div>
            <h1 className="text-2xl font-bold text-foreground">{module.title}</h1>
            {!module.is_required && (
              <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                Optional
              </span>
            )}
          </div>
          {module.description && (
            <p className="text-muted-foreground mt-2 ml-11">{module.description}</p>
          )}

          {/* Stats row */}
          <div className="flex items-center gap-4 mt-3 ml-11">
            {readingCount > 0 && (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <BookOpen className="w-4 h-4" />
                <span>{readingCount} reading{readingCount !== 1 ? 's' : ''}</span>
              </div>
            )}
            {quizCount > 0 && (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <MessageSquare className="w-4 h-4" />
                <span>{quizCount} quiz{quizCount !== 1 ? 'zes' : ''}</span>
              </div>
            )}
            {callCount > 0 && (
              <div className="flex items-center gap-1.5 text-sm text-muted-foreground">
                <Phone className="w-4 h-4" />
                <span>{callCount} call{callCount !== 1 ? 's' : ''}</span>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Preview mode banner */}
      <div className="flex items-center gap-2 px-4 py-2 rounded-lg bg-accent/10 border border-accent/30">
        <AlertCircle className="w-4 h-4 text-accent" />
        <span className="text-sm text-accent">
          Preview mode - This is how learners will see the module content
        </span>
      </div>

      {/* Content blocks */}
      {sortedBlocks.length > 0 ? (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.3, staggerChildren: 0.1 }}
          className="space-y-4"
        >
          {sortedBlocks.map((block) => (
            <PreviewContentBlock key={block.id} block={block} />
          ))}
        </motion.div>
      ) : (
        <div className="text-center py-12 rounded-xl border border-dashed border-border">
          <BookOpen className="w-12 h-12 text-muted-foreground/50 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-foreground mb-2">
            No content blocks yet
          </h3>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto">
            This module doesn't have any content blocks. Content will be generated when you create the course.
          </p>
        </div>
      )}

      {/* Milestone call info */}
      {module.has_milestone_call && (
        <div className="p-4 rounded-xl border border-accent/30 bg-accent/5">
          <div className="flex items-center gap-2 mb-2">
            <Phone className="w-5 h-5 text-accent" />
            <h3 className="font-semibold text-foreground">Milestone Call</h3>
          </div>
          <p className="text-sm text-muted-foreground">
            Learners must complete a milestone call to finish this module.
          </p>
          {module.milestone_call_config && (
            <div className="mt-2 text-xs text-muted-foreground">
              Config: {JSON.stringify(module.milestone_call_config)}
            </div>
          )}
        </div>
      )}

      {/* Assessment quiz info */}
      {module.has_assessment_quiz && (
        <div className="p-4 rounded-xl border border-warning/30 bg-warning/5">
          <div className="flex items-center gap-2 mb-2">
            <MessageSquare className="w-5 h-5 text-warning" />
            <h3 className="font-semibold text-foreground">Assessment Quiz</h3>
          </div>
          <p className="text-sm text-muted-foreground">
            Learners must pass an assessment quiz to complete this module.
          </p>
          {module.assessment_quiz_config && (
            <div className="mt-2 text-xs text-muted-foreground">
              Config: {JSON.stringify(module.assessment_quiz_config)}
            </div>
          )}
        </div>
      )}

      {/* Module Navigation */}
      {(onPrev || onNext) && (
        <div className="flex items-center justify-between pt-6 border-t border-border mt-6">
          <div>
            {onPrev ? (
              <Button variant="outline" onClick={onPrev} className="gap-2">
                <ChevronLeft className="w-4 h-4" />
                <div className="text-left">
                  <div className="text-xs text-muted-foreground">Previous</div>
                  <div className="text-sm font-medium truncate max-w-[200px]">
                    {prevModuleTitle || 'Previous Module'}
                  </div>
                </div>
              </Button>
            ) : (
              <div />
            )}
          </div>

          {totalModules && (
            <div className="text-sm text-muted-foreground">
              Module {moduleIndex + 1} of {totalModules}
            </div>
          )}

          <div>
            {onNext ? (
              <Button variant="outline" onClick={onNext} className="gap-2">
                <div className="text-right">
                  <div className="text-xs text-muted-foreground">Next</div>
                  <div className="text-sm font-medium truncate max-w-[200px]">
                    {nextModuleTitle || 'Next Module'}
                  </div>
                </div>
                <ChevronRight className="w-4 h-4" />
              </Button>
            ) : (
              <Button onClick={onBack} className="bg-gradient-primary gap-2">
                Finish Preview
                <ArrowRight className="w-4 h-4" />
              </Button>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
