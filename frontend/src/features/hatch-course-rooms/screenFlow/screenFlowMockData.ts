/**
 * Mock screen flows for Product, ICP, Objections modules (course room demo only).
 */

import type {
  ArenaMentorScreen,
  BridgeBuilderScreen,
  DressingRoomScreen,
  IcebergDigScreen,
  JukeboxTrack,
  ModuleFlowConfig,
  NoteIcpVerifyScreen,
  NotePersonalityAdaptScreen,
  PersonalityJukeboxScreen,
  PushOrPauseScreen,
  SituationBriefProfile,
  WireTapScreen,
} from "./screenFlowTypes";

// ---------------------------------------------------------------------------
// Prototype / game-activity mock payloads (mod-prototype-ui-blocks)
// ---------------------------------------------------------------------------

export const mockPersonalityJukeboxTracks: JukeboxTrack[] = [
  { id: "driver", name: "Direct Drive", vibe: "Fast tempo, no fluff — cut to the outcome.", personalityType: "driver" },
  { id: "expressive", name: "Spotlight FM", vibe: "Big energy, stories, paint the picture.", personalityType: "expressive" },
  { id: "analytical", name: "Precision Mode", vibe: "Quiet, evidence-first, respect the details.", personalityType: "analytical" },
  { id: "amiable", name: "Steady Groove", vibe: "Warm, patient, make it safe to say maybe.", personalityType: "amiable" },
];

export const mockPersonalityJukeboxPayload: PersonalityJukeboxScreen["payload"] = {
  rounds: [
    {
      scenario:
        "“Send me a one-pager with ROI math and three customer refs. I’ll read it tonight — no call until I’ve seen data.”",
      tracks: mockPersonalityJukeboxTracks,
      correctTrackId: "analytical",
      feedback:
        "They’re asking for proof artifacts before rapport — classic analytical energy. Match with Precision Mode: structured, evidence-led, no hype track.",
    },
    {
      scenario:
        "“Whoa, slow down — I don’t even know if we have a problem yet. Tell me why I should care in plain English.”",
      tracks: mockPersonalityJukeboxTracks,
      correctTrackId: "expressive",
      feedback:
        "They want meaning and narrative before mechanics — expressive buyers need the emotional hook. Spotlight FM: story, vision, then substance.",
    },
    {
      scenario: "“I’ve got four minutes. What do you want from this conversation and what happens next?”",
      tracks: mockPersonalityJukeboxTracks,
      correctTrackId: "driver",
      feedback:
        "Time-boxed, outcome-obsessed — driver energy. Direct Drive matches: headline value, clear ask, zero meandering.",
    },
  ],
};

export const mockIcebergDigPayload: IcebergDigScreen["payload"] = {
  initialSurface: "“We’re just exploring options — no rush on budget this quarter.”",
  rounds: [
    {
      probes: [
        { letter: "A", text: "Let me show you our three pricing tiers and a ROI calculator.", correct: false },
        { letter: "B", text: "What would need to be true for ‘exploring’ to turn into a decision timeline?", correct: true },
        { letter: "C", text: "How many employees are in your sales org?", correct: false },
      ],
      revealedLayerText: "They’re protecting themselves from being sold — but something still has to be true for them to move.",
      nextSurfaceText: "“Exploring” really means we’re not sure who owns this internally yet.",
    },
    {
      probes: [
        { letter: "A", text: "Who else cares about this outcome besides you, and what do they need to see?", correct: true },
        { letter: "B", text: "I can send a deck tonight — what’s your email?", correct: false },
        { letter: "C", text: "Are you on Salesforce or HubSpot?", correct: false },
      ],
      revealedLayerText: "Stakeholder fog: they’re buying time because the committee isn’t aligned.",
      nextSurfaceText: "Honestly? If we don’t fix forecast hygiene before Q3 board prep, I’m the one in the hot seat.",
    },
    {
      probes: [
        { letter: "A", text: "What happens to your credibility if the board sees the same miss again?", correct: true },
        { letter: "B", text: "We integrate with 200 tools — want the list?", correct: false },
        { letter: "C", text: "What’s your current ARR band?", correct: false },
      ],
      revealedLayerText: "Core fear: personal risk and reputation — not ‘software curiosity.’",
      nextSurfaceText: "“We’re just exploring” was never the truth — fear of another miss was.",
    },
  ],
};

export const mockPushOrPausePayload: PushOrPauseScreen["payload"] = {
  scenarios: [
    {
      tension: "medium",
      situation:
        "Prospect says: “This week is insane — can we pick this up next month?” They’re not angry, just overloaded.",
      correct: "pause",
      feedback:
        "Medium tension + capacity signal → pause respects their world. Pushing for ‘this week’ trains them to ghost. Book a real time or get a crisp async ask.",
    },
    {
      tension: "low",
      situation:
        "They volunteered: “We’re actually trying to fix pipeline hygiene before Q2 board.” Tone is curious, not defensive.",
      correct: "push",
      feedback:
        "Low tension and they named a deadline — safe to push into consequence and criteria. Momentum is a gift; don’t over-pause.",
    },
    {
      tension: "high",
      situation:
        "They snap: “Stop. I’m not buying another tool this quarter.” Voice is sharp; you’ve only had one discovery.",
      correct: "pause",
      feedback:
        "High heat isn’t a logic problem yet. Pause, validate, and earn another touch. Pushing deeper here sounds like disrespect.",
    },
    {
      tension: "critical",
      situation:
        "CFO joins late and says: “If you can’t show me payback in 10 minutes, we’re done.” Clock is real; they’re still in the room.",
      correct: "push",
      feedback:
        "Critical tension with explicit permission to prove value — push cleanly: one metric, one story, one next step. Pausing wastes the window.",
    },
    {
      tension: "low",
      situation:
        "Champion texts: “Loved the idea — loop in my boss when you can.” No urgency language, but positive.",
      correct: "pause",
      feedback:
        "Positive ≠ timing. Pause to co-design the stakeholder map. Blind pushing for a meeting with the boss without prep burns social capital.",
    },
    {
      tension: "medium",
      situation: "They ask: “What happens if we don’t solve this before the SKO?” That’s a self-generated deadline.",
      correct: "push",
      feedback:
        "They surfaced consequence — push with one follow-up that quantifies pain, then anchor a specific next step. Don’t let that hook float away.",
    },
  ],
};

export const mockWireTapPayload: WireTapScreen["payload"] = {
  prospectName: "Riley Park",
  prospectRole: "Director, Revenue Operations · Northwind",
  signalBrief:
    "Tap when you hear real buying momentum (pain, urgency, stakeholder motion) or red flags (price fishing, vague stall).",
  totalDuration: 30,
  lines: [
    { speaker: "rep", text: "Thanks for taking this — I'll keep it tight.", t: 0 },
    { speaker: "prospect", text: "Sure, I've got maybe fifteen minutes.", t: 2 },
    { speaker: "rep", text: "Great. What prompted you to take the call?", t: 4 },
    { speaker: "prospect", text: "Honestly we're drowning in spreadsheets before every forecast call.", t: 6, showSignalPulse: true },
    { speaker: "rep", text: "Got it. How are you handling roll-ups today?", t: 9 },
    { speaker: "prospect", text: "Mostly manual — RevOps pulls from four systems. It's fragile.", t: 11, showSignalPulse: true },
    { speaker: "rep", text: "Have you looked at vendors before?", t: 14 },
    { speaker: "prospect", text: "We piloted something last year; adoption died after month two.", t: 16 },
    {
      speaker: "prospect",
      text: "If you could show me one customer like us who cut prep time in half, I'd want to loop my VP.",
      t: 19,
      showSignalPulse: true,
    },
    { speaker: "rep", text: "Makes sense. What would you need to see in a first pass?", t: 22 },
    { speaker: "prospect", text: "A short walkthrough — no generic deck. And pricing ballpark.", t: 24, showSignalPulse: true },
    { speaker: "rep", text: "I can do that. Does Thursday morning work?", t: 26 },
    { speaker: "prospect", text: "Thursday works — send an invite.", t: 28 },
  ],
  signals: [
    { id: "s1", t: 6, label: "Pain / workload signal" },
    { id: "s2", t: 11, label: "Process fragility + tech stack hint" },
    { id: "s3", t: 19, label: "Buying signal: wants proof + stakeholder pull-in" },
    { id: "s4", t: 24, label: "Red flag: asks for ballpark without value frame" },
  ],
};

/** ±seconds for wire-tap hit windows (scoring lives in ActivityWireTap). */
export const mockWireTapSignalWindowSec = 3;

export const mockBridgeBuilderPayload: BridgeBuilderScreen["payload"] = {
  scenario:
    "After a solid discovery call you emailed a tailored case study. It has been three business days with no reply.",
  prospectName: "Morgan Ellis",
  lastTouchSummary:
    "They confirmed pain around forecast prep, asked for a customer story in their vertical, and you sent the PDF they requested.",
  bridgeOptions: [
    "Picking up from our call — you asked for a story in healthcare SaaS; the case study I sent has the three metrics we discussed.",
    "Just following up on my last email to see if you had a chance to review.",
    "Checking in — wanted to circle back on the materials.",
    "Looping back per my note — touch base when you have a sec?",
  ],
  reasonOptions: [
    "I'm reaching out now because your SKO timeline came up on the call — if prep is still manual, that window matters.",
    "I wanted to ping you randomly this week with no specific trigger.",
    "No particular reason — staying on your radar.",
    "Thought I'd check whether you got my email.",
  ],
  nextStepOptions: [
    "If you’re open to it, a 15-minute walkthrough of how they cut prep time would make this concrete — does Thursday 10am work?",
    "Let me know if you need anything.",
    "Happy to send more info whenever.",
    "I'll wait to hear from you.",
  ],
  jargonTriggers: [
    "just following up",
    "checking in",
    "touch base",
    "circle back",
    "loop back",
  ],
  correctBridgeIds: [0],
  correctReasonIds: [0],
  correctNextStepIds: [0],
};

export const mockNoteIcpVerifyPayload: NoteIcpVerifyScreen["payload"] = {
  promptText:
    "Before you qualify the next prospects, lock in how your org defines fit — in your own words.",
  fields: [
    {
      label: "Ideal customer type",
      placeholder: "e.g. RevOps leaders at 200–800 employee B2B SaaS",
    },
    {
      label: "Problem you solve",
      placeholder: "e.g. Cut forecast prep from days to one honest view",
    },
    {
      label: "Who you serve",
      placeholder: "e.g. Teams stuck in spreadsheet roll-ups before board prep",
    },
  ],
};

export const mockNotePersonalityAdaptPayload: NotePersonalityAdaptScreen["payload"] = {
  promptText: "Who is this prospect most like right now? Pick one — you’ll adapt your objection response to match.",
  personalityTypes: ["Driver", "Expressive", "Analytical", "Amiable"],
};

export const mockDressingRoomPayload: DressingRoomScreen["payload"] = {
  rounds: [
    {
      personality: "expressive",
      prospectName: "Jordan Lee",
      role: "VP Marketing · Lumen Apps",
      cues: [
        "Opened the call with: “I need this to feel exciting for my team.”",
        "Email subject line: “Big idea — 10 min?”",
        "LinkedIn banner: launch campaign imagery; posts are story-led.",
      ],
      correctItemIds: ["vision", "open_story", "validate"],
    },
    {
      personality: "driver",
      prospectName: "Sam Ortiz",
      role: "COO · Ridge Freight",
      cues: [
        "“Bottom line in the first two minutes or we’re done.”",
        "Calendar invite titled only: NW / ROI",
        "No greeting in email — bullet asks only.",
      ],
      correctItemIds: ["lead_data", "give_control", "match_pace"],
    },
    {
      personality: "analytical",
      prospectName: "Dr. Priya Nair",
      role: "Head of BizOps · Helix Bio",
      cues: [
        "Requested your methodology appendix before the demo.",
        "Asked for definitions of every metric you cited.",
        "“I’ll need to read this asynchronously — no surprises in the room.”",
      ],
      correctItemIds: ["lead_data", "time", "ask_pitch"],
    },
    {
      personality: "amiable",
      prospectName: "Morgan Ellis",
      role: "Director CS · Harbor Health",
      cues: [
        "Started with five minutes of genuine small talk about your shared nonprofit.",
        "“I want to make sure no one on my team feels steamrolled.”",
        "CC’d two peers without being asked.",
      ],
      correctItemIds: ["rapport", "validate", "team"],
    },
  ],
};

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
              "Not every lead is a fit. Look at the person: what they’re trying to fix, how they decide, and what’s at stake for them — not just org charts or headcount.",
          },
          {
            type: "steps",
            steps: [
              "Pain / goal: Is there a real problem they care about, or only vague interest?",
              "Style signal: Do their words show urgency, caution, consensus, or proof-seeking?",
              "Personal stake: Who feels the pain — and who would look bad if this fails?",
            ],
          },
          {
            type: "paragraph",
            content:
              "In the next activity, prospects drop through the funnel. Tap Qualify or Disqualify from those human signals. Wrong calls cost pipeline score.",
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
        instruction:
          "QUALIFY or DISQUALIFY from the person: what they need, how they decide, and what’s on the line for them — not from company size, headcount, or tech stack alone. Wrong calls cost pipeline score.",
        prospects: [
          {
            displayName: "Sarah Chen",
            painOrGoal: "Needs to cut ramp time — reps forget pitch after week two",
            styleCue: "Asks for examples, wants a pilot before any big rollout",
            personalStake: "Owns enablement; her review ties to rep quota attainment",
            correctVerdict: "qualify",
          },
          {
            displayName: "Mike Torres",
            painOrGoal: "Says timing is bad — no clear pain behind the meeting",
            styleCue: "Deflects with budget jokes; won’t name a decision process",
            personalStake: "Happy with status quo; exploring “to be polite”",
            correctVerdict: "disqualify",
          },
          {
            displayName: "Jamie Park",
            painOrGoal: "Pipeline patchy after two enterprise losses — wants consistency",
            styleCue: "Brings rev ops colleague; asks how you’d measure success",
            personalStake: "VP Sales; board asking for forecast accuracy",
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

const arenaStages = [
  { id: "opening", title: "Your pitch", debrief: "Sharp hook tied to their world. Next time, name one outcome hypothesis before your first question." },
  { id: "discovery", title: "Discovery", debrief: 'Good use of "What happens if you don\'t solve this?" — that drives emotional buy-in. Keep summarizing back before you propose.' },
  { id: "objections", title: "Objection handling", debrief: 'Acknowledge → clarify → reframe → path forward. You stayed curious instead of defending.' },
  { id: "closing", title: "Closing", debrief: "Clear next step with owner and date. Well done. Keep the pain summary in their words." },
  { id: "full", title: "Final conversation", debrief: "Full run: you connected discovery to the close and handled pushback without collapsing." },
];

const arenaMentorPayloads: ArenaMentorScreen["payload"][] = [
  {
    stageTitle: "Your pitch",
    prospectName: "Marcus Webb",
    prospectRole: "VP Sales",
    prospectCompany: "TechFlow",
    transcript: [
      { id: 1, speaker: "you" as const, text: "Hey Marcus — why do good reps with great products still lose in the first minute?", annotation: { type: "win" as const, text: "Perfect opener. Challenge without pitching." } },
      { id: 2, speaker: "prospect" as const, text: "Ha — yeah, that's exactly where it breaks for us." },
      { id: 3, speaker: "you" as const, text: "Can I send you some details?", annotation: { type: "miss" as const, text: "❌ Soft close. Say 'Does Thursday at 2 work?' not 'Can I send details?'" } },
    ],
    coachOpener:
      "RESULT: Needs work · Score 68/100\nStage: Your pitch\n\nWHAT WORKED:\n• Challenge-style hook landed — he engaged immediately.\n• You sounded human, not scripted.\n\nSHARPEN NEXT:\n• You offered 'send details' instead of a calendar choice.\n• Tie the hook to one outcome he cares about before you ask for time.\n\nFOCUS NEXT ATTEMPT: End with two specific times — not 'can I send something.'",
    mentorFollowUpPrompt:
      "Anything else you want to unpack about this opener? Ask below, or tap I'm good — ready to continue and use Continue when you're done.",
    quickQuestions: ["I'm good — ready to continue", "How should I have asked for time?", "What do I fix next round?"],
    coachResponses: {
      "How should I have closed?": "Right when he agreed — stop. Say: 'I have Thursday at 2 or Friday morning — which works?' He was warm.",
    },
    isLastStage: false,
  },
  {
    stageTitle: "Discovery",
    prospectName: "Marcus Webb",
    prospectRole: "VP Sales",
    prospectCompany: "TechFlow",
    transcript: [
      { id: 1, speaker: "you" as const, text: "What happens if you don't fix pipeline by Q2?", annotation: { type: "win" as const, text: "Good consequence question." } },
      { id: 2, speaker: "prospect" as const, text: "We're having a different conversation. Not one I want." },
      { id: 3, speaker: "you" as const, text: "So the stakes are real. What would need to be true for this to fit your plan?", annotation: { type: "win" as const, text: "Reframe to uncover the real blocker." } },
    ],
    coachOpener:
      "RESULT: Passed · Score 81/100\nStage: Discovery\n\nWHAT WORKED:\n• Consequence question hit — he named real stakes.\n• You reframed instead of pitching early.\n\nSHARPEN NEXT:\n• Label what you heard in their words one more time before you transition.\n\nNext up: Objection handling — same prospect, new scenario.",
    mentorFollowUpPrompt: "Want to dig into any discovery moment? Otherwise continue when ready.",
    quickQuestions: ["I'm good — ready to continue", "What did I do well?", "How do I keep momentum?"],
    coachResponses: {
      "What did I do well?": "You asked about consequence and didn't pitch too early. That's the right order.",
    },
    isLastStage: false,
  },
  {
    stageTitle: "Objection handling",
    prospectName: "Marcus Webb",
    prospectRole: "VP Sales",
    prospectCompany: "TechFlow",
    transcript: [
      { id: 1, speaker: "prospect" as const, text: "We've looked at a few options already." },
      { id: 2, speaker: "you" as const, text: "Which ones? What's been missing so far?", annotation: { type: "win" as const, text: "Clarifying before defending." } },
      { id: 3, speaker: "you" as const, text: "I hear you. What would need to be true for this to fit your plan?", annotation: { type: "win" as const, text: "Reframe uncovers the real blocker." } },
    ],
    coachOpener:
      "RESULT: Passed · Score 79/100\nStage: Objection handling\n\nWHAT WORKED:\n• Clarified before defending — good.\n• Reframe question uncovered the real blocker.\n\nSHARPEN NEXT:\n• Bridge to a concrete next step (proof, pilot, stakeholder) in one sentence.\n\nNext up: Closing.",
    mentorFollowUpPrompt: "Questions on how you handled pushback? Or continue when you're set.",
    quickQuestions: ["I'm good — ready to continue", "How do I handle 'send something'?", "When do I push for a meeting?"],
    coachResponses: {
      "How do I handle 'send something'?": "Never end on 'I'll send something.' Get a time or a no. Offer two specific times.",
    },
    isLastStage: false,
  },
  {
    stageTitle: "Closing",
    prospectName: "Marcus Webb",
    prospectRole: "VP Sales",
    prospectCompany: "TechFlow",
    transcript: [
      { id: 1, speaker: "you" as const, text: "So the pain is real — pipeline by Q2. What if we had Thursday 2pm or Friday 9am?", annotation: { type: "win" as const, text: "Pain + clear next step." } },
      { id: 2, speaker: "prospect" as const, text: "Thursday 2pm works." },
      { id: 3, speaker: "you" as const, text: "Thursday at 2 — you're in. I'll send the invite. Good talking.", annotation: { type: "win" as const, text: "Owner and date. Clean close." } },
    ],
    coachOpener:
      "RESULT: Passed · Score 86/100\nStage: Closing\n\nWHAT WORKED:\n• Pain recap in their words.\n• Two-option time ask — clean.\n\nSHARPEN NEXT:\n• Confirm who owns the follow-up on their side.\n\nNext up: Final conversation — full run in one call.",
    mentorFollowUpPrompt: "Anything about the close you want to revisit? Then continue to the capstone call.",
    quickQuestions: ["I'm good — ready to continue", "What made that close work?", "How do I do this under pressure?"],
    coachResponses: {
      "What made that close work?": "You resurfaced the pain, attached the solution, and asked for one clear next step. No wiggle room.",
    },
    isLastStage: false,
  },
  {
    stageTitle: "Final conversation",
    prospectName: "Marcus Webb",
    prospectRole: "VP Sales",
    prospectCompany: "TechFlow",
    transcript: [
      {
        id: 1,
        speaker: "you" as const,
        text: "You said pipeline by Q2 is non-negotiable — walk me through what breaks today.",
        annotation: { type: "win" as const, text: "Connected discovery to their stated urgency." },
      },
      {
        id: 2,
        speaker: "prospect" as const,
        text: "Manual rollups — we're flying blind every Monday.",
      },
      {
        id: 3,
        speaker: "you" as const,
        text: "If we cut prep in half, what has to be true on your side?",
        annotation: { type: "win" as const, text: "Solution framing + qualification." },
      },
    ],
    coachOpener:
      "RESULT: Passed · Score 84/100\nStage: Final conversation\n\nWHAT WORKED:\n• Full arc: hook → pain → objection path → commitment.\n• You stayed in their language end to end.\n\nSHARPEN NEXT:\n• Name the economic buyer earlier in long calls.\n\nYou've completed the Conversation Arena — outstanding.",
    mentorFollowUpPrompt:
      "Last chance to ask anything about this run. When you're done, use Continue to finish the module.",
    quickQuestions: ["I'm good — ready to continue", "What would you tighten on a real deal?", "How do I prep for the next prospect?"],
    coachResponses: {},
    isLastStage: true,
  },
];

const arenaProspectProfile: SituationBriefProfile = {
  url: "linkedin.com/in/marcus-webb-vpsales",
  companyBanner: "TechFlow Inc.",
  name: "Marcus Webb",
  headline: "VP Sales at TechFlow · Mid-market SaaS",
  location: "San Francisco Bay Area",
  connections: "500+",
  about:
    "Why do good reps with great products still lose in the first minute of a call? I help teams fix the opener so the rest of the conversation actually lands.",
  post1:
    "Spent the last two days listening to 40 cold call recordings. Same opener problems every time: feature dump, no hook, no permission. The first 30 seconds decide the call.",
  post2:
    "Two quarters of missing number is two too many. If we don't fix pipeline by Q2, we're having a different conversation.",
  experience: [
    { role: "VP Sales", company: "TechFlow Inc.", period: "2021 – Present" },
    { role: "Director of Sales", company: "ScaleRight", period: "2017 – 2021" },
  ],
  stressLevel: 68,
  windowSeconds: 28,
  intelPills: [
    { emoji: "📅", label: "30s window" },
    { emoji: "🎯", label: "Opener focus" },
    { emoji: "🔥", label: "Pipeline pressure" },
    { emoji: "⚡", label: "Q2 at risk" },
  ],
};

export const arenaFlow: ModuleFlowConfig = {
  moduleId: "mod-perfect-process-arena",
  screens: [
    {
      type: "arena_intro",
      id: "arena-intro",
      payload: {
        title: "Conversation Arena",
        body: "Five skill stages — your pitch, discovery, objection handling, closing — then one final full conversation. After each call, your mentor leads with structured feedback; ask follow-ups if you want, then continue.",
        stages: [
          { title: "Your pitch", desc: "Hook, outcome, permission — no feature dump." },
          { title: "Discovery", desc: "Pain, consequence, how they buy." },
          { title: "Objection handling", desc: "Reframe and bridge to a concrete path." },
          { title: "Closing", desc: "Tie to pain, lock next step with owner and time." },
          { title: "Final conversation", desc: "All skills in one continuous call." },
        ],
        footer: "Brief → call → debrief. Unlimited retries per stage until you pass.",
      },
    },
    ...arenaStages.flatMap((stage, i) => [
      {
        type: "situation_brief" as const,
        id: `arena-situation-${stage.id}`,
        payload: { stageTitle: stage.title, stageIndex: i, profile: arenaProspectProfile },
      },
      {
        type: "arena_call" as const,
        id: `arena-call-${stage.id}`,
        payload: {
          stageTitle: stage.title,
          prospectName: arenaProspectProfile.name,
          prospectSubtitle: arenaProspectProfile.headline,
        },
      },
      {
        type: "arena_mentor" as const,
        id: `arena-mentor-${stage.id}`,
        payload: {
          ...arenaMentorPayloads[i],
          isLastStage: i === arenaStages.length - 1,
          passed: true,
        },
      },
    ]),
    {
      type: "complete",
      id: "arena-complete",
      payload: {
        title: "Conversation Arena complete",
        message: "You cleared every stage, including the final full conversation.",
        ctaLabel: "Back to map",
        accentColor: "green",
      },
    },
  ],
};

/** One screen per new block type — mock-only module for UI review (see mockData course module). */
export const prototypeBlocksFlow: ModuleFlowConfig = {
  moduleId: "mod-prototype-ui-blocks",
  screens: [
    {
      type: "intro",
      id: "proto-intro",
      payload: {
        title: "Game-like activities (prototype)",
        body: "Preview five interactive Hatch activities with mock data. Use Continue in the footer and in-screen buttons to move through each block.",
        whatYoullDo: [
          "Personality Jukebox — match vibe to a track",
          "Iceberg Dig — probe below the surface",
          "Push or Pause — rapid judgment calls",
          "Wire Tap — tap signals on a live transcript",
          "Dressing Room — build a 3-piece approach per buyer",
        ],
      },
    },
    { type: "activity_personality_jukebox", id: "proto-jukebox", payload: mockPersonalityJukeboxPayload },
    { type: "activity_iceberg_dig", id: "proto-iceberg", payload: mockIcebergDigPayload },
    { type: "activity_push_or_pause", id: "proto-push-pause", payload: mockPushOrPausePayload },
    { type: "activity_wire_tap", id: "proto-wire", payload: mockWireTapPayload },
    { type: "activity_dressing_room", id: "proto-dressing", payload: mockDressingRoomPayload },
    {
      type: "complete",
      id: "proto-complete",
      payload: { message: "Prototype blocks tour complete.", title: "Done", accentColor: "green" },
    },
  ],
};

const flowsByModuleId: Record<string, ModuleFlowConfig> = {
  "mod-product": productFlow,
  "mod-icp": icpFlow,
  "mod-objections": objectionsFlow,
  "mod-perfect-process-arena": arenaFlow,
  "mod-prototype-ui-blocks": prototypeBlocksFlow,
};

export function getFlowForModule(moduleId: string): ModuleFlowConfig | null {
  return flowsByModuleId[moduleId] ?? null;
}

export const SCREEN_FLOW_MODULE_IDS = [
  "mod-product",
  "mod-icp",
  "mod-objections",
  "mod-perfect-process-arena",
  "mod-prototype-ui-blocks",
] as const;

export function isScreenFlowModule(moduleId: string): boolean {
  return SCREEN_FLOW_MODULE_IDS.includes(moduleId as (typeof SCREEN_FLOW_MODULE_IDS)[number]);
}
