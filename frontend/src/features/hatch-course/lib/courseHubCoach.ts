import type { Course, Module } from '@/store/hatchCourseStore';

export type CoachTone = 'default' | 'attention' | 'positive';

export interface CourseOverviewCoach {
  tone: CoachTone;
  title: string;
  summary: string;
  /** Short follow-ups (0–2) */
  bullets: string[];
}

/** Rule-based “AI coach” copy from live + draft state (no network calls). */
export function getCourseOverviewCoach(input: {
  publishedLoading: boolean;
  publishedCourse: Course | null;
  enrolledCount: number | null;
  course: Course | null;
  hasDraft: boolean;
  sortedModules: Module[];
  readyCount: number;
  modulesWithNoContent: Module[];
  canPublish: boolean;
  draftCourseCount: number;
  untitledDraftCount: number;
}): CourseOverviewCoach {
  if (input.publishedLoading) {
    return {
      tone: 'default',
      title: 'Syncing your workspace',
      summary: 'Hang tight while we load the live course and enrollment counts.',
      bullets: [],
    };
  }

  const published = input.publishedCourse;
  const hasPublished = !!published;
  const modCount = input.sortedModules.length;
  const noContent = input.modulesWithNoContent.length;
  const enrolled = input.enrolledCount ?? 0;
  const draftCount = input.draftCourseCount;

  if (!hasPublished && !input.hasDraft) {
    const bullets: string[] = [];
    if (draftCount > 0) {
      bullets.push(
        `You already have ${draftCount} saved draft${draftCount === 1 ? '' : 's'} — open one in Saved drafts or start fresh with the wizard.`
      );
    } else {
      bullets.push('Try the Hatch Course Wizard for a full outline in minutes, or generate from Company Information.');
    }
    if (input.untitledDraftCount > 0) {
      bullets.push(
        `${input.untitledDraftCount} untitled draft${input.untitledDraftCount === 1 ? '' : 's'} can be merged or removed to reduce clutter.`
      );
    }
    return {
      tone: 'attention',
      title: 'Start your first working draft',
      summary: 'Nothing is in edit mode yet, so reps have no new training path to follow from this hub.',
      bullets: bullets.slice(0, 2),
    };
  }

  if (input.hasDraft && modCount === 0) {
    return {
      tone: 'attention',
      title: 'Add modules before content can ship',
      summary: `“${input.course?.title || 'Your draft'}” is open but has no modules — add one from a document or quick-add flow.`,
      bullets: ['Once modules exist, generate or write screens, then mark each module ready.'],
    };
  }

  if (input.hasDraft && noContent > 0) {
    return {
      tone: 'attention',
      title: 'Fill empty modules first',
      summary: `${noContent} module${noContent === 1 ? '' : 's'} still ${noContent === 1 ? 'has' : 'have'} no generated screens — learners will hit dead ends.`,
      bullets: [
        'Use Generate on each row or Fill all modules to generate AI lesson content, then open each module to polish copy.',
      ],
    };
  }

  if (input.hasDraft && input.canPublish) {
    return {
      tone: 'positive',
      title: 'Ready to go live',
      summary: 'Every module in your working draft is ready — publishing the course will update what reps see.',
      bullets: hasPublished
        ? [`Current live: “${published!.title}” v${String(published!.version)}.`]
        : ['First publish creates the live course your team enrolls into.'],
    };
  }

  if (hasPublished && enrolled === 0) {
    return {
      tone: 'attention',
      title: 'Live course has no enrollments yet',
      summary: `“${published!.title}” is published, but no reps are enrolled — confirm invites or self-serve links.`,
      bullets: [
        'Use Try as rep once to walk through the learner path like your team will.',
        input.hasDraft
          ? 'You also have a draft in progress — publish only when that draft should replace the live version.'
          : '',
      ].filter(Boolean),
    };
  }

  if (hasPublished && input.hasDraft && modCount > 0 && !input.canPublish) {
    return {
      tone: 'default',
      title: 'Iterate safely while reps stay on the live version',
      summary: `Learners stay on “${published!.title}” until you publish this draft.`,
      bullets: [
        `${input.readyCount}/${modCount} modules ready — finish review so course publishing unlocks.`,
      ],
    };
  }

  if (hasPublished && enrolled > 0 && input.hasDraft) {
    return {
      tone: 'default',
      title: 'Healthy split: live training + draft work',
      summary: `${enrolled.toLocaleString()} learner${enrolled === 1 ? '' : 's'} on the live course; your draft changes stay private until publish.`,
      bullets: [],
    };
  }

  if (hasPublished && enrolled > 0) {
    return {
      tone: 'positive',
      title: 'Live training is active',
      summary: `${enrolled.toLocaleString()} enrolled on “${published!.title}” — keep an eye on module quality when you ship updates.`,
      bullets: [],
    };
  }

  if (hasPublished) {
    return {
      tone: 'default',
      title: 'Published course is set',
      summary: `“${published!.title}” v${String(published!.version)} is live with ${published!.modules?.length ?? 0} modules.`,
      bullets: [],
    };
  }

  return {
    tone: 'default',
    title: 'Keep building your draft',
    summary: 'Add modules, mark them ready, then publish the course when the narrative feels complete.',
    bullets: [],
  };
}

export function getLiveSectionCoachLine(input: {
  publishedLoading: boolean;
  publishedCourse: Course | null;
  enrolledCount: number | null;
}): string | null {
  if (input.publishedLoading) return null;
  if (!input.publishedCourse) return null;
  const n = input.enrolledCount;
  if (n === null) return null;
  if (n === 0) {
    return 'No reps enrolled yet — share access or run through Try as rep to validate the flow.';
  }
  if (n < 5) {
    return `Low enrollment (${n}) — nudge your team or check that invites point to this course.`;
  }
  return `${n.toLocaleString()} reps enrolled — updates you publish here apply to their next session.`;
}

export function getBuildSectionCoachLine(input: { hasDraft: boolean; courseTitle: string | undefined }): string {
  if (input.hasDraft) {
    return `You’re editing “${input.courseTitle || 'your draft'}”. Use the wizard only when you want a brand-new outline.`;
  }
  return 'Pick Hatch Course Wizard for a guided outline, or Company Information when your profile already reflects how you sell.';
}

export function getDraftModulesCoachLine(input: {
  course: Course | null;
  sortedModules: Module[];
  readyCount: number;
  draftModuleCount: number;
}): string | null {
  if (!input.course || input.sortedModules.length === 0) return null;
  if (input.draftModuleCount > 0) {
    return `Prioritize the ${input.draftModuleCount} draft module${input.draftModuleCount === 1 ? '' : 's'} — course publishing stays locked until all modules are ready.`;
  }
  if (input.readyCount === input.sortedModules.length && input.sortedModules.length > 0) {
    return 'All set — scroll up to publish, or reorder modules if the story should flow differently.';
  }
  return null;
}

export function getSavedDraftsCoachLine(input: {
  draftCourseCount: number;
  untitledDraftCount: number;
}): string | null {
  if (input.draftCourseCount <= 1) return null;
  const parts: string[] = [`${input.draftCourseCount} drafts saved — switch with Continue or delete strays.`];
  if (input.untitledDraftCount > 1) {
    parts.push(`${input.untitledDraftCount} are untitled; rename or remove duplicates so your team stays oriented.`);
  }
  return parts.join(' ');
}
