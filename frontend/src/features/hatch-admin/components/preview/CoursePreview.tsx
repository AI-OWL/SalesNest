'use client';

import { motion } from 'framer-motion';
import { BookOpen, Pencil } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import type { CoursePreview as CoursePreviewType } from '@/features/hatch-admin/api';
import { ModulePreviewCard } from './ModulePreviewCard';

interface CoursePreviewProps {
  course: CoursePreviewType;
  onModuleClick: (moduleId: string) => void;
}

export function CoursePreview({ course, onModuleClick }: CoursePreviewProps) {
  const router = useRouter();
  const sortedModules = [...course.modules].sort(
    (a, b) => a.order_index - b.order_index
  );

  return (
    <div className="space-y-6">
      {/* Course header */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-start justify-between"
      >
        <div>
          <div className="flex items-center gap-3">
            <h2 className="text-xl font-bold text-foreground">{course.title}</h2>
            <span className={`text-xs px-2 py-0.5 rounded-full ${
              course.status === 'published'
                ? 'bg-success/10 text-success'
                : course.status === 'draft'
                ? 'bg-warning/10 text-warning'
                : 'bg-muted text-muted-foreground'
            }`}>
              {course.status}
            </span>
          </div>
          {course.description && (
            <p className="text-sm text-muted-foreground mt-1">{course.description}</p>
          )}
          <p className="text-sm text-muted-foreground mt-2">
            {course.module_count} module{course.module_count !== 1 ? 's' : ''}
          </p>
        </div>

        <Button
          variant="outline"
          size="sm"
          onClick={() => router.push('/hatch/admin/course')}
        >
          <Pencil className="w-4 h-4 mr-1.5" />
          Edit Course
        </Button>
      </motion.div>

      {/* Module progression dots */}
      {sortedModules.length > 0 && (
        <div className="flex items-center gap-2 justify-center py-2">
          {sortedModules.map((module, idx) => (
            <div key={module.id} className="flex items-center">
              <button
                onClick={() => onModuleClick(module.id)}
                className={`w-3 h-3 rounded-full transition-colors ${
                  module.content_blocks.length > 0
                    ? 'bg-primary hover:bg-primary-hover'
                    : 'bg-muted hover:bg-muted-foreground/30'
                }`}
                title={module.title}
              />
              {idx < sortedModules.length - 1 && (
                <div className="w-6 h-0.5 bg-border" />
              )}
            </div>
          ))}
        </div>
      )}

      {/* Module cards */}
      {sortedModules.length > 0 ? (
        <div className="space-y-3">
          {sortedModules.map((module, index) => (
            <ModulePreviewCard
              key={module.id}
              module={module}
              index={index}
              onClick={() => onModuleClick(module.id)}
            />
          ))}
        </div>
      ) : (
        <div className="text-center py-12 rounded-xl border border-dashed border-border">
          <BookOpen className="w-12 h-12 text-muted-foreground/50 mx-auto mb-4" />
          <h3 className="text-lg font-medium text-foreground mb-2">
            No modules yet
          </h3>
          <p className="text-sm text-muted-foreground max-w-sm mx-auto mb-4">
            Your course doesn't have any modules. Generate or create modules to get started.
          </p>
          <Button onClick={() => router.push('/hatch/admin/course')}>
            <Pencil className="w-4 h-4 mr-1.5" />
            Edit Course
          </Button>
        </div>
      )}
    </div>
  );
}
