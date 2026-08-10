/**
 * Classifies normalized read moments (+ raw JSON / blockType) into interactive formats.
 * Battlecard harvest and narration are outside this resolver.
 */

import type { StandardReadMoment } from './standardReadTypes';

export type InteractionFormat =
  | 'flip_card_stack'
  | 'predict_then_meet'
  | 'order_the_flow'
  | 'tune_the_line'
  | 'annotate_example'
  | 'column_toggle';

/** Spectrum / judgment blocks — TuneTheLine. Cross-module (Pitch + future). */
export const SPECTRUM_BLOCK_TYPES: readonly string[] = ['read_pitch_delivery'];

/**
 * Explicit sequential block_types only (pass 1) — OrderTheFlow.
 * Objection Handling pilot: listening + redirect frameworks.
 */
export const ORDER_FLOW_BLOCK_TYPES: readonly string[] = [
  'read_objection_listening',
  'read_objection_redirect',
];

/**
 * Canonical sequences from new-hire template bundles.
 * Used when live JSON lacks sections[].items[] but the block_type is allowlisted.
 */
export const ORDER_FLOW_DEFAULTS: Record<
  string,
  { items: string[]; label: string }
> = {
  read_objection_listening: {
    label: 'Pause and clarify',
    items: ['reflect', 'ask one clarifier', 'then respond'],
  },
  read_objection_redirect: {
    label: 'Redirect with purpose',
    items: ['acknowledge', 'clarify', 'bridge to next step'],
  },
};

export type InteractionCluster =
  | { format: 'flip_card_stack'; moments: StandardReadMoment[] }
  | {
      format: 'predict_then_meet';
      traits: string[];
      oftenPrioritizes: string[];
      raw: Record<string, unknown>;
    }
  | { format: 'order_the_flow'; items: string[]; label?: string }
  | { format: 'tune_the_line'; blockType: string; raw: Record<string, unknown> }
  | {
      format: 'annotate_example';
      quote: StandardReadMoment;
      avoid?: StandardReadMoment;
    }
  | { format: 'column_toggle'; columns: Record<string, unknown>[] };

type JsonRecord = Record<string, unknown>;

function asRecord(value: unknown): JsonRecord {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as JsonRecord)
    : {};
}

function asList(value: unknown): unknown[] {
  return Array.isArray(value) ? value : [];
}

function str(value: unknown): string {
  return typeof value === 'string' ? value.trim() : '';
}

function stringItems(value: unknown): string[] {
  return asList(value)
    .map((x) => str(x))
    .filter(Boolean);
}

function dialogueText(value: unknown): string {
  if (typeof value === 'string') return value.trim();
  const row = asRecord(value);
  return (
    str(row.dialogue) ||
    str(row.body) ||
    str(row.text) ||
    str(row.content) ||
    str(row.script)
  );
}

function extractOrderItems(raw: JsonRecord): { items: string[]; label?: string } | null {
  const sections = asList(raw.sections).length
    ? asList(raw.sections)
    : asList(raw.reading_sections);

  for (const sec of sections) {
    const row = asRecord(sec);
    const items = stringItems(row.items);
    if (items.length >= 2) {
      return {
        items,
        label: str(row.heading) || undefined,
      };
    }
  }

  // blocks[].type === 'steps'
  for (const block of asList(raw.blocks)) {
    const row = asRecord(block);
    if (str(row.type) === 'steps') {
      const steps = stringItems(row.steps);
      if (steps.length >= 2) {
        return { items: steps, label: 'Steps' };
      }
    }
  }

  return null;
}

function hasPersonalityShape(blockType: string, raw: JsonRecord): boolean {
  return (
    blockType.startsWith('read_icp_personality_') ||
    stringItems(raw.traits).length > 0 ||
    stringItems(raw.oftenPrioritizes).length > 0
  );
}

function hasColumns(raw: JsonRecord): boolean {
  return asList(raw.columns).length > 0;
}

function hasExampleCards(raw: JsonRecord): boolean {
  return asList(raw.cards).length > 0;
}

/** Pull quote/avoid pairs from good/bad fields that normalize may not have flattened. */
function extractAnnotateFromRaw(raw: JsonRecord): InteractionCluster[] {
  const clusters: InteractionCluster[] = [];
  const content = asRecord(raw.content);
  const nestedExamples = asRecord(raw.examples || content.examples);

  const singleGood =
    dialogueText(raw.good_example) ||
    dialogueText(raw.goodExample) ||
    dialogueText(content.good_example) ||
    dialogueText(content.goodExample) ||
    dialogueText(nestedExamples.good_example) ||
    dialogueText(nestedExamples.goodExample);

  const singleBad =
    dialogueText(raw.bad_example) ||
    dialogueText(raw.badExample) ||
    dialogueText(content.bad_example) ||
    dialogueText(content.badExample) ||
    dialogueText(nestedExamples.bad_example) ||
    dialogueText(nestedExamples.badExample);

  if (singleGood) {
    clusters.push({
      format: 'annotate_example',
      quote: { kind: 'quote', label: 'Say this:', text: singleGood },
      avoid: singleBad
        ? { kind: 'avoid', label: 'Not this:', text: singleBad }
        : undefined,
    });
  }

  const goodList = [
    ...asList(raw.good_examples),
    ...asList(raw.goodExamples),
    ...asList(content.good_examples),
  ];
  const badList = [
    ...asList(raw.bad_examples),
    ...asList(raw.badExamples),
    ...asList(content.bad_examples),
  ];
  const pairCount = Math.max(goodList.length, badList.length);
  for (let i = 0; i < pairCount; i += 1) {
    const g = dialogueText(goodList[i]);
    const b = dialogueText(badList[i]);
    if (!g && !b) continue;
    if (g) {
      clusters.push({
        format: 'annotate_example',
        quote: { kind: 'quote', label: 'Say this:', text: g },
        avoid: b ? { kind: 'avoid', label: 'Not this:', text: b } : undefined,
      });
    }
  }

  // Prose sections: "A strong response is: '...'" / "A weak response would be, '...'"
  const proseBlocks = [
    ...asList(raw.content),
    ...asList(raw.sections),
    ...asList(content.sections),
  ];
  for (const block of proseBlocks) {
    const row = asRecord(block);
    const body =
      str(row.body) ||
      str(row.section_body) ||
      str(row.text) ||
      (typeof block === 'string' ? block.trim() : '');
    if (!body) continue;
    // Prefer paired capture so apostrophes inside the line don't truncate early.
    const paired =
      body.match(
        /strong response[^:]*:\s*['']([\s\S]+?)['']\s*(?:A |a )?weak response[^'']*['']([\s\S]+?)['']/i,
      ) ||
      body.match(
        /(?:great|strong) (?:rep would )?respond(?: with)?(?:,| would be)?\s*['']([\s\S]+?)[''][\s\S]{0,80}?(?:weak response|in contrast)[^'']*['']([\s\S]+?)['']/i,
      );
    const strong = paired?.[1]?.trim();
    const weak = paired?.[2]?.trim();
    if (strong) {
      clusters.push({
        format: 'annotate_example',
        quote: {
          kind: 'quote',
          label: str(row.heading) || str(row.section_heading) || 'Say this:',
          text: strong,
        },
        avoid: weak
          ? { kind: 'avoid', label: 'Not this:', text: weak }
          : undefined,
      });
    }
  }

  return clusters;
}

/** Walk moments into annotate pairs + point runs (and leftover singles). */
function clusterFromMoments(moments: StandardReadMoment[]): InteractionCluster[] {
  const clusters: InteractionCluster[] = [];
  let i = 0;

  while (i < moments.length) {
    const cur = moments[i];
    const next = moments[i + 1];

    if (cur.kind === 'quote' && next?.kind === 'avoid') {
      clusters.push({ format: 'annotate_example', quote: cur, avoid: next });
      i += 2;
      continue;
    }

    if (cur.kind === 'quote' || cur.kind === 'avoid') {
      if (cur.kind === 'quote') {
        clusters.push({ format: 'annotate_example', quote: cur });
      } else {
        clusters.push({
          format: 'annotate_example',
          quote: { ...cur, kind: 'quote', label: cur.label || 'Example' },
        });
      }
      i += 1;
      continue;
    }

    if (cur.kind === 'point') {
      const batch: StandardReadMoment[] = [];
      while (i < moments.length && moments[i].kind === 'point') {
        batch.push(moments[i]);
        i += 1;
      }
      clusters.push({ format: 'flip_card_stack', moments: batch });
      continue;
    }

    i += 1;
  }

  return clusters;
}

/**
 * Resolve which interactive format(s) to render for a read block.
 * Priority: columns → spectrum allowlist → traits → order allowlist →
 * annotate (cards/pairs/raw good-bad) → plain point runs (flip cards).
 */
export function resolveInteractionFormat(args: {
  moments: StandardReadMoment[];
  rawContent: Record<string, unknown>;
  blockType: string;
  spectrumAllowlist?: readonly string[];
  orderAllowlist?: readonly string[];
}): InteractionCluster[] {
  const {
    moments,
    rawContent,
    blockType,
    spectrumAllowlist = SPECTRUM_BLOCK_TYPES,
    orderAllowlist = ORDER_FLOW_BLOCK_TYPES,
  } = args;
  const raw = asRecord(rawContent);

  // Block-level shape routes (exclusive for pass 1 — one primary interactive surface).
  if (hasColumns(raw)) {
    return [
      {
        format: 'column_toggle',
        columns: asList(raw.columns).map((c) => asRecord(c)),
      },
    ];
  }

  if (spectrumAllowlist.includes(blockType)) {
    return [{ format: 'tune_the_line', blockType, raw }];
  }

  if (hasPersonalityShape(blockType, raw)) {
    return [
      {
        format: 'predict_then_meet',
        traits: stringItems(raw.traits),
        oftenPrioritizes: stringItems(raw.oftenPrioritizes),
        raw,
      },
    ];
  }

  if (orderAllowlist.includes(blockType)) {
    const ordered = extractOrderItems(raw) ?? ORDER_FLOW_DEFAULTS[blockType] ?? null;
    if (ordered) {
      return [
        {
          format: 'order_the_flow',
          items: ordered.items,
          label: ordered.label,
        },
      ];
    }
  }

  // Quote/avoid from normalized moments, cards, or raw good/bad fields / prose.
  if (hasExampleCards(raw) || moments.some((m) => m.kind === 'quote' || m.kind === 'avoid')) {
    const fromMoments = clusterFromMoments(moments);
    if (fromMoments.some((c) => c.format === 'annotate_example')) {
      return fromMoments;
    }
  }

  const fromRaw = extractAnnotateFromRaw(raw);
  if (fromRaw.length) {
    return fromRaw;
  }

  const fallback = clusterFromMoments(moments);
  if (fallback.length) return fallback;

  return [
    {
      format: 'flip_card_stack',
      moments: moments.length
        ? moments
        : [{ kind: 'point', text: 'Lesson content is being prepared.' }],
    },
  ];
}
