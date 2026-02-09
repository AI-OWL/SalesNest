/**
 * Mock Course / Module / Block data for Hatch Course Rooms UI.
 * Easy to swap for API data later.
 */

import type { Course, Block } from './types';

export const mockCourse: Course = {
  id: 'course-discovery-1',
  title: 'Discovery Call Mastery',
  description: 'Learn how to run discovery calls that uncover needs and set clear next steps.',
  modules: [
    {
      id: 'mod-1',
      title: 'Listen First, Pitch Later',
      description: 'Use open-ended questions and summarize before proposing.',
      difficulty: 'easy',
      estMinutes: 12,
      blocks: [
        {
          type: 'read',
          id: 'b1',
          title: 'Why discovery matters',
          content: {
            body: 'Discovery calls are not about presenting your product. They are about understanding the prospect’s world: pain, impact, and decision process. When you listen first, your pitch becomes relevant and credible.',
            concepts: [
              'Discovery is about understanding, not presenting.',
              'Open-ended questions reveal true needs.',
              'Summarize before you propose.',
            ],
            examples: [
              "Instead of: 'We help teams save time.' Try: 'What does a typical week look like for your team right now?'",
              "After they answer: 'So it sounds like the main pain is X and the impact is Y. Is that right?'",
            ],
            keyTakeaway: 'One idea per call: understand one clear need before offering a solution.',
          },
        },
        {
          type: 'quiz',
          id: 'b2',
          title: 'Choose the best reply',
          content: {
            scenario: 'Prospect says: "We’ve looked at a few tools already. Everyone says they integrate with our stack."',
            options: [
              'Our integrations are best-in-class. Let me show you.',
              'Which tools have you looked at, and what’s been missing so far?',
              'We have a dedicated integration team.',
            ],
            correctIndex: 1,
            feedbackRight: 'Asking what’s been missing keeps the focus on their needs instead of your features.',
            feedbackWrong: 'Leading with your product can sound pitchy. Explore their experience first.',
          },
        },
        {
          type: 'interactive_call',
          id: 'b3',
          title: 'Practice discovery',
          content: {
            scenario: 'You’re on a 15-minute call with a busy VP. They said they’re "open to ideas."',
            persona: 'VP Sales, mid-market SaaS',
            emotion: 'curious',
            phases: ['discovery', 'pitch', 'objection', 'close'],
          },
        },
        {
          type: 'reflection',
          id: 'b4',
          title: 'What would you do differently?',
          content: {
            prompt: 'What would you say differently on your next discovery call?',
            placeholder: 'e.g. I’d ask one more question about budget before suggesting a demo.',
          },
        },
      ],
    },
    {
      id: 'mod-2',
      title: 'Handling Budget Objections',
      description: 'Navigate "we don’t have budget" and tie cost to value.',
      difficulty: 'medium',
      estMinutes: 15,
      blocks: [
        {
          type: 'read',
          id: 'b5',
          title: 'When they say "no budget"',
          content: {
            body: 'Budget objections often mean "I don’t see the value yet" or "I need to get buy-in." Your job is to clarify and then tie cost to impact.',
            concepts: [
              'Clarify: Is it no budget this quarter, or not a priority?',
              'Tie cost to impact: time saved, revenue gained, risk reduced.',
              'Offer a next step that fits their process (pilot, approval path).',
            ],
            keyTakeaway: 'Don’t discount first. Understand, then reframe around value.',
          },
        },
        {
          type: 'quiz',
          id: 'b6',
          title: 'Best reply to budget pushback',
          content: {
            scenario: 'Prospect: "This is more than we planned to spend."',
            options: [
              'We have a payment plan.',
              'What would need to be true for this to fit your plan?',
              'Our ROI is 3x in the first year.',
            ],
            correctIndex: 1,
            feedbackRight: 'Opening the conversation uncovers whether it’s timing, authority, or value.',
            feedbackWrong: 'Leading with payment or ROI can feel defensive. Ask first.',
          },
        },
        {
          type: 'reflection',
          id: 'b7',
          title: 'Reflect on budget conversations',
          content: {
            prompt: 'What one thing would you do differently in a budget conversation?',
            placeholder: 'e.g. Ask who else is involved in the decision.',
          },
        },
      ],
    },
    {
      id: 'mod-3',
      title: 'Closing with Clear Next Steps',
      description: 'End every call with a concrete next step and owner.',
      difficulty: 'hard',
      estMinutes: 18,
      blocks: [
        {
          type: 'read',
          id: 'b8',
          title: 'No meeting without a next step',
          content: {
            body: 'A discovery call without a clear next step is a lost opportunity. Always agree on: what happens next, who does it, and by when.',
            concepts: [
              'Propose one clear next step (demo, pilot, internal review).',
              'Assign owner and date: "Can you send the deck to procurement by Friday?"',
              'If they hesitate, ask: "What would need to happen for you to be comfortable committing to that?"',
            ],
            keyTakeaway: 'Next step + owner + date = accountability and momentum.',
          },
        },
        {
          type: 'quiz',
          id: 'b9',
          title: 'Choose the best close',
          content: {
            scenario: 'Prospect seems interested but says they need to "think about it."',
            options: [
              'Sure, take your time. I’ll follow up next week.',
              'What part would you want to think about—timing, fit, or something else?',
              'We have a limited-time offer if you decide soon.',
            ],
            correctIndex: 1,
            feedbackRight: 'Narrowing the objection keeps the conversation moving instead of going dark.',
            feedbackWrong: 'Generic follow-up or pressure can reduce trust. Uncover the real blocker.',
          },
        },
      ],
    },
    {
      id: 'mod-4',
      title: 'Value Framing in 30 Seconds',
      description: 'Articulate value so the prospect remembers.',
      difficulty: 'medium',
      estMinutes: 10,
      blocks: [
        {
          type: 'read',
          id: 'b10',
          title: 'The value one-liner',
          content: {
            body: 'Keep it short: problem, solution, outcome.',
            concepts: ['Problem they have', 'What you do', 'Result they get'],
            keyTakeaway: 'One sentence, then shut up and listen.',
          },
        },
      ],
    },
    {
      id: 'mod-5',
      title: 'Discovery to Demo Handoff',
      description: 'Set the next meeting so the demo lands.',
      difficulty: 'medium',
      estMinutes: 8,
      blocks: [
        {
          type: 'read',
          id: 'b11',
          title: 'Handoff checklist',
          content: {
            body: 'Confirm who attends, what they want to see, and one success metric.',
            keyTakeaway: 'One clear agenda = better demos.',
          },
        },
      ],
    },
    {
      id: 'mod-6',
      title: 'Running the Demo',
      description: 'Show, don’t tell; tie each feature to their words.',
      difficulty: 'hard',
      estMinutes: 20,
      blocks: [
        {
          type: 'read',
          id: 'b12',
          title: 'Demo structure',
          content: {
            body: 'Recap discovery, show three things max, end with next step.',
            keyTakeaway: 'Less is more.',
          },
        },
      ],
    },
    {
      id: 'mod-7',
      title: 'Objection Handling Basics',
      description: 'Respond to common objections without sounding defensive.',
      difficulty: 'medium',
      estMinutes: 14,
      blocks: [
        {
          type: 'read',
          id: 'b13',
          title: 'Objection patterns',
          content: {
            body: 'Common objections: price, timing, competition. Acknowledge, clarify, then reframe.',
            keyTakeaway: 'Listen before you respond.',
          },
        },
      ],
    },
    {
      id: 'mod-8',
      title: 'Stakeholder Mapping',
      description: 'Identify champions, blockers, and decision makers.',
      difficulty: 'medium',
      estMinutes: 10,
      blocks: [
        {
          type: 'read',
          id: 'b14',
          title: "Who's in the room",
          content: {
            body: 'Map economic buyer, technical evaluator, champion, and blocker. Tailor your message to each.',
            keyTakeaway: 'One size does not fit all.',
          },
        },
      ],
    },
  ],
};
