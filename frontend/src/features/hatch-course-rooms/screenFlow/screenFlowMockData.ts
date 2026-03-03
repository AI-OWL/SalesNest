/**
 * Mock screen flows for Product, ICP, Objections modules (course room demo only).
 */

import type { ModuleFlowConfig } from "./screenFlowTypes";

export const productFlow: ModuleFlowConfig = {
  moduleId: "mod-product",
  screens: [
    {
      type: "intro",
      id: "product-intro",
      payload: {
        title: "Understanding Product",
        subtitle: "Mission",
        body: "Before you pitch, you need to know your product inside and out: what problem it solves, for whom, and how it's different. This module builds that foundation with short reads, a quiz, and practice activities.",
        whatYoullDo: [
          "Read the core rule and steps",
          "Learn why one clear message wins",
          "Answer a quiz on what to do when prospects compare",
          "Run a feature through the So What Machine",
          "Read how to spot strong vs weak pitches",
          "Judge pitches in practice",
        ],
      },
    },
    {
      type: "read",
      id: "product-read-1",
      payload: {
        title: "What you're selling",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "You need to know what you're selling inside and out: what problem it solves, for whom, and how it's different.",
          },
          {
            type: "paragraph",
            content:
              "This is the foundation every rep should have before the first call. Nail this and you'll sound confident instead of scripted.",
          },
          {
            type: "steps",
            steps: [
              "One clear audience: We help [role] at [company type].",
              "One clear outcome: So they can [result].",
              "One differentiator: We're different because [reason].",
            ],
          },
          {
            type: "example_pair",
            bad: "We have AI, roleplay, and an analytics dashboard. Want to see a demo?",
            good: "We help sales leaders get new reps productive in half the time. Do you have 15 minutes to see if that's relevant for you?",
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "One clear problem, one clear audience, one clear outcome — then your differentiator.",
          },
        ],
      },
    },
    {
      type: "read",
      id: "product-read-1b",
      payload: {
        title: "Why one clear message wins",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "Reps who nail one clear message — one audience, one outcome, one differentiator — sound confident. Reps who list features sound like they're reading a brochure.",
          },
          {
            type: "paragraph",
            content:
              "When you lead with 'We help [role] get [outcome],' you give the prospect a hook. They can say yes, no, or 'tell me more.' When you lead with a feature list, they tune out.",
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "One sentence: who you help, what they get, why you. Everything else supports that.",
          },
        ],
      },
    },
    {
      type: "read",
      id: "product-read-2",
      payload: {
        title: "When they've looked at other tools",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "Prospects often say they've already looked at a few options. Your instinct might be to pitch why you're better — but that can sound pushy.",
          },
          {
            type: "paragraph",
            content:
              "The best move is to explore first: what have they seen, what's been missing, and what would need to be true for a change to make sense. That keeps the focus on their needs and uncovers the real objection.",
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "Explore what they've seen and what's missing before you pitch. Ask, then answer.",
          },
        ],
      },
    },
    {
      type: "quiz",
      id: "product-quiz-1",
      payload: {
        question: 'A prospect says: "We\'ve looked at a few tools already." What\'s the best next move?',
        options: [
          "Tell them your product is best-in-class.",
          "Ask which tools they've looked at and what's been missing so far.",
          "Send them a comparison sheet.",
        ],
        correctIndex: 1,
        feedbackRight: "Exploring what's been missing keeps the focus on their needs.",
        feedbackWrong: "Leading with your product can sound pitchy. Explore their experience first.",
      },
    },
    {
      type: "read",
      id: "product-read-3",
      payload: {
        title: "The So What? drill",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "Features tell; benefits sell. A feature is what your product does. The value is what it means for the buyer — the outcome or emotional payoff.",
          },
          {
            type: "paragraph",
            content:
              "The So What? drill pushes you from feature to value: start with a feature, then ask 'So what?' three times. Each answer goes deeper until you hit the real reason they'd pay.",
          },
          {
            type: "steps",
            steps: [
              "Start with a feature — something factual your product does.",
              "Ask 'So what?' — what does that mean for the buyer? Push past the obvious.",
              "Ask again, twice more — until you hit a business outcome or emotional payoff.",
            ],
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "Go three levels deep. The last answer is your value prop.",
          },
        ],
      },
    },
    {
      type: "activity_so_what",
      id: "product-so-what",
      payload: {
        featurePrompt: "Enter a feature your product has (e.g. AI roleplay, analytics dashboard):",
        soWhatPrompts: [
          "So what does that mean for the buyer?",
          "So what happens if they don't have that?",
          "So what's the one outcome they care about?",
        ],
      },
    },
    {
      type: "read",
      id: "product-read-4",
      payload: {
        title: "Strong vs weak pitches",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "Weak pitches lead with features, vague claims, or a demo ask. Strong pitches lead with who it's for, what outcome they get, and why you're different — then invite a conversation.",
          },
          {
            type: "example_pair",
            bad: "We have AI, roleplay, and analytics — want a demo?",
            good: "We help sales leaders get new reps productive in half the time. Do you have 15 minutes to see if that's relevant for you?",
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "Lead with audience and outcome, not features. Then ask one question about them.",
          },
        ],
      },
    },
    {
      type: "activity_pitch_judge",
      id: "product-pitch-judge",
      payload: {
        pitches: [
          {
            text: "We help companies save time. Let me tell you how.",
            isStrong: false,
            feedback: "Too vague. No audience, no outcome.",
          },
          {
            text: "We help sales leaders get new reps productive faster. Do you have 15 minutes to see if that's relevant?",
            isStrong: true,
            feedback: "Clear outcome + permission ask.",
          },
          {
            text: "We have AI, roleplay, and analytics — want a demo?",
            isStrong: false,
            feedback: "Features first. Lead with outcome and who it's for.",
          },
          {
            text: "We help [role] get [one outcome]. We're different because [differentiator]. What's going on with [their area] for you right now?",
            isStrong: true,
            feedback: "Problem, outcome, differentiator, then one question about them.",
          },
        ],
      },
    },
    {
      type: "read",
      id: "product-read-5",
      payload: {
        title: "You've got the foundation",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "You now have the core: one clear message, how to handle 'we've looked at others,' the So What drill, and how to tell a strong pitch from a weak one.",
          },
          {
            type: "paragraph",
            content:
              "Use this before every call. One sentence on who you help and what they get. Then ask one question about them before you pitch.",
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "Lead with them. Then lead with your one line. Then listen.",
          },
        ],
      },
    },
    {
      type: "complete",
      id: "product-complete",
      payload: { message: "You've completed Understanding Product." },
    },
  ],
};

export const icpFlow: ModuleFlowConfig = {
  moduleId: "mod-icp",
  screens: [
    {
      type: "intro",
      id: "icp-intro",
      payload: {
        title: "Understanding ICP",
        subtitle: "Mission",
        body: "The best reps know the person behind the title. This module helps you read buying signals, match them to what they mean, and ask the right questions instead of pitchy, one-size-fits-all talk.",
        whatYoullDo: [
          "Read who you're selling to and what to notice",
          "Learn how to qualify the right fit",
          "Run the Qualification Funnel",
          "Read how to decode buying signals",
          "Connect signals to meanings in the Decoder",
          "Highlight signals in a LinkedIn profile",
          "Answer a quiz on timing and next moves",
        ],
      },
    },
    {
      type: "read",
      id: "icp-read-1",
      payload: {
        title: "Who you're selling to",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "The best reps know the person behind the title. Not just their role, but their goals, constraints, and what keeps them up at night.",
          },
          {
            type: "paragraph",
            content:
              "Use this to ask better questions and avoid pitchy, one-size-fits-all talk. Match your message to what they actually care about.",
          },
          {
            type: "steps",
            steps: [
              "Who are you talking to? (role, goals, constraints)",
              "What are their tendencies? (how they buy, who's involved)",
              "What are their worries and fears?",
              "What have they already tried or heard?",
            ],
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "Read the room. Lead with one question about them before you lead with your pitch.",
          },
        ],
      },
    },
    {
      type: "read",
      id: "icp-read-2",
      payload: {
        title: "Qualifying the right fit",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "Not every lead is a fit. Company size, tech stack, and team structure tell you whether they can actually buy and use what you sell.",
          },
          {
            type: "steps",
            steps: [
              "Company size: Can they afford you? Do they have the problem at scale?",
              "Tech stack: Are they modern enough to adopt? Or stuck in legacy?",
              "Team structure: Who owns the decision? Is there enablement or chaos?",
            ],
          },
          {
            type: "paragraph",
            content:
              "In the next activity you'll see prospects drop through a funnel. Tap Qualify or Disqualify based on whether they fit. Wrong calls cost pipeline.",
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "Qualify on fit first. Then spend time on the ones who can actually buy.",
          },
        ],
      },
    },
    {
      type: "activity_qualification_funnel",
      id: "icp-qualification-funnel",
      payload: {
        instruction: "Tap QUALIFY or DISQUALIFY for each prospect. Wrong calls cost pipeline score.",
        prospects: [
          {
            displayName: "Sarah Chen",
            companySize: "50–200 employees",
            techStack: "Salesforce, Outreach, Gong",
            teamStructure: "Centralized sales ops, 2 AEs",
            correctVerdict: "qualify",
          },
          {
            displayName: "Mike Torres",
            companySize: "5,000+ employees",
            techStack: "Legacy CRM, no sales tech",
            teamStructure: "Distributed, 50+ AEs, no enablement",
            correctVerdict: "disqualify",
          },
          {
            displayName: "Jamie Park",
            companySize: "200–500 employees",
            techStack: "HubSpot, Zoom, LinkedIn Sales Nav",
            teamStructure: "Dedicated enablement lead, rolling onboarding",
            correctVerdict: "qualify",
          },
        ],
      },
    },
    {
      type: "read",
      id: "icp-read-3",
      payload: {
        title: "Reading the signals",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "Prospects send signals in what they say and ask. 'I need to run this by my team' means multiple stakeholders. 'We tried something like this before' means past failure. Your job is to match the signal to what it really means.",
          },
          {
            type: "paragraph",
            content:
              "In the next activity you'll connect each signal to its meaning. Get it right and you'll know how to respond.",
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "Listen for the signal. Decode it. Then address the real concern, not the surface one.",
          },
        ],
      },
    },
    {
      type: "activity_signal_decoder",
      id: "icp-decoder",
      payload: {
        signals: [
          "Asks for case studies and ROI early",
          "Says 'I need to run this by my team'",
          "Mentions 'we've tried something like this before'",
          "Asks about implementation time or resources",
        ],
        meanings: [
          "Multiple stakeholders — not the only decision-maker",
          "Past failure or skepticism — explore what went wrong",
          "Evaluating feasibility — address how, not just what",
          "Analytical buyer — wants proof before trust",
        ],
        pairs: [
          [0, 3],
          [1, 0],
          [2, 1],
          [3, 2],
        ],
      },
    },
    {
      type: "read",
      id: "icp-read-4",
      payload: {
        title: "Signals in the wild: profiles and calls",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "LinkedIn profiles and discovery calls are full of signals. A headline like 'Building teams that close' plus 'Recently rolled out a new CRM; adoption uneven' tells you they care about enablement and have a pain point.",
          },
          {
            type: "paragraph",
            content:
              "In the next activity you'll highlight ICP signals in a LinkedIn profile. Spot the lines that reveal fit and intent — not the noise.",
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "One strong signal beats five vague ones. Look for concrete pain, timeline, or decision-making.",
          },
        ],
      },
    },
    {
      type: "activity_linkedin_autopsy",
      id: "icp-linkedin-autopsy",
      payload: {
        profileName: "Alex Rivera",
        profileHeadline: "VP Sales at Momentum Corp",
        instruction: "Highlight the ICP signals in this LinkedIn profile. Click a line to mark it.",
        profileSections: [
          { title: "Headline", content: "VP Sales at Momentum Corp. Building teams that close." },
          {
            title: "About",
            content:
              "20 years in B2B sales. Passionate about pipeline visibility and rep productivity.\nRecently rolled out a new CRM; adoption is uneven.\nLove hiking and coffee.",
          },
          {
            title: "Experience",
            content:
              "VP Sales, Momentum Corp — 3 years\nDirector of Sales, Prior Co — 5 years\nLooking for ways to improve pipeline visibility without another big implementation.",
          },
        ],
        signalIndices: [2, 6],
      },
    },
    {
      type: "read",
      id: "icp-read-5",
      payload: {
        title: "When to push and when to back off",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "When a prospect says they're 'just exploring' or 'not sure we'll do anything for 6 months,' it's easy to walk away or to push a demo. The best move is to probe: what would need to happen for them to know sooner?",
          },
          {
            type: "paragraph",
            content:
              "That question keeps the conversation open and uncovers real timeline and criteria. The next quiz checks you on it.",
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "Don't accept vague timing. Ask what would need to be true for a decision. Then listen.",
          },
        ],
      },
    },
    {
      type: "quiz",
      id: "icp-quiz-1",
      payload: {
        question: 'Your prospect says they\'re "just exploring" and "not sure we\'ll do anything for 6 months." What\'s the best next move?',
        options: [
          "I'll follow up in 6 months then.",
          "What would need to happen for you to know within the next few weeks whether this is worth moving on?",
          "We have a pilot that might change your mind.",
        ],
        correctIndex: 1,
        feedbackRight: "Asking what would need to be true keeps the conversation open.",
        feedbackWrong: "Walking away or pushing a pilot skips discovery. Probe for timeline and criteria.",
      },
    },
    {
      type: "quiz",
      id: "icp-quiz-2",
      payload: {
        question: "A prospect says they need to 'run this by their team.' What does that signal?",
        options: [
          "They're not interested.",
          "Multiple stakeholders — they're not the only decision-maker.",
          "They want a discount.",
        ],
        correctIndex: 1,
        feedbackRight: "Right. It's a signal to map stakeholders and understand the process.",
        feedbackWrong: "It usually means others are involved. Explore who and how they decide.",
      },
    },
    {
      type: "read",
      id: "icp-read-6",
      payload: {
        title: "You've got the ICP lens",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "You've practiced qualifying fit, decoding signals, and spotting them in profiles and calls. The best reps use this every conversation: who am I talking to, what are they really saying, and what would need to be true to move forward?",
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "Read the room. Decode the signal. Then ask one question that moves the deal.",
          },
        ],
      },
    },
    {
      type: "complete",
      id: "icp-complete",
      payload: { message: "You've completed Understanding ICP." },
    },
  ],
};

export const objectionsFlow: ModuleFlowConfig = {
  moduleId: "mod-objections",
  screens: [
    {
      type: "intro",
      id: "obj-intro",
      payload: {
        title: "Objection Handling",
        subtitle: "Mission",
        body: "Objections are normal. The goal isn't to win — it's to understand and reframe. You'll practice the right responses in a call simulator and learn to spot the line that kills the deal.",
        whatYoullDo: [
          "Read the acknowledge–clarify–reframe pattern",
          "Learn about the line that kills the deal",
          "Run the Call Kill Simulator",
          "Read how to spot the killer line",
          "Find it in an Objection Autopsy",
          "Read what to do after you find it",
        ],
      },
    },
    {
      type: "read",
      id: "obj-read-1",
      payload: {
        title: "Acknowledge, clarify, reframe",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "Price often means 'I don't see the value yet' or 'I need to get buy-in.' Timing often means 'I need a reason to act.' Don't argue — acknowledge first, then clarify, then reframe.",
          },
          {
            type: "paragraph",
            content:
              "Your job is to uncover the real objection so you can address it. One good question beats three features.",
          },
          {
            type: "example_pair",
            bad: "We're worth every penny. Our ROI is 3x.",
            good: "What would need to be true for this to fit your plan?",
          },
          {
            type: "steps",
            steps: [
              "Acknowledge: I hear you. / That makes sense.",
              "Clarify: What would need to be true? / What part are you unsure about?",
              "Reframe: So the main blocker is X — is that right?",
            ],
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "Acknowledge first, then clarify, then reframe. Never lead with features or ROI.",
          },
        ],
      },
    },
    {
      type: "read",
      id: "obj-read-2",
      payload: {
        title: "The line that kills the deal",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "In every conversation there's often one line that, if left alone, kills the deal. It's usually vague: 'We're not sure we have budget' or 'I need to think about it.'",
          },
          {
            type: "paragraph",
            content:
              "Your job isn't to agree or walk away. It's to clarify. What would need to be true? What part do they need to think about? The next activity is a call simulator: choose the reply that uncovers the real objection.",
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "The killer line is the one you didn't clarify. Find it and address it.",
          },
        ],
      },
    },
    {
      type: "activity_call_kill",
      id: "obj-call-kill",
      payload: {
        successMessage: "Meeting booked. You uncovered the real objection and reframed.",
        steps: [
          {
            prospectMessage: "This is more than we planned to spend.",
            choices: [
              "We have a payment plan.",
              "What would need to be true for this to fit your plan?",
              "Our ROI is 3x in the first year.",
            ],
            correctIndex: 1,
            wrongMessage: "Leading with payment or ROI can feel defensive. Ask first.",
          },
          {
            prospectMessage: "I need to think about it.",
            choices: [
              "No problem — I'll send some info and follow up next week.",
              "What part would you want to think about?",
              "Our trial is 14 days so you can try before committing.",
            ],
            correctIndex: 1,
            wrongMessage: "Probing uncovers the real objection instead of leaving it vague.",
          },
        ],
      },
    },
    {
      type: "read",
      id: "obj-read-3",
      payload: {
        title: "Spotting the killer line",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "In a real transcript, the killer line is the objection that gets dropped in and never properly clarified. It might be budget, timing, or 'I need to check with my boss.'",
          },
          {
            type: "paragraph",
            content:
              "In the next activity you'll read a short transcript and identify which line would kill the deal if the rep had let it slide. Look for the vague one that hides the real blocker.",
          },
          {
            type: "steps",
            steps: [
              "Find the objection that sounds final but is actually vague.",
              "Notice whether the rep clarified it or moved on.",
              "The killer line is the one that needed one more question.",
            ],
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "If they say budget, ask what would need to be true. If they say timing, ask what would need to happen. Never leave the killer line unaddressed.",
          },
        ],
      },
    },
    {
      type: "activity_objection_autopsy",
      id: "obj-autopsy",
      payload: {
        transcript: [
          "Prospect: We've looked at a few options.",
          "Rep: Which ones? What's been missing so far?",
          "Prospect: Honestly, we're not sure we have budget this quarter.",
          "Rep: I hear you. What would need to be true for this to fit your plan?",
          "Prospect: I'd need to get my boss to sign off. She cares about implementation time.",
          "Rep: So the main blocker is approval and implementation concern — is that right?",
        ],
        killerLineIndex: 2,
        verdict: {
          finding:
            "The prospect says &quot;Honestly, we're not sure we have budget this quarter.&quot; That's a vague budget objection — the kind of line that makes many reps give up and leave. Here, the deal &quot;dies&quot; if the rep walks away instead of clarifying.",
          fix:
            "&quot;I hear you. What would need to be true for this to fit your plan?&quot; — This reframes the objection and uncovers the real blocker (e.g. approval, timing). The rep in this transcript did the right thing.",
        },
      },
    },
    {
      type: "read",
      id: "obj-read-4",
      payload: {
        title: "What to do after you find it",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content:
              "Once you've spotted the killer line, your move is always the same: acknowledge, then clarify, then reframe. 'I hear you. What would need to be true for this to fit your plan?'",
          },
          {
            type: "paragraph",
            content:
              "You're not arguing. You're uncovering. The real objection might be approval, implementation, or a past failure. One good question gets you there.",
          },
          {
            type: "rule",
            ruleLabel: "Rule",
            content: "Find the killer line. Clarify it. Reframe it. Then you can actually help.",
          },
        ],
      },
    },
    {
      type: "complete",
      id: "obj-complete",
      payload: { message: "You've completed Objection Handling." },
    },
  ],
};

const flowsByModuleId: Record<string, ModuleFlowConfig> = {
  "mod-product": productFlow,
  "mod-icp": icpFlow,
  "mod-objections": objectionsFlow,
};

export function getFlowForModule(moduleId: string): ModuleFlowConfig | null {
  return flowsByModuleId[moduleId] ?? null;
}

export const SCREEN_FLOW_MODULE_IDS = ["mod-product", "mod-icp", "mod-objections"] as const;

export function isScreenFlowModule(moduleId: string): boolean {
  return SCREEN_FLOW_MODULE_IDS.includes(moduleId as (typeof SCREEN_FLOW_MODULE_IDS)[number]);
}
