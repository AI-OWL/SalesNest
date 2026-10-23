/**
 * Consistent practice stages for Training Hub.
 * Categories stay fixed across SalesNest; scenario copy can adapt per company.
 */

export type PracticeStageId =
  | 'start-conversation'
  | 'understand-needs'
  | 'present-solution'
  | 'handle-objections'
  | 'secure-next-step'
  | 'reconnect'
  | 'full-conversation';

export type PracticeDifficulty = 'Beginner' | 'Intermediate' | 'Advanced';

export interface PracticeStageScenario {
  id: string;
  /** Clear scenario title */
  title: string;
  /** The situation */
  situation: string;
  /** Practice goal */
  practiceGoal: string;
  difficulty: PracticeDifficulty;
  /** Approx minutes */
  durationMinutes: number;
  /** e.g. Phone */
  channel: string;
  /** e.g. Direct, skeptical prospect */
  prospectTone: string;
}

export interface PracticeStage {
  id: PracticeStageId;
  label: string;
  /** What the rep practices */
  description: string;
  /** Only full conversations should stay open as multi-stage practice. */
  isFullConversation?: boolean;
  scenarios: PracticeStageScenario[];
}

export const PRACTICE_STAGES: PracticeStage[] = [
  {
    id: 'start-conversation',
    label: 'Start the Conversation',
    description: 'Introductions, earning attention, building trust',
    scenarios: [
      {
        id: 'start-busy-prospect',
        title: 'Earn time with a busy prospect',
        situation:
          'You reached a decision maker who has two minutes before their next meeting and is ready to hang up.',
        practiceGoal:
          'Open cleanly, earn a short window of attention, and book a clearer follow up without sounding scripted.',
        difficulty: 'Intermediate',
        durationMinutes: 4,
        channel: 'Phone',
        prospectTone: 'Busy, polite but impatient',
      },
    ],
  },
  {
    id: 'understand-needs',
    label: 'Understand Their Needs',
    description: 'Asking questions, uncovering problems, confirming priorities',
    scenarios: [
      {
        id: 'needs-just-looking',
        title: 'Get past “I’m just looking”',
        situation:
          'A prospect says they are only browsing and avoids sharing budget, timeline, or what they are comparing.',
        practiceGoal:
          'Use discovery questions to uncover a real need and confirm what matters most before pitching.',
        difficulty: 'Intermediate',
        durationMinutes: 5,
        channel: 'Phone',
        prospectTone: 'Guarded, noncommittal',
      },
    ],
  },
  {
    id: 'present-solution',
    label: 'Present the Solution',
    description: 'Connecting the offer to the prospect’s needs',
    scenarios: [
      {
        id: 'present-fit-needs',
        title: 'Explain why this fits their needs',
        situation:
          'You already heard their priorities. Now they ask why your offer is the right fit versus what they have today.',
        practiceGoal:
          'Connect features to their stated needs and check understanding before moving toward a next step.',
        difficulty: 'Intermediate',
        durationMinutes: 5,
        channel: 'Phone',
        prospectTone: 'Curious, evaluating options',
      },
    ],
  },
  {
    id: 'handle-objections',
    label: 'Handle Objections',
    description: 'Responding to hesitation and concerns',
    scenarios: [
      {
        id: 'objection-price-high',
        title: 'Respond to “Your price is too high”',
        situation: 'A prospect likes your offer but says a competitor costs less.',
        practiceGoal:
          'Explain the value and agree on a next step without immediately discounting.',
        difficulty: 'Intermediate',
        durationMinutes: 5,
        channel: 'Phone',
        prospectTone: 'Direct, skeptical prospect',
      },
    ],
  },
  {
    id: 'secure-next-step',
    label: 'Secure the Next Step',
    description: 'Asking for an appointment, commitment, or sale',
    scenarios: [
      {
        id: 'close-ask-commit',
        title: 'Ask an interested prospect to commit',
        situation:
          'The prospect seems interested and asks a few logistics questions, but has not agreed to a clear next step.',
        practiceGoal:
          'Summarize mutual interest and ask for a specific commitment without sounding pushy.',
        difficulty: 'Intermediate',
        durationMinutes: 4,
        channel: 'Phone',
        prospectTone: 'Warm but hesitant',
      },
    ],
  },
  {
    id: 'reconnect',
    label: 'Reconnect with Prospects',
    description: 'Restarting conversations and stalled opportunities',
    scenarios: [
      {
        id: 'reconnect-went-quiet',
        title: 'Reengage a prospect who went quiet',
        situation:
          'A promising prospect stopped replying two weeks ago after a good first conversation.',
        practiceGoal:
          'Reopen the thread with a useful reason to talk and invite a clear yes or no next step.',
        difficulty: 'Beginner',
        durationMinutes: 4,
        channel: 'Phone',
        prospectTone: 'Distracted, slightly awkward',
      },
    ],
  },
  {
    id: 'full-conversation',
    label: 'Full Sales Conversation',
    description: 'Practicing several stages together',
    isFullConversation: true,
    scenarios: [
      {
        id: 'full-intro-to-decision',
        title: 'Guide a new prospect from introduction to decision',
        situation:
          'You are speaking with a new prospect who does not know your company yet and will decide whether to move forward on this call.',
        practiceGoal:
          'Move through open, discover, present, handle pushback, and ask for a next step in one continuous conversation.',
        difficulty: 'Advanced',
        durationMinutes: 10,
        channel: 'Phone',
        prospectTone: 'Neutral, evaluative',
      },
    ],
  },
];

export function formatPracticeDifficultyDuration(
  difficulty: PracticeDifficulty,
  durationMinutes: number,
): string {
  return `${difficulty} · About ${durationMinutes} minutes`;
}

export function formatPracticeConversationContext(
  channel: string,
  prospectTone: string,
): string {
  return `${channel} · ${prospectTone}`;
}

/** Build a custom practice prompt; optionally ground it in company industry language. */
export function buildPracticeStagePrompt(
  stage: PracticeStage,
  scenario: PracticeStageScenario,
  industryLabel?: string | null,
): string {
  const industry =
    industryLabel && industryLabel.trim()
      ? `Company / industry context: ${industryLabel.trim()}.`
      : 'Use the company knowledge available for this workspace when relevant.';

  return [
    `Practice stage: ${stage.label}.`,
    `Scenario: ${scenario.title}.`,
    `Situation: ${scenario.situation}`,
    `Practice goal: ${scenario.practiceGoal}`,
    `Conversation context: ${formatPracticeConversationContext(scenario.channel, scenario.prospectTone)}.`,
    `Difficulty: ${scenario.difficulty}. Keep the call about ${scenario.durationMinutes} minutes.`,
    industry,
    stage.isFullConversation
      ? 'Run a full multi-stage sales conversation from introduction through a decision or next step.'
      : 'Stay focused on this single stage. Do not expand into a full end-to-end sales call.',
    'You are the prospect. Stay in character and push the rep to practice the goal above.',
  ].join('\n');
}
