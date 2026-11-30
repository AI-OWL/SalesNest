'use client';

/**
 * TEMPORARY mock course UI — delete this file when removing mock_course.py.
 * Local progress only; no enrollment or block-completion API calls.
 */

import { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { authFetch } from '@/lib/api/authFetch';
import { useHatchLearnTheme } from '@/app/(shell)/(workspace)/hatch/learn/HatchLearnThemeContext';
import { ScreenFlowRenderer, useModuleFlow } from '@/features/hatch-course-rooms/screenFlow';
import type { Course, Module } from '@/features/hatch-course-rooms/types';
import { adaptModuleDetail } from '@/features/hatch-course-rooms/adapter';
import {
  getCompletedBlocks,
  setBlockCompleted,
} from '@/features/hatch-course-rooms/progressStorage';
import { formatModuleHeaderTitle } from '@/features/hatch-course-rooms/screenFlow/lessonTopBarProgress';
import { Button } from '@/components/ui/button';

type MockModuleWire = {
  id: string;
  title: string;
  description?: string | null;
  order_index: number;
  block_flow?: string[] | null;
  content_blocks: {
    id: string;
    block_type: string;
    order_index: number;
    title?: string | null;
    content?: Record<string, unknown> | null;
    is_completed?: boolean;
  }[];
  progress_status?: string;
  blocks_completed?: string[];
  end_of_module_practice?: Record<string, unknown> | null;
  module_practice_progress?: Record<string, unknown> | null;
  is_required?: boolean;
  has_milestone_call?: boolean;
  has_assessment_quiz?: boolean;
  archetype?: string | null;
};

type MockCourseWire = {
  course_id: string;
  course_title: string;
  course_description: string;
  company_label: string;
  modules: MockModuleWire[];
};

function wireToCourse(data: MockCourseWire): Course {
  const total = data.modules.length;
  const modules: Module[] = [...data.modules]
    .sort((a, b) => a.order_index - b.order_index)
    .map((m) =>
      adaptModuleDetail(
        {
          id: m.id,
          title: m.title,
          description: m.description ?? null,
          order_index: m.order_index,
          content_blocks: m.content_blocks.map((b) => ({
            id: b.id,
            block_type: b.block_type,
            order_index: b.order_index,
            title: b.title ?? null,
            content: b.content ?? null,
            is_completed: b.is_completed ?? false,
          })),
          progress_status: m.progress_status ?? 'not_started',
          blocks_completed: m.blocks_completed ?? [],
          block_flow: m.block_flow ?? null,
          archetype: m.archetype ?? null,
          end_of_module_practice: m.end_of_module_practice ?? null,
          module_practice_progress: m.module_practice_progress ?? null,
        },
        total,
      ),
    );
  return {
    id: data.course_id,
    title: data.course_title,
    description: data.course_description,
    modules,
  };
}

export default function MockCoursePage() {
  const router = useRouter();
  const { setHideNav } = useHatchLearnTheme();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [course, setCourse] = useState<Course | null>(null);
  const [moduleIndex, setModuleIndex] = useState(0);

  useEffect(() => {
    setHideNav(true);
    return () => setHideNav(false);
  }, [setHideNav]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      const res = await authFetch<MockCourseWire>('/api/hatch/mock-course');
      if (cancelled) return;
      if (res.error || !res.data) {
        setError(res.error ?? 'Could not load mock course');
        setCourse(null);
      } else {
        setCourse(wireToCourse(res.data));
      }
      setLoading(false);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const activeModule = course?.modules[moduleIndex] ?? null;

  const flow = useModuleFlow(
    activeModule ?? {
      id: 'mock-empty',
      title: '',
      description: '',
      difficulty: 'easy',
      estMinutes: 5,
      blocks: [],
    },
    {
      courseTitle: course?.title,
      courseId: course?.id,
    },
  );

  const completedBlockIds = useMemo(() => {
    if (!course || !activeModule) return [];
    return Array.from(getCompletedBlocks(course.id, activeModule.id));
  }, [course, activeModule]);

  const headerTitle = useMemo(() => {
    if (!activeModule) return 'Mock course';
    return formatModuleHeaderTitle(activeModule.title, moduleIndex + 1);
  }, [activeModule, moduleIndex]);

  const handleBlockComplete = useCallback(
    (blockId: string) => {
      if (!course || !activeModule) return;
      const id = blockId?.trim();
      if (!id) return;
      setBlockCompleted(course.id, activeModule.id, id, true);
    },
    [course, activeModule],
  );

  const handleCompleteModule = useCallback(() => {
    if (!course) return;
    if (moduleIndex < course.modules.length - 1) {
      setModuleIndex((i) => i + 1);
      return;
    }
    router.push('/mock-course');
  }, [course, moduleIndex, router]);

  const handleBack = useCallback(() => {
    if (moduleIndex > 0) {
      setModuleIndex((i) => i - 1);
      return;
    }
    router.push('/home');
  }, [moduleIndex, router]);

  if (loading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center bg-[color:var(--bg)]">
        <Loader2 className="h-8 w-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  if (error || !course || !activeModule) {
    return (
      <div className="mx-auto max-w-lg px-6 py-16 text-center">
        <p className="text-sm text-destructive">{error ?? 'Mock course unavailable'}</p>
        <Button className="mt-6" variant="outline" onClick={() => router.push('/home')}>
          Back to home
        </Button>
      </div>
    );
  }

  return (
    <div className="fixed inset-0 z-[80] flex min-h-0 flex-col bg-[color:var(--bg)]">
      <div className="flex shrink-0 items-center justify-between gap-3 border-b border-[color:var(--line2)] bg-[color:var(--s1)] px-4 py-2">
        <div className="min-w-0 text-left">
          <p className="text-[10px] font-semibold uppercase tracking-wider text-amber-600">
            TEMP mock · local progress only
          </p>
          <p className="truncate text-sm font-semibold text-[color:var(--t1)]">
            {course.title} — {course.modules[moduleIndex]?.title}
          </p>
        </div>
        <div className="flex shrink-0 gap-2">
          {course.modules.map((m, idx) => (
            <Button
              key={m.id}
              type="button"
              size="sm"
              variant={idx === moduleIndex ? 'default' : 'outline'}
              onClick={() => setModuleIndex(idx)}
            >
              M{idx + 1}
            </Button>
          ))}
        </div>
      </div>
      <ScreenFlowRenderer
        key={`${activeModule.id}-${moduleIndex}`}
        flow={{
          ...flow,
          courseId: course.id,
          courseTitle: course.title,
        }}
        onBack={handleBack}
        onCompleteModule={handleCompleteModule}
        onBlockComplete={handleBlockComplete}
        completedBlockIds={completedBlockIds}
        backLabel={moduleIndex > 0 ? 'Previous module' : 'Exit mock'}
        headerTitle={headerTitle}
        moduleCompleteLabel={
          moduleIndex < course.modules.length - 1 ? 'Next module' : 'Finish mock course'
        }
        progressSource={{ courseId: course.id, course, module: activeModule }}
        moduleIndex={moduleIndex + 1}
        totalModules={course.modules.length}
        mockAssessmentPreview={activeModule.block_flow?.includes('module_assessment') ?? false}
        mockPracticePreview={activeModule.block_flow?.includes('module_practice_call') ?? false}
      />
    </div>
  );
}