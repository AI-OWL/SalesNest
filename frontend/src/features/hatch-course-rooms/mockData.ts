/**
 * Mock Course / Module / Block data for Hatch Course Rooms UI.
 */

import type { Course, Block } from './types';

// ---------------------------------------------------------------------------
// Sales Fundamentals
// ---------------------------------------------------------------------------

export const mockCourseSalesFundamentals: Course = {
  id: 'course-sales-fundamentals',
  title: 'Sales Fundamentals',
  description: 'Understand your product and ICP (read), get your pitch and opener down, handle objections, then discovery and closing. Learn by section of the call.',
  modules: [
    {
      id: 'mod-product',
      title: 'Understanding Product',
      description: 'What you sell, who it’s for, and how it’s different. Read, say it back, then lock it in.',
      difficulty: 'easy',
      estMinutes: 18,
      blocks: [
        {
          type: 'module_intro',
          id: 'sf-m1-intro',
          title: 'Welcome to Understanding Product',
          content: {
            body: 'Before you pitch, you need to know your product inside and out: what problem it solves, for whom, and how it’s different. This module is read-first — then you’ll say it in your own words and lock it in with flashcards.',
            whatYoullDo: [
              'Read what you’re selling and who it’s for',
              'Lock in one clear outcome and differentiator',
              'Say it back in your own words (practice out loud)',
              'Drill with flashcards so it sticks',
              'Quick checkpoint and one commitment',
            ],
          },
        },
        {
          type: 'concept',
          id: 'sf-m1-concept',
          title: 'What you’re selling',
          content: {
            body: 'You need to know what you’re selling inside and out: what problem it solves, for whom, and how it’s different. This is the foundation every rep should have before the first call.',
            paragraphs: [
              "What problem does your product solve? Who is it for — by role, company size, and industry? Getting clear on this before you pitch means you can tailor your opening and avoid generic talk that loses attention.",
              "What's the main outcome or result your buyer gets? **One clear outcome** is easier to remember than a list. If you say \"we help everyone with five different things,\" the prospect won't remember any of it.",
              "How is your solution different from doing nothing, or from using alternatives? This is your differentiator. It should be specific enough that a competitor couldn't say the same thing word-for-word.",
            ],
          },
        },
        {
          type: 'concept',
          id: 'sf-m1-concept-2',
          title: 'Who it’s for and the one outcome',
          content: {
            body: 'Before you pitch, lock in one clear audience and one clear result. If you say "we help everyone" or list five outcomes, the prospect won’t remember any of it. One problem, one who, one outcome — then your differentiator.',
            concepts: [
              'One clear audience: "We help [role] at [company type]."',
              'One clear outcome: "So they can [result]."',
              'One differentiator: "We’re different because [reason]."',
              'Use cases and proof come after they’re hooked on the problem.',
            ],
          },
        },
        {
          type: 'key_takeaway',
          id: 'sf-m1-takeaway',
          title: 'One thing to remember',
          content: {
            headline: 'One clear problem, one clear outcome, one clear differentiator.',
            body: 'Know these before you pitch. If you can’t say them in one sentence each, keep refining until you can.',
          },
        },
        {
          type: 'quick_answer',
          id: 'sf-m1-sayitback',
          title: 'Say it back',
          content: {
            scenario: 'In your own words, state what you sell: the one problem you solve, for whom, and the one outcome. This is your elevator pitch.',
            instruction: 'Tip: Say it out loud first (as if you’re on a call), then write it here. Less typing, more speaking — that’s how reps learn.',
            criteria: [
              'One clear problem',
              'One clear audience (who it’s for)',
              'One clear outcome or result',
            ],
            placeholder: 'e.g. We help [role] at [company size] solve [problem] so they can [outcome]. We’re different because [differentiator].',
            exampleGood: 'We help sales leaders at mid-market companies get new reps productive faster. They get consistent onboarding and practice with AI roleplay so they don’t mess up with real leads. We’re different because the training is built around their actual product and objections.',
          },
        },
        {
          type: 'flashcard',
          id: 'sf-m1-flashcards',
          title: 'Lock it in',
          content: {
            tip: 'Practice saying the answer out loud before you flip the card. Flashcards work best when you speak, not just read.',
            cards: [
              { front: 'What one problem does your product solve?', back: 'State it in one sentence. Example: "We help sales teams get new reps productive faster."' },
              { front: 'What’s the one outcome or result you deliver?', back: 'One sentence. Example: "Reps get consistent onboarding and can practice with AI before live calls."' },
              { front: 'What makes you different from doing nothing (or from alternatives)?', back: 'One sentence. Example: "Training is built around their actual product and their real objections."' },
            ],
          },
        },
        {
          type: 'checkpoint',
          id: 'sf-m1-check',
          title: 'Checkpoint',
          content: {
            questions: [
              {
                scenario: 'A prospect says: "We’ve looked at a few tools already." What’s the best next move?',
                options: [
                  'Tell them your product is best-in-class.',
                  'Ask which tools they’ve looked at and what’s been missing so far.',
                  'Send them a comparison sheet.',
                ],
                correctIndex: 1,
                feedbackRight: 'Exploring what’s been missing keeps the focus on their needs.',
                feedbackWrong: 'Leading with your product can sound pitchy. Explore their experience first.',
              },
            ],
          },
        },
        {
          type: 'roleplay',
          id: 'sf-m1-roleplay',
          title: 'Practice: Say your pitch',
          content: {
            scenario: 'You have 30 seconds. Say what you sell: the one problem you solve, for whom, and the one outcome. Practice out loud as if you’re on a call.',
            persona: 'Neutral prospect, listening',
            coachingHints: [
              'One clear problem, one clear audience, one clear outcome.',
              'Add your differentiator in one sentence.',
              'Keep it under 30 seconds.',
            ],
          },
        },
        {
          type: 'reflection',
          id: 'sf-m1-reflect',
          title: 'One commitment',
          content: {
            prompt: 'What one thing will you do differently when you talk about your product on your next call?',
            placeholder: 'Tip: Say your answer out loud first, then write it. e.g. I will state the one problem we solve before listing features.',
          },
        },
      ],
    },
    {
      id: 'mod-icp',
      title: 'Understanding ICP',
      description: 'Who you sell to: tendencies, worries, and what they’ve tried.',
      difficulty: 'easy',
      estMinutes: 12,
      blocks: [
        {
          type: 'module_intro',
          id: 'sf-m2-intro',
          title: 'Welcome to Understanding ICP',
          content: {
            body: 'Your ideal customer profile (ICP) isn’t just title and company. It’s who they are under pressure: what they care about, what they’re afraid of, and what they’ve already tried.',
            whatYoullDo: [
              'Learn who you’re talking to and what they care about',
              'Spot key points in a prospect profile',
              'Match signals to what they mean',
              'Check your understanding',
              'One commitment',
            ],
          },
        },
        {
          type: 'concept',
          id: 'sf-m2-concept',
          title: 'Who you’re selling to',
          content: {
            body: 'The best reps know the person behind the title. Use this to ask better questions and avoid pitchy, one-size-fits-all talk.',
            concepts: [
              'Who are you talking to? (role, goals, constraints)',
              'What are their tendencies? (how they buy, who’s involved)',
              'What are their worries and fears? (risk, time, budget, change)',
              'What have they already tried or heard?',
            ],
          },
        },
        {
          type: 'icp_profile_highlight',
          id: 'sf-m2-icp-profile',
          title: 'Spot the key points',
          content: {
            instruction: 'Read this prospect profile. Then select the key ICP elements you see: role, company context, pain signals, fears, or tendencies.',
            profile: {
              name: 'Jordan Chen',
              role: 'VP Sales',
              company: 'Mid-market SaaS (350 employees)',
              quote: 'Rolled out a new CRM 18 months ago; adoption is uneven. Looking for ways to improve pipeline visibility without another big implementation.',
              bullets: [
                'Mentions "we\'ve tried something like this before"',
                'Asks about implementation time or resource need',
                'Compares to current tool by name',
              ],
            },
            keyPointOptions: [
              'Role: VP Sales (decision-maker)',
              'Company: mid-market SaaS',
              'Pain: CRM adoption uneven',
              'Pain: pipeline visibility',
              'Fear: another big implementation',
              'Tendency: compares to current tool',
              'Signal: "tried something like this before"',
              'Signal: asks about implementation time',
            ],
            suggestedKeys: [
              'Pain: past rollout issues — explore what went wrong.',
              'Fear: avoid another heavy implementation — lead with ease and quick wins.',
              'Signal: "tried before" — ask what they\'d want to see different this time.',
            ],
          },
        },
        {
          type: 'key_takeaway',
          id: 'sf-m2-takeaway',
          title: 'One thing to remember',
          content: {
            headline: 'Know who you’re selling to — tendencies, worries, what they’ve tried.',
            body: 'The whole value of Hatch is understanding who you’re selling to. Use that to ask better questions and avoid one-size-fits-all pitch. Read this; then practice on the phone.',
          },
        },
        {
          type: 'signal_match',
          id: 'sf-m2-signal-match',
          title: 'Pattern recognition: signals and meanings',
          content: {
            instruction: 'Match each signal (something you might hear or see) to what it often means. This helps you read the room and adapt.',
            pairs: [
              { signal: 'Asks for case studies and ROI early', meaning: 'Analytical buyer — wants proof before trust' },
              { signal: 'Says "I need to run this by my team"', meaning: 'Multiple stakeholders — not the only decision-maker' },
              { signal: 'Mentions "we\'ve tried something like this before"', meaning: 'Past failure or skepticism — explore what went wrong' },
              { signal: 'Asks about implementation time or resources', meaning: 'Evaluating feasibility — address how, not just what' },
              { signal: 'Compares to current tool by name', meaning: 'Incumbent bias — ask what\'s been missing so far' },
            ],
          },
        },
        {
          type: 'checkpoint',
          id: 'sf-m2-check',
          title: 'Checkpoint',
          content: {
            questions: [
              {
                scenario: 'Your prospect says they’re "just exploring" and "not sure we’ll do anything for 6 months." What’s the best next move?',
                options: [
                  'I’ll follow up in 6 months then.',
                  'What would need to happen for you to know within the next few weeks whether this is worth moving on?',
                  'We have a pilot that might change your mind.',
                ],
                correctIndex: 1,
                feedbackRight: 'Asking what would need to be true keeps the conversation open and uncovers real blockers.',
                feedbackWrong: 'Walking away or pushing a pilot skips discovery. Probe for timeline and criteria.',
              },
            ],
          },
        },
        {
          type: 'roleplay',
          id: 'sf-m2-roleplay',
          title: 'Practice: Ask an ICP-informed question',
          content: {
            scenario: 'Based on the prospect profile you saw (Jordan Chen, VP Sales, CRM adoption issues), ask one discovery question that shows you understand their situation. Don’t pitch — just one question.',
            persona: 'VP Sales, mid-market, rolled out CRM 18 months ago',
            coachingHints: [
              'Reference something from their context (e.g. adoption, pipeline visibility).',
              'Ask open-ended — what they’ve tried, what would need to be true, or what happens if nothing changes.',
            ],
          },
        },
        {
          type: 'reflection',
          id: 'sf-m2-reflect',
          title: 'One commitment',
          content: {
            prompt: 'What one ICP-related question will you use on your next call?',
            placeholder: 'Tip: Say it out loud first. e.g. I will ask "What’s been missing so far?" before positioning our product.',
          },
        },
      ],
    },
    {
      id: 'mod-pitch-opener',
      title: 'Pitch / Opener',
      description: 'Get your intro down: who you are, why you’re calling, ask for permission, one question to gauge interest.',
      difficulty: 'easy',
      estMinutes: 10,
      blocks: [
        {
          type: 'module_intro',
          id: 'sf-m2b-intro',
          title: 'Welcome to Pitch & Opener',
          content: {
            body: 'Before discovery or objections, you need to open the call. State who you are and why you’re calling, ask for a short window (e.g. 15 minutes), and one question to gauge interest. No pitch yet — get permission first.',
            whatYoullDo: [
              'Learn what makes a strong opener',
              'See good vs bad openers',
              'Practice your opener (say it out loud)',
              'Roleplay: open a call',
              'One commitment',
            ],
          },
        },
        {
          type: 'concept',
          id: 'sf-m2b-concept',
          title: 'What makes a strong opener',
          content: {
            body: 'The opener is: who you are, why you’re calling, and ask for permission. Then one open-ended question to see if it’s relevant. Don’t pitch features yet — get them to say "yes" to a short conversation first.',
            concepts: [
              'One sentence: who you are and what you help with',
              'Ask for 10–15 minutes to see if it’s relevant',
              'One question about their situation or goal',
              'If they’re not interested, respect it and move on',
            ],
          },
        },
        {
          type: 'good_bad',
          id: 'sf-m2b-goodbad',
          title: 'Good vs bad openers',
          content: {
            items: [
              {
                weakReply: 'Hi, I’m with [Company]. We help companies save time. Let me tell you how.',
                strongReply: 'Hi, I’m [Name] from [Company]. We help [role] [outcome]. Do you have 15 minutes to see if that’s relevant for you right now?',
                why: 'Permission + one sentence. No pitch before they say yes.',
              },
              {
                weakReply: 'We have a limited-time offer. I’d love to get you on a demo.',
                strongReply: 'What’s going on with [relevant area] for you right now — is that a priority or more of a back-burner?',
                why: 'One question about their world gauges interest without pressure.',
              },
            ],
          },
        },
        {
          type: 'quick_answer',
          id: 'sf-m2b-sayit',
          title: 'Say your opener out loud',
          content: {
            scenario: 'In one or two sentences, write what you’d say to open a call: who you are, why you’re calling, and ask for 15 minutes. Tip: Say it out loud first — less typing, more speaking.',
            placeholder: 'e.g. Hi, I’m [Name] from [Company]. We help [role] [outcome]. Do you have 15 minutes to see if that’s relevant for you?',
            instruction: 'Type what you’d say (after saying it out loud):',
            exampleGood: 'Hi, I’m Sam from Acme. We help sales leaders get new reps productive faster. Do you have 15 minutes to see if that’s relevant for you right now?',
          },
        },
        {
          type: 'roleplay',
          id: 'sf-m2b-roleplay',
          title: 'Practice: Open the call',
          content: {
            scenario: 'You’re opening a cold call. State who you are, why you’re calling, and ask for 15 minutes. Then one question to gauge interest. Don’t pitch yet.',
            persona: 'Neutral prospect, has 15 minutes',
            coachingHints: [
              'One sentence: who you are and what you help with.',
              'Ask for 15 minutes to see if it’s relevant.',
              'One open-ended question about their situation.',
            ],
          },
        },
        {
          type: 'reflection',
          id: 'sf-m2b-reflect',
          title: 'One commitment',
          content: {
            prompt: 'What one opener habit will you use on your next call?',
            placeholder: 'e.g. I will ask for 15 minutes before I say anything about our product.',
          },
        },
      ],
    },
    {
      id: 'mod-objections',
      title: 'Objection Handling',
      description: 'Price, timing, competition: acknowledge, clarify, reframe.',
      difficulty: 'medium',
      estMinutes: 14,
      blocks: [
        {
          type: 'module_intro',
          id: 'sf-m3-intro',
          title: 'Welcome to Objection Handling',
          content: {
            body: 'Objections are normal. The goal isn’t to "win" — it’s to understand and then reframe. You’ll see weak vs strong replies, then check your understanding.',
            whatYoullDo: [
              'Learn common objection patterns and how to reframe',
              'Compare weak vs strong replies (good vs bad)',
              'Match objection phrases to what they mean',
              'Practice handling one objection',
              'Checkpoint and one commitment',
            ],
          },
        },
        {
          type: 'concept',
          id: 'sf-m3-concept',
          title: 'Common objections',
          content: {
            body: 'Price often means "I don’t see the value yet" or "I need to get buy-in." Timing: clarify what would need to be true for "now." Competition: ask what’s been missing. Acknowledge first, then clarify, then reframe. Don’t lead with features.',
            concepts: [
              'Price: "What would need to be true for this to fit your plan?"',
              'Timing: "What would need to happen for you to know in the next 2 weeks?"',
              'Competition: "What’s been missing so far with [X]?"',
            ],
          },
        },
        {
          type: 'good_bad',
          id: 'sf-m3-goodbad',
          title: 'Good vs bad objection replies',
          content: {
            items: [
              {
                weakReply: 'We’re worth every penny. Our ROI is 3x.',
                consequence: 'They shut down. "I’ll need to think about it."',
                strongReply: 'What would need to be true for this to fit your budget or approval process?',
                why: 'Asking uncovers whether it’s value, timing, or authority — then you can reframe.',
              },
              {
                weakReply: 'Our product is better than [competitor]. Let me show you.',
                strongReply: 'What’s been missing so far with [what they’re using]? I want to see if we’re a fit.',
                why: 'Explore the gap before positioning. They’ll tell you what matters.',
              },
            ],
          },
        },
        {
          type: 'flashcard',
          id: 'sf-m3-flashcards',
          title: 'Objection → response flashcards',
          content: {
            tip: 'Flashcards are especially effective for objection handling. Practice saying the response out loud so it’s ready on a real call.',
            cards: [
              { front: 'Prospect says: "This is more than we planned to spend."', back: 'What would need to be true for this to fit your plan? (Opens the conversation — value, timing, or authority.)' },
              { front: 'Prospect says: "We need to think about it."', back: 'What part would you want to think about? (Probe instead of walking away.)' },
              { front: 'Prospect says: "We’re already using [competitor]."', back: 'What’s been missing so far with [what they’re using]? I want to see if we’re a fit. (Explore the gap before positioning.)' },
            ],
          },
        },
        {
          type: 'phrase_picker',
          id: 'sf-m3-phrase',
          title: 'Which phrases would you say?',
          content: {
            scenario: 'Prospect says: "We need to think about it."',
            instruction: 'Select all the phrases you’d use. (There may be more than one good option.)',
            phrases: [
              'No problem — I’ll send some info and follow up next week.',
              'What part would you want to think about?',
              'Is there a specific part you’re unsure about, or who else you’d want to loop in?',
              'Our trial is 14 days so you can try before committing.',
            ],
            correctIndices: [1, 2],
            feedbackRight: 'Probing uncovers the real objection instead of leaving it vague.',
            feedbackWrong: 'Sending info or pushing trial doesn’t address what they’re actually unsure about. Ask what part they want to think about.',
          },
        },
        {
          type: 'signal_match',
          id: 'sf-m3-signal-match',
          title: 'Objection signals: what they often mean',
          content: {
            instruction: 'Match what the prospect says to what it often means. This helps you respond with the right pattern instead of defensively.',
            pairs: [
              { signal: '"This is more than we planned to spend"', meaning: 'Value not clear yet, or need buy-in — ask what would need to be true' },
              { signal: '"Not the right time"', meaning: 'Timing or priority — clarify what would need to happen for "now"' },
              { signal: '"We’re already using [competitor]"', meaning: 'Incumbent — explore what\'s been missing, don’t badmouth' },
              { signal: '"I need to talk to my boss"', meaning: 'Authority or process — who else, what do they care about?' },
              { signal: '"We need to think about it"', meaning: 'Vague objection — probe: what part, who else, what would need to be true?' },
            ],
          },
        },
        {
          type: 'checkpoint',
          id: 'sf-m3-check',
          title: 'Checkpoint',
          content: {
            questions: [
              {
                scenario: 'Prospect says: "This is more than we planned to spend."',
                options: [
                  'We have a payment plan.',
                  'What would need to be true for this to fit your plan?',
                  'Our ROI is 3x in the first year.',
                ],
                correctIndex: 1,
                feedbackRight: 'Opening the conversation uncovers whether it’s timing, authority, or value.',
                feedbackWrong: 'Leading with payment or ROI can feel defensive. Ask first.',
              },
            ],
          },
        },
        {
          type: 'roleplay',
          id: 'sf-m3-roleplay',
          title: 'Practice: Handle "too expensive"',
          content: {
            scenario: 'The prospect says: "This is more than we planned to spend." Use the pattern: acknowledge, clarify, reframe. Don’t lead with payment plans or ROI.',
            persona: 'Budget holder, value-focused',
            coachingHints: [
              'Acknowledge first: "I hear you."',
              'Clarify: "What would need to be true for this to fit your plan?"',
              'Let them answer before you reframe.',
            ],
          },
        },
        {
          type: 'reflection',
          id: 'sf-m3-reflect',
          title: 'One commitment',
          content: {
            prompt: 'What one objection response will you use on your next call?',
            placeholder: 'Tip: Say it out loud first. e.g. I will ask "What would need to be true?" before giving price or ROI.',
          },
        },
      ],
    },
    {
      id: 'mod-discovery',
      title: 'Discovery',
      description: 'Ask the right questions so they feel the pain and sell themselves. Collaborative, not pushy.',
      difficulty: 'medium',
      estMinutes: 12,
      blocks: [
        {
          type: 'module_intro',
          id: 'sf-m4-intro',
          title: 'Welcome to Discovery',
          content: {
            body: 'Discovery is where you ask questions that get the prospect emotionally driven — to feel the pain of their problem and see the need for a solution. Your job: listen, probe, and get them to sell themselves. It should feel collaborative, not like you’re selling at them.',
            whatYoullDo: [
              'Learn how to ask questions that drive emotional buy-in',
              'Make them viscerally feel the pain ("what happens if you don’t solve this?")',
              'See good vs bad discovery replies',
              'Match discovery signals to what they mean',
              'Quick checkpoint and one commitment',
            ],
          },
        },
        {
          type: 'concept',
          id: 'sf-m4-concept',
          title: 'Right questions and emotional buy-in',
          content: {
            body: 'The goal of discovery is to get them to sell themselves. Ask open-ended questions, probe toward consequence ("What happens if you don’t solve this?" "What would need to be true?"), and summarize back before you propose. Make the cost of inaction real so when you pitch, you’re attaching your solution to their words.',
            concepts: [
              'Open-ended: "What got you thinking about this?" "How’s that been weighing on you?"',
              'Probe toward emotion and consequence: "What happens if nothing changes?" "What happens if you don’t sell?"',
              'Summarize back before you propose: "So it sounds like the main pain is X. Is that right?"',
              'Collaborative, not pushy — they name the problem; you attach your solution later.',
            ],
          },
        },
        {
          type: 'key_takeaway',
          id: 'sf-m4-takeaway',
          title: 'One thing to remember',
          content: {
            headline: 'Key Takeaways: Module Summary',
            body: 'Focus on the prospect\'s pain points, not just product features.',
            points: [
              'Focus on the prospect\'s pain points, not just product features.',
              'Use active listening to uncover hidden objections.',
              'Always **quantify** the value proposition with data/ROI.',
              'Secure a **clear next step** on every call.',
            ],
          },
        },
        {
          type: 'good_bad',
          id: 'sf-m4-goodbad',
          title: 'Good vs bad discovery',
          content: {
            items: [
              {
                weakReply: 'So what features are you looking for? How many seats do you need?',
                strongReply: 'What got you thinking about this now? What happens if you don’t solve it?',
                why: 'Open-ended questions and consequence get them emotionally driven. Feature questions feel like a pitch.',
              },
              {
                weakReply: 'We can help with that. Let me show you our solution.',
                strongReply: 'So it sounds like the main pain is X — is that right? What would need to be true for you to move on this?',
                why: 'Summarize back and ask what would need to be true. Don’t pitch before they’ve named the problem.',
              },
            ],
          },
        },
        {
          type: 'signal_match',
          id: 'sf-m4-signal-match',
          title: 'Discovery: signals and what they mean',
          content: {
            instruction: 'Match what you might hear on a discovery call to what it often means. This helps you read the room and respond appropriately.',
            pairs: [
              { signal: 'They give short answers and don’t elaborate', meaning: 'Not fully engaged yet — ask open-ended, make it safe to share' },
              { signal: 'They talk about what happens if nothing changes', meaning: 'Feeling the pain — good time to summarize and attach solution later' },
              { signal: 'They ask "what would this cost?" before sharing context', meaning: 'Price sensitivity or gatekeeping — clarify need before numbers' },
              { signal: 'They say "I need to think about it"', meaning: 'Unclear objection — probe: what part, who else, what would need to be true?' },
              { signal: 'They repeat the problem in their own words', meaning: 'Owning the pain — they’re selling themselves; summarize and propose next step' },
            ],
          },
        },
        {
          type: 'roleplay',
          id: 'sf-m4-roleplay',
          title: 'Discovery practice',
          content: {
            scenario: 'You’re in the middle of a discovery call. Your goal: ask questions that surface their pain, timeline, and consequences. Don’t pitch yet.',
            persona: 'VP Sales, mid-market SaaS',
            coachingHints: [
              'Start with one open-ended question about their current process or goal.',
              'Summarize back before the next question.',
              'Ask "What happens if you don’t solve this?" or "What would need to be true for you to move on this?"',
            ],
          },
        },
        {
          type: 'reflection',
          id: 'sf-m4-reflect',
          title: 'One commitment',
          content: {
            prompt: 'What one discovery question will you use on your next call?',
            placeholder: 'Tip: Say it out loud first. e.g. I will ask "What happens if nothing changes?" before proposing.',
          },
        },
      ],
    },
    {
      id: 'mod-closing',
      title: 'Closing',
      description: 'Resurface the pain they said, attach your product as the solution, one next step.',
      difficulty: 'medium',
      estMinutes: 10,
      blocks: [
        {
          type: 'module_intro',
          id: 'sf-m5-intro',
          title: 'Welcome to Closing',
          content: {
            body: 'Closing isn’t about pressure. It’s bringing the pain point back in their words and attaching your product as the solution. "If I’m hearing you correctly, [pain]. Here’s how we’re gonna help you." Then one clear next step: what, who, by when.',
            whatYoullDo: [
              'Resurface the pain they already named',
              'Attach your solution to that pain',
              'Get one next step with owner and date',
              'One commitment',
            ],
          },
        },
        {
          type: 'concept',
          id: 'sf-m5-concept',
          title: 'Resurface pain and attach your solution',
          content: {
            body: 'Sales at the higher level is solving problems the prospect didn’t know they had yet. In the close, bring that pain back in their words, then attach your product. "So you said [X] is the main issue. Here’s how we’re going to help you with that." Then one next step: what happens next, who does it, by when.',
            concepts: [
              'Resurface: "If I’m hearing you correctly, [pain]. Is that right?"',
              'Attach: "Here’s how we help with that: [solution]. What do you think?"',
              'Next step: one clear action, one owner, one date.',
            ],
          },
        },
        {
          type: 'key_takeaway',
          id: 'sf-m5-takeaway',
          title: 'One thing to remember',
          content: {
            headline: 'Resurface the pain point and attach your product as the solution.',
            body: 'Bring back what they said in their words. "Here’s how we’re gonna help you." Then one next step with owner and date. That’s the close.',
          },
        },
        {
          type: 'good_bad',
          id: 'sf-m5-goodbad',
          title: 'Good vs bad closes',
          content: {
            items: [
              {
                weakReply: 'So we’re good? I’ll send you a proposal and follow up.',
                strongReply: 'So the main pain is [X]. Here’s how we’ll help: [one sentence]. Next step: I’ll send a one-pager by Thursday; you’ll review and we’ll talk Friday. Does that work?',
                why: 'Clear pain + solution + next step with owner and date creates accountability.',
              },
            ],
          },
        },
        {
          type: 'roleplay',
          id: 'sf-m5-roleplay',
          title: 'Practice: Close with next step',
          content: {
            scenario: 'Discovery is done. Resurface the pain they named, attach your solution in one sentence, then get one clear next step: what, who, by when.',
            persona: 'VP Sales, agreeable, ready for next step',
            coachingHints: [
              '"If I’m hearing you correctly…" — use their words.',
              'One sentence: how you help with that.',
              'One next step with owner and date.',
            ],
          },
        },
        {
          type: 'reflection',
          id: 'sf-m5-reflect',
          title: 'One commitment',
          content: {
            prompt: 'What one closing habit will you use on your next call?',
            placeholder: 'Tip: Say it out loud first. e.g. I will always name the next step, owner, and date before I hang up.',
          },
        },
      ],
    },
  ],
};

// ---------------------------------------------------------------------------
// Full curriculum: 3 Knowledge modules (read & learn) + 4 Skill modules (roleplay)
// ---------------------------------------------------------------------------

export const mockCourseFullCurriculum: Course = {
  id: 'course-full-curriculum',
  title: 'Sales Curriculum',
  description: 'Knowledge modules (Product, ICP, Objections) you read and learn — then skill modules (Pitch, Discovery, Objections, Closing) you practice through roleplay.',
  modules: [
    // ═══════════════════════════════════════════════════════════════════════
    // MODULE 1: Understanding Your Product (Knowledge — multiple explanation blocks + quizzes)
    // ═══════════════════════════════════════════════════════════════════════
    {
      id: 'mod-k-product',
      title: 'Understanding Your Product',
      description: 'What it is, why it matters, how it works. Key features, use cases, and the 30-second explainer. Quizzes in between.',
      difficulty: 'easy',
      estMinutes: 25,
      blocks: [
        {
          type: 'module_intro',
          id: 'k1-intro',
          title: 'Welcome to Understanding Your Product',
          content: {
            body: 'This module is read-and-learn. You’ll go through multiple explanation blocks: what your product is, why it matters, how it works, the key features, common use cases, and how to explain it in 30 seconds. Quizzes in between check your understanding.',
            whatYoullDo: [
              'Read what it is, why it matters, how it works',
              'Quiz to test understanding',
              'Deep dive on 3–5 key features',
              'Common use cases and the 30-second explainer',
              'Final checkpoint and commitment',
            ],
          },
        },
        {
          type: 'concept',
          id: 'k1-what-why-how',
          title: 'What it is, why it matters, how it works',
          content: {
            body: 'Before anything else, lock in the basics: what your product is (one sentence), why it matters to your buyer, and how it works at a high level. This is the foundation every rep needs.',
            concepts: [
              'What it is: one clear problem you solve and for whom.',
              'Why it matters: the outcome or result they get.',
              'How it works: the high-level mechanism (without jargon).',
            ],
          },
        },
        {
          type: 'checkpoint',
          id: 'k1-quiz-1',
          title: 'Checkpoint',
          content: {
            questions: [
              {
                scenario: 'A prospect asks: "So what do you guys do?" What should you lead with?',
                options: [
                  'Our platform has AI and analytics.',
                  'We help [role] at [company size] solve [problem] so they can [outcome].',
                  'We’re the best in the space.',
                ],
                correctIndex: 1,
                feedbackRight: 'One sentence: problem, audience, outcome. That’s the 30-second explainer.',
                feedbackWrong: 'Lead with the problem and outcome, not features or claims.',
              },
            ],
          },
        },
        {
          type: 'red_flag_detector',
          id: 'k1-red-flag',
          title: 'Red flag detector',
          content: {
            scenario: 'Which option sounds generic or like a red flag to a prospect?',
            options: [
              'We help [role] at [company type] solve [problem] so they can [outcome].',
              "We're the best in the space.",
              'Our platform uses AI and analytics to drive results.',
            ],
            genericIndex: 1,
            feedbackRight: "That's the generic one — 'best in the space' sounds like a claim, not proof. Lead with problem and outcome instead.",
            feedbackWrong: 'Try again. Look for the option that sounds like a claim rather than a clear value statement.',
          },
        },
        {
          type: 'concept',
          id: 'k1-feature-1',
          title: 'Key feature deep dive — #1',
          content: {
            body: 'First key feature: what it does, why it matters to the prospect, and when to mention it.',
            concepts: [
              'What this feature does in plain language.',
              'Why the prospect cares (tie to their pain or goal).',
              'When to bring it up (e.g. after they mention X).',
            ],
          },
        },
        {
          type: 'concept',
          id: 'k1-feature-2',
          title: 'Key feature deep dive — #2',
          content: {
            body: 'Second key feature: same pattern — what, why they care, when to use it.',
            concepts: [
              'What this feature does.',
              'Why it matters to them.',
              'When to mention it in the conversation.',
            ],
          },
        },
        {
          type: 'concept',
          id: 'k1-feature-3',
          title: 'Key feature deep dive — #3',
          content: {
            body: 'Third key feature: what, why, when.',
            concepts: [
              'What it does.',
              'Why they care.',
              'When to use it.',
            ],
          },
        },
        {
          type: 'drag_drop_features',
          id: 'k1-drag-features',
          title: 'Key features to remember',
          content: {
            instruction: 'Drag the features below to rank them by importance (most important at top). What would you take from this module into a real call?',
            features: [
              'One clear problem we solve',
              "Who it's for (role / company type)",
              'One clear outcome they get',
              'Key feature 1 (what, why they care, when to mention)',
              'Key feature 2',
              'Key feature 3',
              'One differentiator',
            ],
          },
        },
        {
          type: 'checkpoint',
          id: 'k1-quiz-2',
          title: 'Checkpoint',
          content: {
            questions: [
              {
                scenario: 'They say: "We’ve tried training before and it didn’t stick." Which response is strongest?',
                options: [
                  'Our training is different — we use AI.',
                  'What made it not stick last time? That’ll help me see if we’re a fit.',
                  'We have a 90% completion rate.',
                ],
                correctIndex: 1,
                feedbackRight: 'Explore their experience first; then you can tie your features to their situation.',
                feedbackWrong: 'Leading with a feature or stat can feel pushy. Ask about their experience.',
              },
            ],
          },
        },
        {
          type: 'concept',
          id: 'k1-use-cases',
          title: 'Common use cases',
          content: {
            body: 'Where your product fits best: the 3–5 most common situations. Know these so you can recognize them on a call and position accordingly.',
            concepts: [
              'Use case 1: e.g. New rep onboarding — getting reps productive faster.',
              'Use case 2: e.g. Objection handling — practicing before live calls.',
              'Use case 3: e.g. Consistency — same message and pitch across the team.',
            ],
          },
        },
        {
          type: 'key_takeaway',
          id: 'k1-30-sec',
          title: 'How to explain it in 30 seconds',
          content: {
            headline: 'One problem, one audience, one outcome, one differentiator.',
            body: 'Practice saying: "We help [role] at [company type] [solve X] so they can [outcome]. We’re different because [one line]." If you can’t say it in 30 seconds, keep refining.',
          },
        },
        {
          type: 'checkpoint',
          id: 'k1-quiz-3',
          title: 'Final checkpoint',
          content: {
            questions: [
              {
                scenario: 'You have 30 seconds. What do you say?',
                options: [
                  'We have AI, roleplay, and analytics — want a demo?',
                  'We help [role] solve [problem] so they get [outcome]. We’re different because [differentiator].',
                  'We’re the leading solution in the space.',
                ],
                correctIndex: 1,
                feedbackRight: 'Problem, audience, outcome, differentiator. That’s the 30-second explainer.',
                feedbackWrong: 'Features and claims aren’t the opener. Lead with problem and outcome.',
              },
            ],
          },
        },
        {
          type: 'roleplay',
          id: 'k1-roleplay',
          title: 'Practice: 30-second explainer',
          content: {
            scenario: 'A prospect asks: "So what do you guys do?" You have 30 seconds. Say what you sell: one problem, one audience, one outcome, one differentiator.',
            persona: 'Prospect on a call, listening',
            coachingHints: [
              'Lead with problem and who it’s for.',
              'One outcome, one differentiator.',
              'No feature list — one clear value statement.',
            ],
          },
        },
        {
          type: 'reflection',
          id: 'k1-reflect',
          title: 'One commitment',
          content: {
            prompt: 'What will you do differently when explaining your product on your next call?',
            placeholder: 'e.g. I will lead with the one problem we solve before listing features.',
          },
        },
      ],
    },
    // ═══════════════════════════════════════════════════════════════════════
    // MODULE 2: Understanding Your ICP (Knowledge)
    // ═══════════════════════════════════════════════════════════════════════
    {
      id: 'mod-k-icp',
      title: 'Understanding Your ICP',
      description: 'Who they are, their pains and fears, tendencies, what keeps them up at night, and typical objections. Quiz on ICP.',
      difficulty: 'easy',
      estMinutes: 22,
      blocks: [
        {
          type: 'module_intro',
          id: 'k2-intro',
          title: 'Welcome to Understanding Your ICP',
          content: {
            body: 'Your ideal customer profile isn’t just title and company. It’s who they are under pressure: pains, fears, tendencies, and what keeps them up at night. You’ll read through each, then take a quiz on ICP characteristics.',
            whatYoullDo: [
              'Who they are (role, company size, industry)',
              'Pain points and fears',
              'Spot key points in a real profile',
              'Tendencies (analytical vs relationship-focused)',
              'What keeps them up at night',
              'Match signals to meanings (pattern recognition)',
              'Typical objections and quiz',
            ],
          },
        },
        {
          type: 'concept',
          id: 'k2-who',
          title: 'Who they are',
          content: {
            body: 'Lock in the basics: role, company size, industry. This is who you’re talking to so you can tailor language and examples.',
            concepts: [
              'Primary role (e.g. VP Sales, Sales Manager).',
              'Company size (SMB, mid-market, enterprise).',
              'Industry or vertical (if relevant).',
            ],
          },
        },
        {
          type: 'concept',
          id: 'k2-pains-fears',
          title: 'Their pain points and fears',
          content: {
            body: 'What hurts them and what they’re afraid of. Reps who know this ask better questions and avoid pitchy, one-size-fits-all talk.',
            concepts: [
              'Pain: e.g. Reps not ramping fast enough, inconsistent messaging.',
              'Fear: e.g. Another failed initiative, wasting budget.',
              'Use their language when you ask questions.',
            ],
          },
        },
        {
          type: 'icp_profile_highlight',
          id: 'k2-profile-highlight',
          title: 'Spot the key points',
          content: {
            instruction: 'Read this prospect profile. Then select the key ICP elements you see: role, company context, pain signals, fears, or tendencies.',
            profile: {
              name: 'Jordan Chen',
              role: 'VP Sales',
              company: 'Mid-market SaaS (150 reps)',
              quote: "We've tried training before — it didn't stick. I need something that actually moves the needle on ramp and consistency.",
              bullets: [
                'Mentioned budget was approved for Q2 but wants to see ROI early.',
                'Asked for case studies from similar-sized companies.',
                'Said they need to "get the team on board" before rolling out.',
              ],
            },
            keyPointOptions: [
              'Role: VP Sales (decision-maker)',
              'Company size: mid-market',
              "Pain: training didn't stick",
              'Fear: wasting budget / need ROI proof',
              'Tendency: analytical (case studies, ROI)',
              'Multiple stakeholders (team buy-in)',
              'Timing: Q2 budget',
            ],
            suggestedKeys: [
              'Pain: past training failed — explore what went wrong.',
              'Fear: needs ROI proof — offer data and case studies.',
              'Tendency: analytical — lead with evidence, not just rapport.',
              'Multiple stakeholders — ask who else needs to be involved.',
            ],
          },
        },
        {
          type: 'concept',
          id: 'k2-tendencies',
          title: 'Their tendencies',
          content: {
            body: 'How they buy and communicate: analytical (data, proof) or relationship-focused (trust, rapport). Adapt your style.',
            concepts: [
              'Analytical: want data, ROI, comparisons — give them proof and structure.',
              'Relationship-focused: want to like you and feel heard — ask, listen, summarize.',
              'Some mix both; read the room.',
            ],
          },
        },
        {
          type: 'concept',
          id: 'k2-up-at-night',
          title: 'What keeps them up at night',
          content: {
            body: 'The real stakes: what happens if they don’t solve this? Use this to ask better discovery questions.',
            concepts: [
              'e.g. Missed quota again, turnover, lost deals.',
              '"What happens if nothing changes?" surfaces this.',
              'Then your solution ties to their stakes.',
            ],
          },
        },
        {
          type: 'signal_match',
          id: 'k2-signal-match',
          title: 'Pattern recognition: signals and meanings',
          content: {
            instruction: 'Match each signal (something you might hear or see) to what it often means. This helps you read the room and adapt.',
            pairs: [
              {
                signal: 'Asks for case studies and ROI data early',
                meaning: 'Analytical buyer — wants proof before trust',
              },
              {
                signal: 'Says "I need to run this by my team"',
                meaning: 'Multiple stakeholders — not the only decision-maker',
              },
              {
                signal: 'Mentions budget or "we\'ve already allocated"',
                meaning: 'Price sensitivity or need to justify spend',
              },
              {
                signal: 'Talks about past failed initiatives',
                meaning: 'Fear of repeating failure — need to acknowledge and address',
              },
              {
                signal: 'Asks "who else have you worked with like us?"',
                meaning: 'Wants social proof and relevance to their situation',
              },
            ],
          },
        },
        {
          type: 'concept',
          id: 'k2-typical-objections',
          title: 'Objections they typically have',
          content: {
            body: 'The objections you hear most from this ICP. Knowing them in advance lets you prepare patterns (not scripts) for responding.',
            concepts: [
              'Price / budget — often "I don’t see value yet" or "I need buy-in."',
              'Timing — "not now" — clarify what would need to be true.',
              'Competition — "we use X" — ask what’s been missing.',
            ],
          },
        },
        {
          type: 'checkpoint',
          id: 'k2-quiz',
          title: 'Quiz on ICP characteristics',
          content: {
            questions: [
              {
                scenario: 'Your ICP tends to be analytical. How should you adapt?',
                options: [
                  'Focus on rapport and stories.',
                  'Offer data, ROI, and clear structure; let them dig into proof.',
                  'Keep the call short and send a deck.',
                ],
                correctIndex: 1,
                feedbackRight: 'Analytical buyers want proof and structure. Give them that.',
                feedbackWrong: 'Analytical buyers respond to data and logic, not just rapport.',
              },
            ],
          },
        },
        {
          type: 'roleplay',
          id: 'k2-roleplay',
          title: 'Practice: Use ICP in discovery',
          content: {
            scenario: 'You’re on a discovery call with a mid-market VP Sales. Ask one question that shows you understand their world: pains, fears, or what would need to be true. Don’t pitch.',
            persona: 'VP Sales, mid-market, analytical',
            coachingHints: [
              'Reference a typical ICP pain or tendency.',
              'Open-ended: what’s going on, what would need to be true, or what happens if nothing changes.',
            ],
          },
        },
        {
          type: 'reflection',
          id: 'k2-reflect',
          title: 'One commitment',
          content: {
            prompt: 'What one ICP-related question will you use on your next call?',
            placeholder: 'e.g. I will ask "What happens if nothing changes?" to surface stakes.',
          },
        },
      ],
    },
    // ═══════════════════════════════════════════════════════════════════════
    // MODULE 3: Common Objections (Knowledge — framework + flashcards, then practice)
    // ═══════════════════════════════════════════════════════════════════════
    {
      id: 'mod-k-objections',
      title: 'Common Objections',
      description: 'The 5–7 most common objections, why each happens, framework for responding (patterns not scripts), flashcards, then practice.',
      difficulty: 'medium',
      estMinutes: 28,
      blocks: [
        {
          type: 'module_intro',
          id: 'k3-intro',
          title: 'Welcome to Common Objections',
          content: {
            body: 'Objections are normal. You’ll learn the 5–7 most common ones, why they happen, and a framework for responding (patterns, not scripts). Then flashcards to memorize responses, then practice handling them.',
            whatYoullDo: [
              'The 5–7 most common objections and why they happen',
              'Framework for responding (patterns)',
              'Flashcards to memorize responses',
              'Match objection phrases to what they mean',
              'Practice handling one objection (roleplay)',
              'One commitment',
            ],
          },
        },
        {
          type: 'concept',
          id: 'k3-common',
          title: 'The 5–7 most common objections',
          content: {
            body: 'Price ("too expensive"), timing ("not now"), competition ("we use X"), need to talk to boss, need to think about it, we’re not interested, we don’t have budget. Know why each shows up so you can respond with a pattern, not a script.',
            concepts: [
              'Price — often "I don’t see value yet" or "I need buy-in."',
              'Timing — "not now" — what would need to be true for "now"?',
              'Competition — "we use X" — what’s been missing?',
              'Talk to boss — who else is involved? What do they care about?',
              'Think about it — what part do they want to think about?',
            ],
          },
        },
        {
          type: 'concept',
          id: 'k3-framework',
          title: 'Framework for responding (patterns, not scripts)',
          content: {
            body: 'Acknowledge first. Then clarify (ask a question). Then reframe. Don’t lead with features or defensiveness. The pattern works across objections.',
            concepts: [
              'Acknowledge: "I hear you" / "That makes sense."',
              'Clarify: "What would need to be true for…?" / "What’s been missing so far?"',
              'Reframe: tie your solution to what they said; one clear next step.',
            ],
          },
        },
        {
          type: 'flashcard',
          id: 'k3-flashcards',
          title: 'Flashcards: memorizing responses',
          content: {
            tip: 'Practice saying the response out loud. Patterns beat scripts.',
            cards: [
              { front: '"Too expensive."', back: 'What would need to be true for this to fit your plan? (Opens the conversation — value, timing, or authority.)' },
              { front: '"Not the right time."', back: 'What would need to happen for you to know in the next 2 weeks whether this is worth doing?' },
              { front: '"We’re already using [competitor]."', back: 'What’s been missing so far with [X]? I want to see if we’re a fit.' },
              { front: '"I need to talk to my boss."', back: 'Who else would be involved? What would they care about most?' },
              { front: '"We need to think about it."', back: 'What part would you want to think about?' },
            ],
          },
        },
        {
          type: 'good_bad',
          id: 'k3-good-bad',
          title: 'Practice: good vs bad objection handling',
          content: {
            items: [
              {
                weakReply: 'We’re worth every penny. Our ROI is 3x.',
                consequence: 'They shut down.',
                strongReply: 'What would need to be true for this to fit your budget or approval process?',
                why: 'Asking uncovers whether it’s value, timing, or authority.',
              },
              {
                weakReply: 'Our product is better than [competitor].',
                strongReply: 'What’s been missing so far with [what they’re using]?',
                why: 'Explore the gap before positioning.',
              },
            ],
          },
        },
        {
          type: 'signal_match',
          id: 'k3-signal-match',
          title: 'Objection signals: what they often mean',
          content: {
            instruction: 'Match what the prospect says to what it often means. This helps you respond with the right pattern instead of defensively.',
            pairs: [
              { signal: '"This is more than we planned to spend"', meaning: 'Value not clear yet, or need buy-in — ask what would need to be true' },
              { signal: '"Not the right time"', meaning: 'Timing or priority — clarify what would need to happen for "now"' },
              { signal: '"We’re already using [competitor]"', meaning: 'Incumbent — explore what\'s been missing, don’t badmouth' },
              { signal: '"I need to talk to my boss"', meaning: 'Authority or process — who else, what do they care about?' },
              { signal: '"We need to think about it"', meaning: 'Vague objection — probe: what part, who else, what would need to be true?' },
            ],
          },
        },
        {
          type: 'roleplay',
          id: 'k3-roleplay',
          title: 'Practice: Handle one objection',
          content: {
            scenario: 'The prospect says: "This is more than we planned to spend." Use acknowledge, clarify, reframe. Don’t lead with payment options or ROI.',
            persona: 'Budget holder, needs to justify spend',
            coachingHints: [
              'Acknowledge: "I hear you."',
              'Clarify: "What would need to be true for this to fit your plan?"',
              'Listen before you reframe.',
            ],
          },
        },
        {
          type: 'reflection',
          id: 'k3-reflect',
          title: 'One commitment',
          content: {
            prompt: 'What one objection response will you use on your next call?',
            placeholder: 'e.g. I will ask "What would need to be true?" before giving price.',
          },
        },
      ],
    },
    // ═══════════════════════════════════════════════════════════════════════
    // MODULE 4: Your Pitch/Opener (Skill — brief explanation, then 5–7 practice calls)
    // ═══════════════════════════════════════════════════════════════════════
    {
      id: 'mod-s-pitch',
      title: 'Your Pitch/Opener',
      description: 'Brief explanation and good vs bad examples — then 5–7 practice calls with different personas (friendly, skeptical, busy).',
      difficulty: 'medium',
      estMinutes: 35,
      blocks: [
        {
          type: 'module_intro',
          id: 's4-intro',
          title: 'Welcome to Your Pitch/Opener',
          content: {
            body: 'This is a skill module. You’ll get a brief explanation of what makes a good opener and examples of good vs bad — then 5–7 practice calls with different personas. Keep practicing until you nail it.',
            whatYoullDo: [
              'What makes a good opener',
              'Good vs bad opener examples',
              'Practice with friendly prospect',
              'Practice with skeptical prospect',
              'Practice with busy prospect who cuts you off',
              'More practice calls',
            ],
          },
        },
        {
          type: 'concept',
          id: 's4-what-makes-good',
          title: 'What makes a good opener',
          content: {
            body: 'Clear who you are and why you’re calling. Ask for permission (e.g. 15 minutes). One open-ended question to gauge interest. No pitch dump before they’re engaged.',
            concepts: [
              'One sentence: who you are and why you’re calling.',
              'Ask for permission: "Do you have 15 minutes to see if this is relevant?"',
              'One question about their situation or goal to gauge interest.',
            ],
          },
        },
        {
          type: 'good_bad',
          id: 's4-good-bad',
          title: 'Good vs bad openers',
          content: {
            items: [
              {
                weakReply: 'Hi, I’m with [Company]. We help companies save time. Let me tell you how.',
                strongReply: 'Hi, I’m [Name] from [Company]. We help [role] [outcome]. Do you have 15 minutes to see if that’s relevant for you right now?',
                why: 'Permission + one sentence. No pitch before they say yes.',
              },
              {
                weakReply: 'We have a limited-time offer. I’d love to get you on a demo.',
                strongReply: 'What’s going on with [relevant area] for you right now — is that a priority or more of a back-burner?',
                why: 'One question about their world gauges interest without pressure.',
              },
            ],
          },
        },
        { type: 'roleplay', id: 's4-rp-1', title: 'Practice: Friendly prospect', content: { scenario: 'You’re opening a call. The prospect is friendly and has 15 minutes. Nail your opener: who you are, why you’re calling, ask for permission, one question to gauge interest.', persona: 'Friendly prospect, has time', coachingHints: ['One sentence intro.', 'Ask for 15 minutes.', 'One open-ended question about their situation.'] } },
        { type: 'roleplay', id: 's4-rp-2', title: 'Practice: Skeptical prospect', content: { scenario: 'The prospect sounds skeptical: "I get a lot of these calls." Open the call and ask for a short window without sounding pushy.', persona: 'Skeptical, gets many cold calls', coachingHints: ['Acknowledge their time. One sentence on why you’re calling.', 'Ask for 10–15 minutes to see if it’s relevant.', 'One question about their current situation.'] } },
        { type: 'roleplay', id: 's4-rp-3', title: 'Practice: Busy prospect who cuts you off', content: { scenario: 'They say: "I’m busy. What is this about?" You have 10 seconds. State who you are and why you’re calling in one sentence, then ask for a short window later.', persona: 'Busy, cuts you off', coachingHints: ['One sentence only: who you are, what you help with.', 'Ask for 10 minutes later this week.', 'Don’t pitch — just get permission.'] } },
        { type: 'roleplay', id: 's4-rp-4', title: 'Practice: Opener call #4', content: { scenario: 'Open the call. State who you are and why you’re calling. Ask for 15 minutes. One question to gauge interest.', persona: 'Neutral, mid-level manager', coachingHints: ['Clear intro, permission, one question.'] } },
        { type: 'roleplay', id: 's4-rp-5', title: 'Practice: Opener call #5', content: { scenario: 'Same drill: opener, permission, one question. Focus on clarity and brevity.', persona: 'VP, time-conscious', coachingHints: ['Respect their time. One sentence, one ask, one question.'] } },
        {
          type: 'reflection',
          id: 's4-reflect',
          title: 'One commitment',
          content: {
            prompt: 'What will you do differently when you open your next call?',
            placeholder: 'e.g. I will ask for 15 minutes before saying anything about our product.',
          },
        },
      ],
    },
    // ═══════════════════════════════════════════════════════════════════════
    // MODULE 5: Discovery Process (Skill — brief explanation, then 5–7 practice calls)
    // ═══════════════════════════════════════════════════════════════════════
    {
      id: 'mod-s-discovery',
      title: 'Discovery Process',
      description: 'Brief explanation: questions that uncover emotional pain. Pattern: Current state → Emotional why → Timeline → Alternative. Then 5–7 practice calls (discovery only).',
      difficulty: 'medium',
      estMinutes: 40,
      blocks: [
        {
          type: 'module_intro',
          id: 's5-intro',
          title: 'Welcome to Discovery',
          content: {
            body: 'Discovery is about asking questions that uncover emotional pain and get them to sell themselves. Brief explanation and examples first — then 5–7 practice calls focused only on discovery. Don’t pitch; make them feel the pain.',
            whatYoullDo: [
              'Questions that uncover emotional pain',
              'Pattern: Current state → Emotional why → Timeline → Alternative',
              'Good discovery question examples',
              '5–7 practice calls (discovery only)',
            ],
          },
        },
        {
          type: 'concept',
          id: 's5-emotional-pain',
          title: 'Asking questions that uncover emotional pain',
          content: {
            body: 'The goal is to get them to feel the cost of inaction. Ask about current state, then why it matters, then timeline, then "what happens if nothing changes?" So when you pitch, you’re attaching to their words.',
            concepts: [
              'Current state: "What does [X] look like for you today?"',
              'Emotional why: "How’s that been weighing on you?"',
              'Timeline: "What got you thinking about this now?"',
              'Alternative: "What happens if nothing changes?"',
            ],
          },
        },
        {
          type: 'concept',
          id: 's5-pattern',
          title: 'Pattern: Current state → Emotional why → Timeline → Alternative',
          content: {
            body: 'Use this sequence: where they are now, why it matters to them, what’s driving the timeline, and what happens if they do nothing. Then summarize back before you propose.',
            concepts: [
              'Current state — what’s going on today.',
              'Emotional why — why it matters to them.',
              'Timeline — what’s driving "now."',
              'Alternative — cost of inaction. Then summarize.',
            ],
          },
        },
        {
          type: 'key_takeaway',
          id: 's5-questions',
          title: 'Examples of good discovery questions',
          content: {
            headline: 'Don’t pitch — ask. Make them feel the pain; get them to sell themselves.',
            body: '"What got you thinking about this?" "How’s that been weighing on you?" "What happens if you don’t solve this?" "What would need to be true for you to move on this in the next few weeks?" Summarize back: "So it sounds like the main pain is X. Is that right?"',
          },
        },
        { type: 'roleplay', id: 's5-rp-1', title: 'Practice: Discovery only #1', content: { scenario: 'Discovery-only call. Your goal: ask questions that surface their current state, why it matters, and what happens if nothing changes. Do not pitch.', persona: 'VP Sales, open', coachingHints: ['Current state question.', 'Emotional why.', '"What happens if nothing changes?"'] } },
        { type: 'roleplay', id: 's5-rp-2', title: 'Practice: Discovery only #2', content: { scenario: 'Discovery only. Ask questions. Get them to name the pain. Summarize back. No pitch.', persona: 'Director, analytical', coachingHints: ['Open-ended questions.', 'Summarize before proposing.'] } },
        { type: 'roleplay', id: 's5-rp-3', title: 'Practice: Discovery only #3', content: { scenario: 'Discovery only. Uncover emotional pain. Get them to sell themselves.', persona: 'Manager, relationship-focused', coachingHints: ['"How’s that been weighing on you?"', '"What would need to be true?"'] } },
        { type: 'roleplay', id: 's5-rp-4', title: 'Practice: Discovery only #4', content: { scenario: 'Discovery only. Current state → emotional why → timeline → alternative. Then summarize.', persona: 'Mid-market, time-pressed', coachingHints: ['Stick to the pattern.', 'One good summary.'] } },
        { type: 'roleplay', id: 's5-rp-5', title: 'Practice: Discovery only #5', content: { scenario: 'Discovery only. Make them feel the pain. Get them to say why it matters.', persona: 'Skeptical but engaged', coachingHints: ['Listen. Summarize. Don’t pitch yet.'] } },
        {
          type: 'reflection',
          id: 's5-reflect',
          title: 'One commitment',
          content: {
            prompt: 'What one discovery question will you use on your next call?',
            placeholder: 'e.g. I will ask "What happens if nothing changes?" before proposing.',
          },
        },
      ],
    },
    // ═══════════════════════════════════════════════════════════════════════
    // MODULE 6: Handling Objections (Skill — brief reminder, then 10–15 practice calls)
    // ═══════════════════════════════════════════════════════════════════════
    {
      id: 'mod-s-objections',
      title: 'Handling Objections',
      description: 'Brief reminder of common objections — then mix of choose/write exercises and a few live roleplays so new reps don’t burn out.',
      difficulty: 'medium',
      estMinutes: 35,
      blocks: [
        {
          type: 'module_intro',
          id: 's6-intro',
          title: 'Welcome to Handling Objections',
          content: {
            body: 'Quick reminder of common objections and the pattern (acknowledge, clarify, reframe). You’ll choose the best response, type what you’d say, then do a few live roleplays — so new reps can build confidence without back-to-back speaking.',
            whatYoullDo: [
              'Brief reminder: common objections and framework',
              'Choose the best response (checkpoints)',
              'Write your reply (quick answer — no speaking)',
              'Practice: "Too expensive" and "Not the right time" (live)',
              'Practice: "Need to talk to boss" and "Already using competitor"',
              'One commitment',
            ],
          },
        },
        {
          type: 'concept',
          id: 's6-reminder',
          title: 'Brief reminder: common objections and framework',
          content: {
            body: 'Acknowledge → Clarify (ask a question) → Reframe. Don’t lead with features or defensiveness. Price, timing, competition, boss, "think about it" — same pattern.',
            concepts: [
              'Price: "What would need to be true for this to fit your plan?"',
              'Timing: "What would need to happen for you to know in 2 weeks?"',
              'Competition: "What’s been missing so far with [X]?"',
              'Boss: "Who else is involved? What would they care about?"',
            ],
          },
        },
        {
          type: 'phrase_picker',
          id: 's6-phrase-price',
          title: 'Which phrases would you say? ("Too expensive")',
          content: {
            scenario: 'Prospect says: "This is more than we planned to spend."',
            instruction: 'Which of these would you say? Select all that apply.',
            phrases: [
              'We have a payment plan and our ROI is 3x in year one.',
              'What would need to be true for this to fit your plan or approval process?',
              'I get that budget matters. What would need to be true for this to fit?',
              'Let me send you a case study so you can see the ROI.',
              'Is it the number itself, or how you’d get buy-in from others?',
            ],
            correctIndices: [1, 2, 4],
            feedbackRight: 'You picked the right kind of response: acknowledge, then ask. Use these on real calls.',
            feedbackWrong: 'Leading with payment or ROI can feel defensive. The strong moves are asking what would need to be true, or who else is involved.',
          },
        },
        {
          type: 'checkpoint',
          id: 's6-check-price',
          title: 'Choose: "Too expensive"',
          content: {
            questions: [
              {
                scenario: 'Prospect says: "This is more than we planned to spend." Which response is strongest?',
                options: [
                  'We have a payment plan and our ROI is 3x.',
                  'What would need to be true for this to fit your plan or approval process?',
                  'Let me send you a case study that shows the ROI.',
                ],
                correctIndex: 1,
                feedbackRight: 'Asking opens the conversation — you learn if it’s value, timing, or authority.',
                feedbackWrong: 'Leading with payment or ROI can feel defensive. Ask first, then tailor.',
              },
            ],
          },
        },
        {
          type: 'quick_answer',
          id: 's6-qa-price',
          title: 'Write your reply: "Too expensive"',
          content: {
            scenario: 'They say: "This is more than we planned to spend." In one or two sentences, type what you’d say. (Acknowledge, then ask a clarifying question.)',
            placeholder: 'e.g. I get that — budget is always a factor. What would need to be true for this to fit your plan or approval process?',
            instruction: 'Type exactly what you’d say next:',
            exampleGood: 'I get that budget matters. What would need to be true for this to fit your plan or approval process?',
          },
        },
        { type: 'roleplay', id: 's6-rp-price-1', title: 'Practice: "Too expensive" — live', content: { scenario: 'They say: "This is more than we planned to spend." Use the pattern: acknowledge, clarify, reframe.', persona: 'Budget holder, value-focused', coachingHints: ['Acknowledge. Ask what would need to be true for it to fit.'] } },
        {
          type: 'checkpoint',
          id: 's6-check-time',
          title: 'Choose: "Not the right time"',
          content: {
            questions: [
              {
                scenario: 'Prospect says: "Not the right time." Which response is strongest?',
                options: [
                  'I understand. When would be a better time?',
                  'What would need to happen for you to know in the next 2 weeks whether this is worth doing?',
                  'We have a limited-time offer this quarter.',
                ],
                correctIndex: 1,
                feedbackRight: 'You’re clarifying what "right time" means instead of walking away.',
                feedbackWrong: 'Asking "when" is vague. Probe what would need to be true for "now" to work.',
              },
            ],
          },
        },
        {
          type: 'quick_answer',
          id: 's6-qa-time',
          title: 'Write your reply: "Not the right time"',
          content: {
            scenario: 'They say: "Not the right time." Type what you’d say to clarify without being pushy.',
            placeholder: 'e.g. What would need to happen for you to know in the next couple of weeks if this is worth moving on?',
            instruction: 'Type exactly what you’d say next:',
            exampleGood: 'What would need to happen for you to know in the next 2 weeks whether this is worth doing?',
          },
        },
        { type: 'roleplay', id: 's6-rp-time-1', title: 'Practice: "Not the right time" — live', content: { scenario: 'They say: "Not the right time." Acknowledge, clarify (what would need to happen?), reframe.', persona: 'Busy, pushing out', coachingHints: ['What would need to happen for "now" to be right?'] } },
        { type: 'roleplay', id: 's6-rp-boss', title: 'Practice: "Need to talk to my boss"', content: { scenario: 'They say: "I need to talk to my boss." Use the pattern. Who else? What do they care about?', persona: 'Champion, not decision-maker', coachingHints: ['Who’s involved? What would they care about most?'] } },
        { type: 'roleplay', id: 's6-rp-competitor', title: 'Practice: "Already using competitor"', content: { scenario: '"We’re already using [competitor]." What’s been missing? Explore the gap.', persona: 'Uses competitor, open to change', coachingHints: ['What’s been missing so far? Don’t badmouth.'] } },
        {
          type: 'checkpoint',
          id: 's6-check-mixed',
          title: 'Quick check: objection responses',
          content: {
            questions: [
              {
                scenario: 'Prospect says: "We need to think about it." Best next move?',
                options: [
                  'Send them more information to review.',
                  'What part would you want to think about?',
                  'Our trial is only 14 days — you can try before committing.',
                ],
                correctIndex: 1,
                feedbackRight: 'Probing uncovers the real objection instead of leaving it vague.',
                feedbackWrong: 'Sending info or pushing trial doesn’t address what they’re actually unsure about.',
              },
            ],
          },
        },
        {
          type: 'reflection',
          id: 's6-reflect',
          title: 'One commitment',
          content: {
            prompt: 'What one objection response will you use on your next call?',
            placeholder: 'e.g. I will ask "What would need to be true?" before giving price or ROI.',
          },
        },
      ],
    },
    // ═══════════════════════════════════════════════════════════════════════
    // MODULE 7: Closing (Skill — brief explanation, then 5–7 practice calls)
    // ═══════════════════════════════════════════════════════════════════════
    {
      id: 'mod-s-closing',
      title: 'Closing',
      description: 'Resurface pain, attach solution. Examples of good closes. Then 5–7 practice calls focused on closing.',
      difficulty: 'medium',
      estMinutes: 35,
      blocks: [
        {
          type: 'module_intro',
          id: 's7-intro',
          title: 'Welcome to Closing',
          content: {
            body: 'Closing: resurface the pain they said, attach your product as the solution, get one clear next step (what, who, by when). Brief explanation and examples — then 5–7 practice calls focused on closing.',
            whatYoullDo: [
              'Resurface pain, attach solution',
              'Examples of good closes',
              '5–7 practice calls (closing only)',
            ],
          },
        },
        {
          type: 'concept',
          id: 's7-resurface',
          title: 'Resurface pain, attach solution',
          content: {
            body: 'Bring the pain back in their words. "If I’m hearing you correctly, [pain]. Here’s how we’re going to help you with that." Then one next step: what, who, by when.',
            concepts: [
              'Resurface: "So you said [X] is the main issue. Is that right?"',
              'Attach: "Here’s how we help with that: [solution]. What do you think?"',
              'Next step: one action, one owner, one date.',
            ],
          },
        },
        {
          type: 'good_bad',
          id: 's7-good-bad',
          title: 'Examples of good closes',
          content: {
            items: [
              {
                weakReply: 'So we’re good? I’ll send a proposal and follow up.',
                strongReply: 'So the main pain is [X]. Here’s how we’ll help: [one sentence]. Next step: I’ll send a one-pager by Thursday; you’ll review and we’ll talk Friday. Does that work?',
                why: 'Pain + solution + next step with owner and date.',
              },
            ],
          },
        },
        { type: 'roleplay', id: 's7-rp-1', title: 'Practice: Closing #1', content: { scenario: 'Discovery and pitch are done. Resurface their pain, attach your solution, get one next step (what, who, when).', persona: 'Agreeable, ready', coachingHints: ['Resurface pain in their words.', 'One next step with owner and date.'] } },
        { type: 'roleplay', id: 's7-rp-2', title: 'Practice: Closing #2', content: { scenario: 'Close the call. Pain + solution + next step.', persona: 'Needs a nudge', coachingHints: ['Clear next step.'] } },
        { type: 'roleplay', id: 's7-rp-3', title: 'Practice: Closing #3', content: { scenario: 'Practice resurfacing what they said and transitioning to next steps.', persona: 'VP, wants clarity', coachingHints: ['"If I’m hearing you correctly…"', 'One owner, one date.'] } },
        { type: 'roleplay', id: 's7-rp-4', title: 'Practice: Closing #4', content: { scenario: 'Closing only. Pain + solution + next step.', persona: 'Hesitant', coachingHints: ['What would need to happen for you to be comfortable committing?'] } },
        { type: 'roleplay', id: 's7-rp-5', title: 'Practice: Closing #5', content: { scenario: 'Final closing practice. Nail the pattern.', persona: 'Ready to commit', coachingHints: ['Pain, solution, next step.'] } },
        {
          type: 'reflection',
          id: 's7-reflect',
          title: 'One commitment',
          content: {
            prompt: 'What one closing habit will you use on your next call?',
            placeholder: 'e.g. I will always name the next step, owner, and date before I hang up.',
          },
        },
      ],
    },
  ],
};
