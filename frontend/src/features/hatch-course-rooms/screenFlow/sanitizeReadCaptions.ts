/**
 * Strip generator meta captions that leak into learner-facing read copy.
 * Captions are only for quote/avoid why-notes — never teaching points.
 */

import type { StandardReadMoment, StandardReadMomentKind } from './standardReadTypes';

const META_CAPTION_RE =
  /^\s*(focus on|remember to|make sure|emphasize|ensure that|keep (?:it|this)|aim to|try to|be sure to|don't forget|note to (?:self|writer|author)|writing tip|coach tip)\b/i;

/** Essay / rubric critique — never show or speak as Hatch Coach. */
const STIFF_WHY_RE =
  /\b(this response|the response|lacks specificity|fails to connect|fail to connect|tangible benefits|does not connect|doesn't connect|lacks clarity|insufficient|inadequate|fails to|operational benefit|relevance to)\b/i;

export function isMetaCaption(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  if (META_CAPTION_RE.test(t)) return true;
  if (t.toLowerCase().startsWith('focus on ') && t.length < 160) return true;
  return false;
}

/** True for stiff grading language that should never reach the learner. */
export function isStiffWhyCaption(text: string): boolean {
  const t = text.trim();
  if (!t) return true;
  return STIFF_WHY_RE.test(t);
}

/** Keep caption only for quote/avoid why-notes; drop points + meta notes. */
export function sanitizeMomentCaption(
  kind: StandardReadMomentKind | string | undefined,
  caption: string | undefined | null,
): string | undefined {
  const text = typeof caption === 'string' ? caption.trim() : '';
  if (!text) return undefined;
  const k = (kind || '').trim().toLowerCase();
  if (k === 'point' || !k) return undefined;
  if (k !== 'quote' && k !== 'avoid') return undefined;
  if (isMetaCaption(text)) return undefined;
  if (isStiffWhyCaption(text)) return undefined;
  return text;
}

export function sanitizeReadMoment(moment: StandardReadMoment): StandardReadMoment {
  const caption = sanitizeMomentCaption(moment.kind, moment.caption);
  if (caption === moment.caption) return moment;
  if (!caption) {
    const { caption: _drop, ...rest } = moment;
    return rest;
  }
  return { ...moment, caption };
}

export function sanitizeReadMoments(moments: StandardReadMoment[]): StandardReadMoment[] {
  return moments.map(sanitizeReadMoment);
}
