'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  BookOpen,
  HelpCircle,
  Phone,
  GripVertical,
  Trash2,
  Pencil,
  Eye,
  Star,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmModal } from '@/components/shared/ConfirmModal';
import { cn } from '@/lib/utils';
import type { Module } from '@/store/hatchCourseStore';

/** Matches Training Hub scenario / practice panel cards */
const trainingHubCardClass =
  'rounded-2xl border border-border/80 bg-card/80 shadow-card backdrop-blur-sm';

interface ModuleCardProps {
  module: Module;
  courseId: string;
  index: number;
  onDelete?: (moduleId: string) => void;
}

const STATUS_BADGE_VARIANT: Record<string, 'secondary' | 'outline' | 'default'> = {
  draft: 'secondary',
  ready: 'outline',
  published: 'default',
};

export function ModuleCard({ module, courseId, index, onDelete }: ModuleCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const readings = module.content_blocks.filter(
    (b) => b.block_type === 'reading',
  );
  const quizzes = module.content_blocks.filter(
    (b) => b.block_type === 'inline_quiz',
  );
  const calls = module.content_blocks.filter(
    (b) => b.block_type === 'inline_call',
  );

  const statusVariant = STATUS_BADGE_VARIANT[module.status] ?? 'secondary';
  const hasContent = module.content_blocks.length > 0;

  function handleDelete() {
    if (!onDelete) return;
    onDelete(module.id);
  }

  return (
    <div
      className={cn(
        trainingHubCardClass,
        'flex flex-col gap-0 overflow-hidden p-0 transition-shadow hover:shadow-card-hover',
      )}
    >
      <div className="flex items-start gap-3 p-4 sm:p-5">
      {/* Drag handle */}
      <div className="mt-1 flex-shrink-0 cursor-grab text-muted-foreground transition-colors hover:text-foreground">
        <GripVertical className="h-5 w-5" />
      </div>

      {/* Main content */}
      <div className="min-w-0 flex-1">
        {/* Header row: order + title + status */}
        <div className="flex flex-wrap items-center gap-2">
          <span
            className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg border border-border/80 bg-muted/30 text-xs font-bold tabular-nums text-muted-foreground"
            aria-hidden
          >
            {index + 1}
          </span>
          <h3 className="truncate text-sm font-bold text-foreground sm:text-base">
            {module.title}
          </h3>
          <Badge
            variant={statusVariant}
            size="sm"
            className={cn(
              module.status === 'ready' &&
                'border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] font-semibold text-[var(--sn-red)]',
            )}
          >
            {module.status}
          </Badge>
          {module.is_required ? (
            <Badge variant="outline" size="sm">
              Required
            </Badge>
          ) : (
            <Badge variant="outline" size="sm" className="text-muted-foreground">
              Optional
            </Badge>
          )}
        </div>

        {/* Description */}
        {module.description && (
          <p className="mt-1 text-xs text-muted-foreground line-clamp-2">
            {module.description}
          </p>
        )}

        {/* Content type badges + indicators */}
        <div className="mt-2 flex items-center gap-2 flex-wrap">
          {readings.length > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <BookOpen className="w-3.5 h-3.5" />
              {readings.length} reading{readings.length !== 1 && 's'}
            </span>
          )}
          {quizzes.length > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <HelpCircle className="w-3.5 h-3.5" />
              {quizzes.length} quiz{quizzes.length !== 1 && 'zes'}
            </span>
          )}
          {calls.length > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Phone className="w-3.5 h-3.5" />
              {calls.length} call{calls.length !== 1 && 's'}
            </span>
          )}
          {module.has_milestone_call && (
            <span className="inline-flex items-center gap-1 text-xs text-warning-foreground bg-warning/10 rounded-full px-2 py-0.5">
              <Star className="w-3.5 h-3.5" />
              Milestone Call
            </span>
          )}
          {module.has_assessment_quiz && (
            <span className="inline-flex items-center gap-1 rounded-full border border-[var(--sn-red-border)] bg-[var(--sn-red-soft)] px-2 py-0.5 text-xs text-[var(--sn-red)]">
              <CheckCircle2 className="h-3.5 w-3.5 opacity-80" />
              Assessment Quiz
            </span>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex-shrink-0 flex items-center gap-1">
        {hasContent && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setExpanded(!expanded)}
            title={expanded ? 'Collapse preview' : 'Expand preview'}
          >
            {expanded ? (
              <ChevronUp className="w-4 h-4" />
            ) : (
              <ChevronDown className="w-4 h-4" />
            )}
          </Button>
        )}
        <Button variant="ghost" size="icon-sm" asChild title="Preview as learner">
          <Link href={`/hatch/admin/preview/${module.id}`}>
            <Eye className="w-4 h-4" />
          </Link>
        </Button>
        <Button variant="ghost" size="icon-sm" asChild title="Edit module">
          <Link href={`/hatch/admin/course/modules/${module.id}`}>
            <Pencil className="w-4 h-4" />
          </Link>
        </Button>
        {onDelete && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={() => setDeleteOpen(true)}
            className="text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        )}
      </div>
      </div>

      {/* Expandable Content Preview */}
      {expanded && hasContent && (
        <div className="space-y-4 border-t border-border/80 bg-muted/20 p-4 sm:p-5">
          {/* Readings */}
          {readings.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 flex items-center gap-1.5">
                <BookOpen className="w-3.5 h-3.5" />
                Reading Content
              </h4>
              <div className="space-y-2">
                {readings.map((block, i) => (
                  <div
                    key={block.id}
                    className="rounded-xl border border-border/80 bg-card p-3 shadow-sm"
                  >
                    <p className="text-xs text-muted-foreground mb-1">
                      Reading {i + 1}
                    </p>
                    <p className="text-sm text-foreground line-clamp-3">
                      {(block.content as any)?.markdown?.substring(0, 200) || 'No content'}...
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Quizzes */}
          {quizzes.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 flex items-center gap-1.5">
                <HelpCircle className="w-3.5 h-3.5" />
                Quiz Questions
              </h4>
              <div className="space-y-2">
                {quizzes.map((block, i) => (
                  <div
                    key={block.id}
                    className="rounded-xl border border-border/80 bg-card p-3 shadow-sm"
                  >
                    <p className="text-xs text-muted-foreground mb-1">
                      Question {i + 1}
                    </p>
                    <p className="text-sm text-foreground">
                      {(block.content as any)?.question || 'No question'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Calls */}
          {calls.length > 0 && (
            <div>
              <h4 className="text-xs font-semibold text-muted-foreground uppercase tracking-wide mb-2 flex items-center gap-1.5">
                <Phone className="w-3.5 h-3.5" />
                Practice Calls
              </h4>
              <div className="space-y-2">
                {calls.map((block, i) => (
                  <div
                    key={block.id}
                    className="rounded-xl border border-border/80 bg-card p-3 shadow-sm"
                  >
                    <p className="text-xs text-muted-foreground mb-1">
                      Call {i + 1}: {(block.content as any)?.persona_config?.name || 'Prospect'}
                    </p>
                    <p className="text-sm text-foreground">
                      {(block.content as any)?.scenario || 'No scenario'}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {onDelete && (
        <ConfirmModal
          open={deleteOpen}
          onOpenChange={setDeleteOpen}
          title="Delete module?"
          description={`Remove "${module.title}"? This cannot be undone.`}
          confirmLabel="Delete"
          confirmVariant="destructive"
          onConfirm={handleDelete}
        />
      )}
    </div>
  );
}
