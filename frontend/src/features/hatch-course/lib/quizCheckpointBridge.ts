/** Map legacy quiz / inline_quiz blocks to checkpoint MCQ editor + preview draft shape. */

function str(value: unknown): string {
  return typeof value === 'string' ? value : '';
}

function optionsFromContent(content: Record<string, unknown>): string[] {
  const raw = content.options;
  if (!Array.isArray(raw)) return ['', '', '', ''];
  const opts = raw.map((o) => (typeof o === 'string' ? o : str(o))).slice(0, 6);
  while (opts.length < 4) opts.push('');
  return opts;
}

export function isQuizLikeCheckpointBlock(blockType: string): boolean {
  return blockType === 'quiz' || blockType === 'inline_quiz' || blockType === 'checkpoint';
}

/** Editor loads MCQ fields from a quiz-shaped block. */
export function quizContentToMcqPayload(content: Record<string, unknown>): Record<string, unknown> {
  const options = optionsFromContent(content).filter((o) => o.trim());
  const idx =
    typeof content.correctIndex === 'number' && content.correctIndex >= 0
      ? content.correctIndex
      : typeof content.correct_index === 'number'
        ? content.correct_index
        : 0;
  const correct =
    str(content.correct).trim() ||
    (options[idx] ?? '') ||
    (options[0] ?? '');
  const question = str(content.question) || str(content.scenario);
  return {
    kind: 'mcq',
    question,
    options: options.length ? options : ['', ''],
    correct,
    feedbackRight: str(content.feedbackRight) || str(content.explanation),
    feedbackWrong: str(content.feedbackWrong),
  };
}

/** Persist + live preview still use quiz payload for quiz / inline_quiz screens. */
export function mcqPayloadToQuizContent(
  draft: Record<string, unknown>,
  original: Record<string, unknown>,
): Record<string, unknown> {
  const options = Array.isArray(draft.options)
    ? draft.options.map((o) => (typeof o === 'string' ? o : str(o)))
    : optionsFromContent(original);
  const trimmed = options.map((o) => o.trim()).filter(Boolean);
  const padded = [...trimmed];
  while (padded.length < 4) padded.push('');

  const correct = str(draft.correct).trim();
  let correctIndex = trimmed.indexOf(correct);
  if (correctIndex < 0) correctIndex = 0;

  return {
    ...original,
    question: str(draft.question) || str(original.question),
    options: padded.slice(0, Math.max(4, trimmed.length)),
    correctIndex,
    feedbackRight: str(draft.feedbackRight) || str(original.feedbackRight) || str(original.explanation),
    feedbackWrong: str(draft.feedbackWrong) || str(original.feedbackWrong),
  };
}