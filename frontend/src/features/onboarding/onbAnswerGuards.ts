/** Reject answers that match placeholder / template text users did not replace. */

const EXACT_PLACEHOLDER = new Set([
  '1. …',
  '1. ...',
  'https://',
  'http://',
  'https://yourcompany.com',
  'http://yourcompany.com',
  '• …',
  '• ...',
  '—',
  '–',
  '…',
  '...',
]);

const TEMPLATE_LINE = /^(\d+\.|[-•*])\s*(…|\.\.\.|\.{3,})\s*$/;
const ONLY_EG_ELLIPSIS = /^e\.g\.\s*(…|\.\.\.)$/i;

export function isPlaceholderAnswer(text: string): boolean {
  const t = text.trim();
  if (!t) return false;
  if (EXACT_PLACEHOLDER.has(t)) return true;
  if (/^https?:\/\/?$/i.test(t)) return true;
  if (/^https?:\/\/yourcompany\.com\/?$/i.test(t)) return true;

  const lines = t.split(/\n/).map((l) => l.trim()).filter(Boolean);
  if (lines.length > 0 && lines.every((l) => TEMPLATE_LINE.test(l) || ONLY_EG_ELLIPSIS.test(l) || l === '…')) {
    return true;
  }
  if (/^1\.\s*(…|\.\.\.)$/m.test(t) && t.replace(/[\d.\s…\n*•-]/g, '').length < 4) return true;
  return false;
}

export function answerHasRealContent(text: string, minChars: number): boolean {
  const t = text.trim();
  return t.length >= minChars && !isPlaceholderAnswer(t);
}
