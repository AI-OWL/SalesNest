'use client';

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { CourseSummary } from '@/store/hatchCourseStore';

interface CourseSelectorProps {
  courses: CourseSummary[];
  selectedId: string | null;
  onSelect: (courseId: string) => void;
}

export function CourseSelector({ courses, selectedId, onSelect }: CourseSelectorProps) {
  if (courses.length <= 1) return null;

  const statusOrder = { draft: 0, published: 1, archived: 2 };
  const sorted = [...courses].sort(
    (a, b) =>
      (statusOrder[a.status as keyof typeof statusOrder] ?? 3) -
      (statusOrder[b.status as keyof typeof statusOrder] ?? 3)
  );

  return (
    <Select value={selectedId || undefined} onValueChange={onSelect}>
      <SelectTrigger className="w-[240px] h-9 bg-card border-border text-sm font-medium shrink-0 truncate">
        <SelectValue placeholder="Select course..." />
      </SelectTrigger>
      <SelectContent>
        {sorted.map((course) => (
          <SelectItem key={course.id} value={course.id}>
            <span className="flex items-center gap-2">
              {course.title}
              <span className="text-xs text-muted-foreground">({course.status})</span>
            </span>
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
