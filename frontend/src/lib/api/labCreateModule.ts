import { api } from '@/lib/api/authFetch';
import type { Course, Module } from '@/store/hatchCourseStore';
import type { ModuleSource, ModuleTrack, SkillCategory } from '@/lib/types/lab';

export type CreateLabModuleInput = {
  title: string;
  description?: string;
  track: ModuleTrack;
  source: ModuleSource;
  skills: SkillCategory[];
  difficulty: 'easy' | 'medium' | 'hard';
  outlinePreview: { title: string; type: string }[];
};

/**
 * Ensures a draft course exists (current draft or new), creates a module, then stores Lab metadata.
 */
export async function createModuleFromLab(input: CreateLabModuleInput): Promise<{ moduleId: string } | { error: string }> {
  const draftRes = await api.get<Course>('/api/hatch/courses/draft');
  let courseId: string | null = draftRes.data?.id ?? null;

  if (!courseId) {
    const created = await api.post<Course>('/api/hatch/courses/create', {
      title: input.title.trim() || 'Untitled program',
      description: input.description?.trim() || undefined,
    });
    if (created.error || !created.data?.id) {
      return { error: created.error || 'Could not create a draft program' };
    }
    courseId = created.data.id;
  }

  const body = {
    title: input.title.trim(),
    description: input.description?.trim() || null,
    is_required: true,
    has_milestone_call: false,
    has_assessment_quiz: false,
  };

  const modRes = await api.post<Module>(`/api/hatch/courses/${courseId}/modules`, body);
  if (modRes.error || !modRes.data?.id) {
    return { error: modRes.error || 'Could not create module' };
  }

  const moduleId = modRes.data.id;
  await api.put<Module>(`/api/hatch/courses/${courseId}/modules/${moduleId}`, {
    module_metadata: {
      lab: {
        track: input.track,
        source: input.source,
        skills: input.skills,
        difficulty: input.difficulty,
        outline_preview: input.outlinePreview,
        created_via: 'lab_modal',
      },
    },
  });

  return { moduleId };
}
