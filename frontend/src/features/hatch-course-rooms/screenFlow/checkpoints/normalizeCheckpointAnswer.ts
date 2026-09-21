/**
 * Local normalize + fuzzy grading for checkpoint_type_answer.
 * No live LLM grading — matches acceptedAnswers / optional keywords after normalize.
 */

/** Lowercase, strip punctuation, collapse whitespace. */
export function normalizeCheckpointAnswer(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Light stem so related forms share a root without a full NLP stack. */
function lightStem(token: string): string {
  let t = token;
  if (t.length > 7 && t.endsWith('ational')) t = t.slice(0, -7); // operational → oper
  else if (t.length > 6 && t.endsWith('ation')) t = t.slice(0, -5); // operation → oper
  else if (t.length > 5 && t.endsWith('ing')) t = t.slice(0, -3);
  else if (t.length > 4 && t.endsWith('ed')) t = t.slice(0, -2);
  else if (t.length > 4 && t.endsWith('ion')) t = t.slice(0, -3);
  else if (t.length > 3 && t.endsWith('es')) t = t.slice(0, -2);
  else if (t.length > 3 && t.endsWith('s') && !t.endsWith('ss')) t = t.slice(0, -1);
  if (t.length > 5 && t.endsWith('al')) t = t.slice(0, -2);
  return t;
}

/** Small closed synonym sets for common short-answer drift (not a thesaurus). */
const SYNONYM_GROUPS: string[][] = [
  ['problem', 'issue', 'challenge', 'hurdle', 'pain', 'friction', 'bottleneck'],
  ['operational', 'operations', 'operating', 'oper'],
  ['urgency', 'urgent', 'pressure'],
  ['cost', 'expense', 'expenses', 'price'],
  ['felt', 'perceived', 'real'],
  ['invite', 'bring', 'include', 'engage', 'get', 'involve'],
  ['manager', 'managers', 'hm'],
  ['qualify', 'identify', 'clarify', 'evaluate', 'assess'],
  ['need', 'necessity', 'requirement', 'requirements'],
  ['orchestration', 'orchestrat', 'coordination', 'coordinat', 'management'],
  ['panel', 'panels'],
  ['scheduling', 'schedule', 'schedul'],
  ['observation', 'insight', 'detail'],
  ['permission', 'consent', 'authorization', 'agreement'],
  ['specific', 'particular', 'concrete', 'tangible', 'clear'],
  ['hiring', 'recruitment', 'recruit', 'staffing'],
];

const SYNONYM_OF = (() => {
  const map = new Map<string, Set<string>>();
  for (const group of SYNONYM_GROUPS) {
    const stemmed = group.map((g) => lightStem(g));
    const set = new Set(stemmed);
    for (const s of stemmed) map.set(s, set);
  }
  return map;
})();

function tokenSet(normalized: string): Set<string> {
  const STOP = new Set([
    'a',
    'an',
    'the',
    'of',
    'to',
    'in',
    'on',
    'for',
    'and',
    'or',
    'is',
    'are',
    'be',
    'with',
    'that',
    'this',
    'it',
    'related',
    'associated',
    'about',
    'ability',
    'system',
    'support',
  ]);
  const out = new Set<string>();
  for (const raw of normalized.split(' ')) {
    if (!raw || STOP.has(raw)) continue;
    out.add(lightStem(raw));
  }
  return out;
}

function tokensCompatible(a: string, b: string): boolean {
  if (a === b) return true;
  if (a.length >= 4 && b.length >= 4 && (a.startsWith(b) || b.startsWith(a))) return true;
  const synA = SYNONYM_OF.get(a);
  if (synA && synA.has(b)) return true;
  return false;
}

function tokenOverlapRatio(a: Set<string>, b: Set<string>): number {
  if (a.size === 0 || b.size === 0) return 0;
  let hit = 0;
  for (const ta of a) {
    for (const tb of b) {
      if (tokensCompatible(ta, tb)) {
        hit += 1;
        break;
      }
    }
  }
  return hit / Math.min(a.size, b.size);
}

function keywordPhrasePresent(
  normalizedAnswer: string,
  answerTokens: Set<string>,
  keyword: string,
): boolean {
  const phrase = normalizeCheckpointAnswer(keyword);
  if (!phrase) return false;
  if (normalizedAnswer.includes(phrase)) return true;
  const parts = [...tokenSet(phrase)];
  if (parts.length === 0) return false;
  return parts.every((p) => {
    if (answerTokens.has(p)) return true;
    for (const t of answerTokens) if (tokensCompatible(t, p)) return true;
    return false;
  });
}

/**
 * True when the learner answer matches an accepted paraphrase, or (when
 * keywords are provided) contains the key terms after normalize.
 *
 * Matching layers (any one is enough):
 * 1. Exact normalize match
 * 2. Containment (answer contains accepted / accepted contains answer)
 * 3. Token overlap ≥ 0.33 against any accepted paraphrase (stem + prefix + synonyms)
 * 4. Keywords: all phrases present (multi-word OK), OR ≥ half of keywords + overlap ≥ 0.25
 */
export function gradeTypeAnswer(
  answer: string,
  acceptedAnswers: string[],
  keywords?: string[] | null,
): boolean {
  const normalized = normalizeCheckpointAnswer(answer);
  if (!normalized) return false;

  const accepted = (acceptedAnswers || [])
    .map((a) => normalizeCheckpointAnswer(a))
    .filter(Boolean);
  if (accepted.some((a) => a === normalized)) return true;

  if (
    accepted.some(
      (a) =>
        (a.length >= 3 && normalized.includes(a)) ||
        (normalized.length >= 3 && a.includes(normalized)),
    )
  ) {
    return true;
  }

  const answerTokens = tokenSet(normalized);
  let bestOverlap = 0;
  let bestHits = 0;
  for (const a of accepted) {
    const accTokens = tokenSet(a);
    const overlap = tokenOverlapRatio(answerTokens, accTokens);
    let hits = 0;
    for (const ta of answerTokens) {
      for (const tb of accTokens) {
        if (tokensCompatible(ta, tb)) {
          hits += 1;
          break;
        }
      }
    }
    if (overlap > bestOverlap) bestOverlap = overlap;
    if (hits > bestHits) bestHits = hits;
    if (overlap >= 0.33) return true;
    // Two shared content tokens is enough for short answers.
    if (hits >= 2 && Math.min(answerTokens.size, accTokens.size) <= 5) return true;
  }

  const keys = (keywords || []).map((k) => String(k || '').trim()).filter(Boolean);
  if (keys.length > 0) {
    const hits = keys.filter((k) => keywordPhrasePresent(normalized, answerTokens, k));
    if (hits.length === keys.length) return true;
    const need = Math.max(1, Math.ceil(keys.length / 2));
    if (hits.length >= need && (bestOverlap >= 0.25 || bestHits >= 1)) return true;
  }

  return false;
}
