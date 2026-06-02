import { adaptModuleDetail } from '@/features/hatch-course-rooms/adapter';
import type { Course as RoomCourse, Module as RoomModule } from '@/features/hatch-course-rooms/types';
import { api } from '@/lib/api/authFetch';
import { libraryCourseDetailHref } from '@/lib/library/moduleEditorHref';
import type { Course as HatchCourse, Module as HatchModule } from '@/store/hatchCourseStore';

export type LibraryLearnerPreviewContext = {
  isLibraryPreview: boolean;
  courseId: string | null;
  blockId: string | null;
  returnTo: string | null;
};

export function parseLibraryLearnerPreviewSearchParams(
  searchParams: URLSearchParams | { get: (key: string) => string | null },
): LibraryLearnerPreviewContext {
  const courseId = searchParams.get('courseId')?.trim() || null;
  const blockId =
    searchParams.get('blockId')?.trim() || searchParams.get('block')?.trim() || null;
  const returnTo = searchParams.get('returnTo')?.trim() || null;
  const isLibraryPreview = Boolean(courseId && returnTo?.startsWith('/library'));
  return {
    isLibraryPreview,
    courseId: isLibraryPreview ? courseId : null,
    blockId,
    returnTo: isLibraryPreview ? returnTo : null,
  };
}

export function libraryLearnerPreviewBackHref(opts: {
  courseId: string;
  moduleId: string;
  returnTo?: string | null;
}): string {
  const returnTo = opts.returnTo?.trim();
  if (
    returnTo &&
    returnTo.startsWith('/library/courses/') &&
    !returnTo.includes('/lessons/')
  ) {
    return returnTo;
  }
  return libraryCourseDetailHref(opts.courseId);
}

export function buildLibraryLearnerPreviewHref(opts: {
  courseId: string;
  moduleId: string;
  blockId?: string | null;
  returnTo?: string;
}): string {
  const params = new URLSearchParams();
  params.set('courseId', opts.courseId.trim());
  if (opts.blockId?.trim()) params.set('blockId', opts.blockId.trim());
  const returnTo = opts.returnTo ?? libraryCourseDetailHref(opts.courseId);
  params.set('returnTo', returnTo);
  return `/hatch/learn/modules/${encodeURIComponent(opts.moduleId.trim())}?${params.toString()}`;
}

function hatchModuleToRoomModule(mod: HatchModule, totalModules: number): RoomModule {
  const extra = mod as HatchModule & {
    block_flow?: string[] | null;
    archetype?: string | null;
    end_of_module_practice?: Record<string, unknown> | null;
  };
  return adaptModuleDetail(
    {
      id: mod.id,
      title: mod.title,
      description: mod.description,
      order_index: mod.order_index,
      content_blocks: mod.content_blocks.map((b) => ({
        id: b.id,
        block_type: b.block_type,
        order_index: b.order_index,
        title: null,
        content: b.content,
      })),
      progress_status: 'available',
      blocks_completed: [],
      block_flow: extra.block_flow ?? null,
      archetype: extra.archetype ?? null,
      end_of_module_practice: extra.end_of_module_practice ?? null,
      module_practice_progress: null,
    },
    totalModules,
  );
}

export async function fetchLibraryPreviewModule(
  courseId: string,
  moduleId: string,
): Promise<{ course: RoomCourse; module: RoomModule } | { error: string }> {
  const result = await api.get<HatchCourse>(`/api/hatch/courses/${encodeURIComponent(courseId)}`);
  if (result.error || !result.data) {
    return { error: result.error ?? 'Course not found' };
  }
  const hatchCourse = result.data;
  const hatchMod = hatchCourse.modules?.find((m) => m.id === moduleId);
  if (!hatchMod) {
    return { error: 'Module not found in this course' };
  }
  const total = hatchCourse.modules.length;
  const roomModule = hatchModuleToRoomModule(hatchMod, total);
  const course: RoomCourse = {
    id: hatchCourse.id,
    title: hatchCourse.title,
    description: hatchCourse.description ?? '',
    modules: hatchCourse.modules.map((m) =>
      m.id === moduleId
        ? roomModule
        : {
            id: m.id,
            title: m.title,
            description: m.description ?? '',
            difficulty: 'medium',
            estMinutes: 10,
            blocks: [],
          },
    ),
  };
  return { course, module: roomModule };
}
