/**
 * Per-section checkpoint resolution for Objection Handling tutor shell.
 *
 * Most attachments are CONTENT-DRIVEN (good/bad pairs → spot-the-shift).
 * One pedagogical exception is explicitly named below — do not bury it.
 */

import { ORDER_FLOW_DEFAULTS } from '../resolveInteractionFormat';
import type { StandardReadMoment } from '../standardReadTypes';
import type { TutorReadSection } from './tutorReadSections';
import {
  hasSpotTheShiftStructure,
  prepareSpotTheShiftQuote,
  wrapLeverInBold,
} from './repLever';

export type SectionCheckpoint =
  | {
      kind: 'whats-next';
      items: string[];
      label: string;
    }
  | { kind: 'rate-your-gut' }
  | {
      kind: 'spot-the-shift';
      quote: StandardReadMoment;
    };

/**
 * SPECIAL CASE (not content-driven):
 * `read_objection_redirect` gets a pedagogical what's-next sequence
 * (acknowledge → clarify → bridge) injected on the FIRST section even though
 * live JSON does not author those steps as items[]. This is an assumption for
 * the Objection Handling tutor pilot — it may not hold for other orgs' redirect
 * content. Do NOT generalize this into detection yet.
 */
export const REDIRECT_WHATS_NEXT_HARDCODED = {
  blockType: 'read_objection_redirect' as const,
  /** Attach to first section index only. */
  sectionIndex: 0,
  items: ORDER_FLOW_DEFAULTS.read_objection_redirect.items,
  label: ORDER_FLOW_DEFAULTS.read_objection_redirect.label,
};

/** Structural: rate-your-gut on whatever the first section of confidence is. */
const RATE_YOUR_GUT_FIRST_SECTION_BLOCK = 'read_objection_confidence';

/** Practice handoff — never attach checkpoints even if good/bad exists. */
const NO_CHECKPOINT_BLOCKS = new Set(['read_objection_practice_intro']);

/**
 * Build a spot-the-shift quote only from real example structure:
 * - section.goodBad (block/section good_example pair), or
 * - a moment that itself contains Buyer/Rep dialogue or an explicit
 *   "strong rep/example … 'quote'" — never plain narrative tips.
 */
function quoteFromGoodBad(section: TutorReadSection): StandardReadMoment | null {
  const candidates: string[] = [];

  const good = section.goodBad?.good?.trim();
  if (good) candidates.push(good);

  // Only scan moments when this section has no attached pair — otherwise the
  // pair is the source of truth (and narrative tips must not compete with it).
  if (!good) {
    for (const m of section.moments) {
      const text = m.text.trim();
      if (!text) continue;
      if (m.kind === 'quote' || hasSpotTheShiftStructure(text)) {
        candidates.push(text);
      }
    }
  }

  for (const raw of candidates) {
    const prep = prepareSpotTheShiftQuote(raw);
    if (!prep) continue;
    return {
      kind: 'quote',
      label: 'Say this',
      text: wrapLeverInBold(prep.display, prep.lever),
    };
  }
  return null;
}

function sectionHasSpotCandidate(section: TutorReadSection): boolean {
  return quoteFromGoodBad(section) != null;
}

/**
 * Resolve checkpoint for one paginated section.
 * Order of precedence on a single section:
 * 1. practice_intro → none
 * 2. hardcoded redirect what's-next (first section only)
 * 3. rate-your-gut on confidence first section
 * 4. content-driven spot-the-shift when a good/strong REP lever is detectable
 *
 * When `allSections` is provided, moment-only strong examples (no goodBad pair)
 * fire on the first matching section only — avoids double-dipping across
 * alternating strong/weak example pages.
 */
export function resolveSectionCheckpoint(
  blockType: string,
  sectionIndex: number,
  section: TutorReadSection,
  allSections?: TutorReadSection[],
): SectionCheckpoint | null {
  if (NO_CHECKPOINT_BLOCKS.has(blockType)) return null;

  if (
    blockType === REDIRECT_WHATS_NEXT_HARDCODED.blockType &&
    sectionIndex === REDIRECT_WHATS_NEXT_HARDCODED.sectionIndex
  ) {
    return {
      kind: 'whats-next',
      items: REDIRECT_WHATS_NEXT_HARDCODED.items,
      label: REDIRECT_WHATS_NEXT_HARDCODED.label,
    };
  }

  if (blockType === RATE_YOUR_GUT_FIRST_SECTION_BLOCK && sectionIndex === 0) {
    return { kind: 'rate-your-gut' };
  }

  const quote = quoteFromGoodBad(section);
  if (!quote) return null;

  // Pair-backed sections always qualify. Moment-only examples: first hit only.
  if (!section.goodBad && allSections && allSections.length > 1) {
    const firstIdx = allSections.findIndex(
      (s) => !s.goodBad && sectionHasSpotCandidate(s),
    );
    if (firstIdx >= 0 && firstIdx !== sectionIndex) return null;
  }

  return { kind: 'spot-the-shift', quote };
}
