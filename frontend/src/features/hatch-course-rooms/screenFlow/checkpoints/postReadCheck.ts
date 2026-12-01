/**
 * Resolve / validate / placeholder for nested read.postReadCheck (Feature 1).
 * Runtime never skips a check: invalid/missing → catalog placeholder pack.
 */

import { isCheckpointBlockType, type CheckpointBlockType } from './checkpointTypes';
import {
  checkpointSessionUsesFallback,
  payloadMarksContentFallback,
} from './checkpointPlaceholder';
import {
  isCheckpointQuestionItem,
  type CheckpointQuestionItem,
  type CheckpointQuestionVariantByType,
  type PostReadCheck,
} from './checkpointQuestionContract';

export const POST_READ_CHECK_ITEM_COUNT = 3;

const PLACEHOLDER_EXPLANATION =
  'This is a placeholder check while lesson-specific questions are authored. Focus on the principle, then try again.';

function withExplanation<T extends Record<string, unknown>>(
  payload: T,
  explanation = PLACEHOLDER_EXPLANATION,
): T & { explanation: string } {
  return { ...payload, explanation };
}

/** Catalog-style examples (mirrors block_registry) — used when content is missing/invalid. */
export function catalogExampleVariant(
  type: CheckpointBlockType,
): CheckpointQuestionVariantByType[CheckpointBlockType] {
  switch (type) {
    case 'checkpoint_fill_blank':
      return withExplanation({
        sentence:
          'When a buyer says price is the issue, start by ___ before defending the number.',
        options: [
          "naming the concern and asking what 'expensive' means",
          'listing every feature that justifies the cost',
          'offering a discount to keep the deal moving',
        ],
        correct: "naming the concern and asking what 'expensive' means",
      });
    case 'checkpoint_predict_reveal':
      return withExplanation({
        question: 'After you acknowledge a price objection, what usually happens next?',
        options: [
          "The buyer softens and names what 'expensive' really means",
          'The buyer immediately asks for a discount percentage',
        ],
        correctIndex: 0 as 0 | 1,
        reveal:
          "Naming the concern first often opens the real constraint — budget process, comparison, or timing — not a discount demand.",
        explanation:
          "Naming the concern first often opens the real constraint — budget process, comparison, or timing — not a discount demand.",
      });
    case 'checkpoint_traffic_light':
      return withExplanation({
        prompt: 'Sort each first touch LinkedIn line by quality.',
        greenLabel: 'Send it',
        yellowLabel: 'Rewrite',
        redLabel: "Don't send",
        items: [
          {
            id: 'a',
            text: 'Saw the Austin eng hiring spike — how are you keeping panels out of evenings?',
            zone: 'green' as const,
          },
          {
            id: 'b',
            text: 'Congrats on the growth — curious if scheduling is getting harder.',
            zone: 'yellow' as const,
          },
          {
            id: 'c',
            text: 'We automate interview scheduling with AI. Book a 15 min demo:',
            zone: 'red' as const,
          },
          {
            id: 'd',
            text: 'Our platform has Slack nudges, calendar sync, and scorecards.',
            zone: 'red' as const,
          },
        ],
      });
    case 'checkpoint_tune_the_line':
      return withExplanation({
        leftLabel: 'Too soft',
        rightLabel: 'Too pushy',
        variants: [
          'No worries — we can talk whenever.',
          'I hear you on timing — when would a short next step make sense?',
          "Let's lock a follow-up this week so we don't lose momentum.",
          'You need to decide by Friday or we walk.',
        ],
        correctMin: 35,
        correctMax: 60,
      });
    case 'checkpoint_build_response':
      return withExplanation({
        prompt: 'Build the reply in the right order.',
        chips: [
          'I hear price is front of mind.',
          "What does expensive look like compared to today?",
          'If we can show a clear ROI path, what happens next?',
        ],
      });
    case 'checkpoint_circle_category':
      return withExplanation({
        buyerLine: "We're happy with what we have — maybe next quarter.",
        categories: ['Timing / status quo', 'Budget', 'Authority', 'Need unclear'],
        correct: 'Timing / status quo',
      });
    case 'checkpoint_rank_priority':
      return withExplanation({
        prompt: 'Rank what to clarify first when qualifying.',
        items: [
          { id: '1', text: 'The problem they own and feel urgency on' },
          { id: '2', text: 'Who else influences the decision' },
          { id: '3', text: 'Preferred timeline for a change' },
          { id: '4', text: 'Nice to have feature wishlist' },
        ],
      });
    case 'checkpoint_mcq':
      return withExplanation({
        question:
          "What should you do first when a buyer says 'we're happy with our ATS'?",
        options: [
          'Acknowledge the ATS, then isolate scheduling friction',
          'List every HarborFlow feature that beats the ATS',
          'Offer a discount to switch systems this quarter',
          'Ask them to forward their ATS contract',
        ],
        correct: 'Acknowledge the ATS, then isolate scheduling friction',
      });
    case 'checkpoint_true_false':
      return withExplanation({
        statement:
          "You should lead a HarborFlow open with customer logos and ROI before naming the buyer's scheduling friction.",
        correct: false,
      });
    case 'checkpoint_type_answer':
      return withExplanation({
        prompt: 'In one short phrase: what comes before proof in a strong open?',
        acceptedAnswers: [
          'buyer relevance',
          'relevance',
          'naming the friction',
          'a specific observation',
          'diagnose the problem first',
          'earn relevance before ROI',
        ],
        keywords: ['relevance'],
        maxLen: 80,
      });
    default: {
      const _e: never = type;
      void _e;
      return withExplanation({
        sentence: 'Focus on ___ before you pitch.',
        options: ['the buyer problem', 'your feature list', 'the discount'],
        correct: 'the buyer problem',
      }) as CheckpointQuestionVariantByType['checkpoint_fill_blank'];
    }
  }
}

function alternateFor(
  type: CheckpointBlockType,
  index: number,
): CheckpointQuestionVariantByType[CheckpointBlockType] {
  const base = catalogExampleVariant(type);
  return {
    ...base,
    explanation: `${PLACEHOLDER_EXPLANATION} (related take ${index + 2})`,
  } as CheckpointQuestionVariantByType[CheckpointBlockType];
}

export function buildPlaceholderPostReadCheck(): PostReadCheck {
  const types: CheckpointBlockType[] = [
    'checkpoint_fill_blank',
    'checkpoint_circle_category',
    'checkpoint_predict_reveal',
  ];
  const items = types.map((type, i) => {
    const primary = catalogExampleVariant(type);
    const item: CheckpointQuestionItem = {
      id: `placeholder-${i + 1}`,
      type,
      taughtPoint: 'Placeholder — replace with lesson-specific checks',
      primary,
      alternates: [alternateFor(type, 0)],
    } as CheckpointQuestionItem;
    return item;
  });
  return { version: 1, items };
}

export function isValidPostReadCheck(value: unknown): value is PostReadCheck {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const row = value as Record<string, unknown>;
  if (row.version !== 1) return false;
  if (!Array.isArray(row.items) || row.items.length !== POST_READ_CHECK_ITEM_COUNT) {
    return false;
  }
  return row.items.every((item) => isCheckpointQuestionItem(item));
}

function extractPostReadCheck(payload: Record<string, unknown> | null | undefined): unknown {
  if (!payload) return undefined;
  if (payload.postReadCheck) return payload.postReadCheck;
  const nested = payload.payload;
  if (nested && typeof nested === 'object' && !Array.isArray(nested)) {
    const inner = (nested as Record<string, unknown>).postReadCheck;
    if (inner) return inner;
  }
  return undefined;
}

/**
 * Read nested postReadCheck from a read payload.
 * Unique lesson packs win even if they are nested or not exactly 3 items.
 * Missing/invalid packs return the catalog placeholder (caller may skip it).
 */
export function resolvePostReadCheck(
  payload: Record<string, unknown> | null | undefined,
): { check: PostReadCheck; fromPlaceholder: boolean } {
  if (payloadMarksContentFallback(payload)) {
    return { check: buildPlaceholderPostReadCheck(), fromPlaceholder: true };
  }
  const raw = extractPostReadCheck(payload);
  if (isValidPostReadCheck(raw)) {
    const usesFallback = checkpointSessionUsesFallback(raw);
    return { check: raw, fromPlaceholder: usesFallback };
  }
  if (raw && typeof raw === 'object' && !Array.isArray(raw)) {
    const row = raw as Record<string, unknown>;
    if (payloadMarksContentFallback(row) || checkpointSessionUsesFallback(row as PostReadCheck)) {
      return { check: buildPlaceholderPostReadCheck(), fromPlaceholder: true };
    }
    const items = Array.isArray(row.items)
      ? row.items.filter((item) => isCheckpointQuestionItem(item))
      : [];
    if (items.length > 0) {
      const check: PostReadCheck = {
        version: 1,
        items: items.slice(0, POST_READ_CHECK_ITEM_COUNT),
      };
      return {
        check,
        fromPlaceholder: checkpointSessionUsesFallback(check),
      };
    }
  }
  return { check: buildPlaceholderPostReadCheck(), fromPlaceholder: true };
}

/** Strip postReadCheck so lesson paginators never treat it as teaching content. */
export function omitPostReadCheck<T extends Record<string, unknown>>(raw: T): T {
  if (!('postReadCheck' in raw)) return raw;
  const next = { ...raw };
  delete next.postReadCheck;
  return next;
}

export function readPayloadHasPostReadCheckField(
  payload: Record<string, unknown> | null | undefined,
): boolean {
  return Boolean(payload && 'postReadCheck' in payload);
}

export function isCheckpointTypeString(value: string): value is CheckpointBlockType {
  return isCheckpointBlockType(value);
}
