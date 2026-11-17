import { normalizeIntroPayload } from '@/features/hatch-course-rooms/screenFlow/normalizeIntroPayload';

/** Same defaults as IntroCard AdminIntroPreview / deriveSteps fallback. */
export const INTRO_DEFAULT_PATH_STEPS = [
  'Read the short lesson',
  'Practice what you just learned',
  'Finish with a quick voice check',
] as const;

export const INTRO_DEFAULT_REWARD = 'Finish this module to unlock the next one';

export type IntroEditorModel = {
  contentTitle: string;
  floorLabel: string;
  pathSteps: [string, string, string];
  rewardText: string;
  /** Kept for generation / learner briefing; not on the admin overview card. */
  body: string;
};

function padPathSteps(steps: string[]): [string, string, string] {
  const next = [...steps];
  while (next.length < 3) {
    next.push(INTRO_DEFAULT_PATH_STEPS[next.length] ?? '');
  }
  return [next[0] ?? '', next[1] ?? '', next[2] ?? ''];
}

export function parseIntroEditorModel(content: Record<string, unknown>): IntroEditorModel {
  const p = normalizeIntroPayload(content);
  let steps: string[] = [];
  if (p.objectives?.length) {
    steps = p.objectives.map((o) => o.text).filter(Boolean);
  } else if (p.whatYoullDo?.length) {
    steps = [...p.whatYoullDo];
  } else {
    steps = [...INTRO_DEFAULT_PATH_STEPS];
  }

  return {
    contentTitle: p.title?.trim() && !/^module intro$/i.test(p.title) ? p.title : '',
    floorLabel: p.floorLabel?.trim() || 'Module overview',
    pathSteps: padPathSteps(steps),
    rewardText: p.reward?.text?.trim() || INTRO_DEFAULT_REWARD,
    body: p.body?.trim() || '',
  };
}

export function introModelToContent(
  model: IntroEditorModel,
  base: Record<string, unknown>,
): Record<string, unknown> {
  const objectives = model.pathSteps.map((text, i) => ({
    num: String(i + 1).padStart(2, '0'),
    text:
      text.trim() ||
      INTRO_DEFAULT_PATH_STEPS[i] ||
      INTRO_DEFAULT_PATH_STEPS[INTRO_DEFAULT_PATH_STEPS.length - 1],
    tag: i === 0 ? 'read' : i === 1 ? 'apply' : 'voice',
  }));

  const rewardBase =
    base.reward && typeof base.reward === 'object' && !Array.isArray(base.reward)
      ? (base.reward as Record<string, unknown>)
      : {};

  return {
    ...base,
    title: model.contentTitle.trim() || 'Introduction',
    body: model.body,
    floorLabel: model.floorLabel.trim() || 'Module overview',
    whatYoullDo: objectives.map((o) => o.text),
    objectives,
    reward: {
      ...rewardBase,
      icon: typeof rewardBase.icon === 'string' ? rewardBase.icon : '🎯',
      label: typeof rewardBase.label === 'string' ? rewardBase.label : 'Reward',
      text: model.rewardText.trim() || INTRO_DEFAULT_REWARD,
    },
  };
}