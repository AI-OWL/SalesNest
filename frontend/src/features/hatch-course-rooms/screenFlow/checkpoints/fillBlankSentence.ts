/** Runs of 3+ underscores (LLMs often emit ______ which would otherwise split into several `___`). */
const BLANK_RE = /_{3,}/g;

function splitAnswers(correct: string): string[] {
  const trimmed = correct.trim();
  if (!trimmed) return [];
  const parts = trimmed
    .split(/\s*(?:\||;|\/)\s*/)
    .map((p) => p.trim())
    .filter(Boolean);
  return parts.length > 1 ? parts : [trimmed];
}

export function prepareFillBlankSentence(
  sentence: string,
  correct: string,
): { parts: string[]; answers: string[] } {
  const trimmed = sentence.trim();
  const found = trimmed.match(BLANK_RE)?.length ?? 0;
  const working = found === 0 ? `${trimmed}${trimmed ? ' ' : ''}___` : trimmed;
  const parts = working.split(BLANK_RE);
  const blankCount = Math.max(parts.length - 1, 1);
  const answers = splitAnswers(correct);

  const collapseToOne = blankCount <= 1 || answers.length === 1;
  if (collapseToOne) {
    const lead = parts[0] ?? '';
    const tail = parts.slice(1).join(' ').replace(/\s+/g, ' ').trim();
    return {
      parts: [lead, tail ? ` ${tail}` : ''],
      answers: [answers[0] ?? correct.trim()],
    };
  }

  if (answers.length === blankCount) {
    return { parts, answers };
  }

  const lead = parts[0] ?? '';
  const tail = parts.slice(1).join(' ').replace(/\s+/g, ' ').trim();
  return {
    parts: [lead, tail ? ` ${tail}` : ''],
    answers: [answers[0] ?? correct.trim()],
  };
}
