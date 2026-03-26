import type { Lesson } from './types';

/**
 * Demo lesson: coaching flow for new hires.
 * Flow: Learn → Coach → Quick check → Practice → Reflect.
 * No backend — used by /hatch/learn/lesson-demo.
 */
export const demoLessonObjective =
  'Learn how to handle budget objections and run a discovery call that gets a clear next step.';

export const demoLesson: Lesson = {
  title: 'Your First Discovery Call: Listen First, Pitch Later',
  blocks: [
    {
      type: 'read',
      id: 'read-1',
      title: 'Why discovery matters',
      coachNote: "Here's what every new rep needs to lock in before their first call.",
      body: `Discovery calls set the tone for the entire deal. When you **listen first** and ask the right questions, you build trust and uncover real needs.

- Focus on the prospect's goals, not your pitch.
- Use open-ended questions to explore pain and impact.
- Summarize what you heard before presenting solutions.`,
      key_takeaways: [
        'Discovery is about understanding, not presenting.',
        'Open-ended questions reveal true needs.',
        'Summarize before you propose.',
      ],
    },
    {
      type: 'read',
      id: 'read-2',
      title: 'When they say "We don\'t have budget"',
      coachNote: "One of the most common pushbacks — here's how to think about it.",
      body: `Mid-call or after pricing, prospects often say they don't have budget or need to push to next quarter.

**What's usually going on:** "No budget" often means the spend isn't approved yet, they're comparing you to a cheaper option, or they need buy-in from others. Your job is to uncover which before you defend price or walk away.

**What to do:** Acknowledge, then ask what would need to be true for this to become a priority. Avoid discounting until you understand the real objection.`,
      key_takeaways: [
        '"No budget" usually means not yet approved or not prioritized.',
        'Ask "what would need to be true" before you offer a discount.',
        'Get a clear next step — avoid "we\'ll get back to you" dead ends.',
      ],
    },
    {
      type: 'quiz',
      id: 'quiz-1',
      coachNote: "Quick check — what would you do?",
      question: 'The prospect says: "We\'d need to push this to next quarter. Budget is tight." What\'s the best next move?',
      choices: [
        "No problem — I'll send a proposal and we can reconnect next quarter.",
        "I understand budget is tight. What would need to be true for this to be a priority this quarter?",
        "We could offer a discount if you sign this month.",
      ],
      correct_answer: "I understand budget is tight. What would need to be true for this to be a priority this quarter?",
      explanation:
        "Asking 'what would need to be true' keeps the conversation open and helps you learn if it's timing, approval, or something else — without pushing or discounting.",
    },
    {
      type: 'call_practice',
      id: 'call-1',
      coachNote: "Time to put it into practice.",
      scenario: 'Discovery call with a skeptical CFO who is short on time. Budget hasn\'t been approved for your category yet.',
      persona: 'Alex, CFO at a mid-size SaaS company',
      objective:
        'Uncover whether budget can be approved this quarter and what would need to be true; get a clear next step.',
      difficulty: 'medium',
      title: 'CFO budget conversation',
    },
    {
      type: 'reflection',
      id: 'ref-1',
      title: 'Reflect',
      coachNote: "Take a moment to lock it in.",
      prompt:
        'Think about the last time a prospect said they didn\'t have budget or needed to push. What did you do? What would you do differently using what you learned in this lesson?',
      placeholder:
        'e.g. I jumped to discounting. Next time I\'d ask what would need to be true for this to be a priority...',
    },
  ],
};
