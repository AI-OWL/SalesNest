/**
 * Sandbox-only tutor replies — never calls the real read-block tutor-chat API.
 */

import { SANDBOX_MOTION } from './sandboxMotion';

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => window.setTimeout(resolve, ms));
}

export async function sandboxMockTutorReply(
  question: string,
  context: { sectionHeading?: string },
): Promise<string> {
  await delay(SANDBOX_MOTION.typingMs);

  const topic = context.sectionHeading?.trim() || 'this lesson screen';
  const q = question.trim();

  return (
    `Sandbox tutor (local only — no API): you asked about "${topic}".\n\n` +
    `You wrote: "${q}"\n\n` +
    'In production, answers come from the lesson block on screen. Here, use the lesson copy to iterate on voice and layout, or edit mockContent.ts.'
  );
}
