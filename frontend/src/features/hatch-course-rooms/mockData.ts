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
          type: 'intro',
          id: 'b0',
          title: 'Welcome to this mission',
          content: {
            body: 'This mission is for new hires learning discovery calls. You’ll get a prospect brief, practice good vs bad replies, answer a few scenario questions, then run a short practice call with coaching hints. Finish with a quick debrief and one real-world commitment.',
            whatYoullDo: [
              'Review the prospect dossier and pain signals (Intel)',
              'Compare weak vs strong replies and reveal the better option (Game Plan)',
              'Answer 3 scenario-based questions (Checkpoint)',
              'Run a practice call with an AI prospect (The Call)',
              'See what happened and commit to one next step (What Happened)',
            ],
          },
        },
        {
          type: 'read',
          id: 'b1',
          title: 'Prospect dossier & pain signals',
          content: {
            body: 'Before the call, review who you’re talking to and what to listen for. Discovery is about understanding their world first.',
            prospectDossier: {
              name: 'Jordan Chen',
              role: 'VP Sales',
              company: 'Mid-market SaaS',
              context: 'Busy, open to ideas but has looked at a few tools already.',
            },
            painSignals: [
              'Mentions "we’ve looked at a few tools" — dig into what’s been missing.',
              '"No time for another demo" — clarify impact of status quo.',
              '"I need to run this by my team" — identify who else is involved.',
            ],
            concepts: [
              'Discovery is about understanding, not presenting.',
              'Open-ended questions reveal true needs.',
              'Summarize before you propose.',
            ],
            keyTakeaway: 'One idea per call: understand one clear need before offering a solution.',
          },
        },
        {
          type: 'game_plan',
          id: 'b2',
          title: 'Good vs bad reply comparisons',
          content: {
            comparisons: [
              {
                badReply: 'Our integrations are best-in-class. Let me show you.',
                goodReply: 'Which tools have you looked at, and what’s been missing so far?',
                why: 'Asking what’s been missing keeps the focus on their needs instead of your features.',
              },
              {
                badReply: 'We have a dedicated integration team.',
                goodReply: 'What would need to be true for an integration to work for your stack?',
                why: 'Invites them to name criteria instead of you defending your product.',
              },
            ],
          },
        },
        {
          type: 'quiz',
          id: 'b3',
          title: 'Checkpoint: 3 scenario questions',
          content: {
            questions: [
              {
                scenario: 'Prospect says: "We’ve looked at a few tools already. Everyone says they integrate with our stack."',
                options: [
                  'Our integrations are best-in-class. Let me show you.',
                  'Which tools have you looked at, and what’s been missing so far?',
                  'We have a dedicated integration team.',
                  'I’ll send you our integration docs.',
                ],
                correctIndex: 1,
                feedbackRight: 'Asking what’s been missing keeps the focus on their needs instead of your features.',
                feedbackWrong: 'Leading with your product can sound pitchy. Explore their experience first.',
              },
              {
                scenario: 'Prospect says: "This is interesting but I need to think about it."',
                options: [
                  'Sure, take your time. I’ll follow up next week.',
                  'What part would you want to think about—timing, fit, or something else?',
                  'We have a limited-time offer if you decide soon.',
                  'I can send more case studies if that would help.',
                ],
                correctIndex: 1,
                feedbackRight: 'Narrowing the objection keeps the conversation moving instead of going dark.',
                feedbackWrong: 'Generic follow-up or pressure can reduce trust. Uncover the real blocker.',
              },
              {
                scenario: 'Prospect says: "What does this cost?" (early in the call)',
                options: [
                  'Our pricing starts at $X per seat. I can send the full breakdown.',
                  'Before we get into numbers, what would success look like for you with a solution like this?',
                  'It depends on your team size. How many users?',
                  'We’re very competitive. Let me show you the ROI.',
                ],
                correctIndex: 1,
                feedbackRight: 'Understanding value before price helps you frame cost in their terms.',
                feedbackWrong: 'Answering price too early can anchor the conversation on cost, not outcome.',
              },
            ],
          },
        },
        {
          type: 'interactive_call',
          id: 'b4',
          title: 'The Call: conversational practice',
          content: {
            scenario: 'You’re on a 15-minute call with Jordan (VP Sales). They said they’re "open to ideas."',
            persona: 'VP Sales, mid-market SaaS',
            emotion: 'curious',
            phases: ['discovery', 'pitch', 'objection', 'close'],
            coachingHints: [
              'Start with one open-ended question about their current process.',
              'After they answer, summarize back before asking the next question.',
              'If they mention competitors, ask what’s been missing so far.',
              'Before pitching, say: "So it sounds like the main pain is X. Is that right?"',
            ],
          },
        },
        {
          type: 'debrief',
          id: 'b5',
          title: 'What happened',
          content: {
            consequenceEmail: 'Jordan left the call with a clear next step: you’ll send a short proposal that ties your solution to the two pains they named (integration gaps and team buy-in). They agreed to review by Friday and loop in their technical lead.',
            skillScores: { listening: 85, discovery: 78, value_framing: 72 },
            commitmentPrompt: 'What one thing will you do differently on your next discovery call?',
            commitmentPlaceholder: 'e.g. I will ask one more "what’s been missing?" before mentioning our product.',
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
