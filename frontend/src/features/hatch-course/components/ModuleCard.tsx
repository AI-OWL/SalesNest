'use client';

import Link from 'next/link';
import {
  BookOpen,
  HelpCircle,
  Phone,
  GripVertical,
  Trash2,
  Pencil,
  Star,
  CheckCircle2,
} from 'lucide-react';
import { Card } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import type { Module } from '@/store/hatchCourseStore';

interface ModuleCardProps {
  module: Module;
  courseId: string;
  index: number;
  onDelete?: (moduleId: string) => void;
}

const STATUS_BADGE_VARIANT: Record<string, 'secondary' | 'success' | 'default'> = {
  draft: 'secondary',
  ready: 'success',
  published: 'default',
};

export function ModuleCard({ module, courseId, index, onDelete }: ModuleCardProps) {
  const readingCount = module.content_blocks.filter(
    (b) => b.block_type === 'reading',
  ).length;
  const quizCount = module.content_blocks.filter(
    (b) => b.block_type === 'inline_quiz',
  ).length;
  const callCount = module.content_blocks.filter(
    (b) => b.block_type === 'inline_call',
  ).length;

  const statusVariant = STATUS_BADGE_VARIANT[module.status] ?? 'secondary';

  function handleDelete() {
    if (!onDelete) return;
    const confirmed = window.confirm(
      `Are you sure you want to delete "${module.title}"? This action cannot be undone.`,
    );
    if (confirmed) {
      onDelete(module.id);
    }
  }

  return (
    <Card className="flex items-start gap-3 p-4">
      {/* Drag handle */}
      <div className="flex-shrink-0 mt-1 cursor-grab text-muted-foreground hover:text-foreground transition-colors">
        <GripVertical className="w-5 h-5" />
      </div>

      {/* Main content */}
      <div className="flex-1 min-w-0">
        {/* Header row: order + title + status */}
        <div className="flex items-center gap-2 flex-wrap">
          <span className="text-sm font-semibold text-muted-foreground">
            {index + 1}.
          </span>
          <h3 className="text-sm font-semibold text-foreground truncate">
            {module.title}
          </h3>
          <Badge variant={statusVariant} size="sm">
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
          {readingCount > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <BookOpen className="w-3.5 h-3.5" />
              {readingCount} reading{readingCount !== 1 && 's'}
            </span>
          )}
          {quizCount > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <HelpCircle className="w-3.5 h-3.5" />
              {quizCount} quiz{quizCount !== 1 && 'zes'}
            </span>
          )}
          {callCount > 0 && (
            <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
              <Phone className="w-3.5 h-3.5" />
              {callCount} call{callCount !== 1 && 's'}
            </span>
          )}
          {module.has_milestone_call && (
            <span className="inline-flex items-center gap-1 text-xs text-warning-foreground bg-warning/10 rounded-full px-2 py-0.5">
              <Star className="w-3.5 h-3.5" />
              Milestone Call
            </span>
          )}
          {module.has_assessment_quiz && (
            <span className="inline-flex items-center gap-1 text-xs text-success-foreground bg-success/10 rounded-full px-2 py-0.5">
              <CheckCircle2 className="w-3.5 h-3.5" />
              Assessment Quiz
            </span>
          )}
        </div>
      </div>

      {/* Actions */}
      <div className="flex-shrink-0 flex items-center gap-1">
        <Button variant="ghost" size="icon-sm" asChild>
          <Link href={`/hatch/admin/course/modules/${module.id}`}>
            <Pencil className="w-4 h-4" />
          </Link>
        </Button>
        {onDelete && (
          <Button
            variant="ghost"
            size="icon-sm"
            onClick={handleDelete}
            className="text-muted-foreground hover:text-destructive"
          >
            <Trash2 className="w-4 h-4" />
          </Button>
        )}
      </div>
    </Card>
  );
}
