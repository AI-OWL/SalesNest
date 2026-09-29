/**
 * Mock-only flow for /library/lesson-ui-test — one screen per block type for UI review.
 * Uses the same ScreenFlowRenderer + LessonShell + ActionBar as the sales-rep learner path.
 */

import type { IcpPersonalityProfilePayload, ModuleFlowConfig } from "./screenFlowTypes";
import {
  arenaMentorPayloads,
  arenaProspectProfile,
  mockConversationMixPayload,
  mockIcebergDigPayload,
  mockNoteIcpVerifyPayload,
  mockNotePersonalityAdaptPayload,
  mockPersonalityJukeboxPayload,
  mockPushOrPausePayload,
  mockWireTapPayload,
} from "./screenFlowMockData";

export const LESSON_UI_TEST_MODULE_ID = "mod-lesson-ui-test";

const mockThreeColumns = [
  {
    heading: "Column one",
    introduceLabel: "Introduce",
    introduceItems: ["First point about this topic", "Second supporting detail"],
    explainLabel: "Explain",
    explainItems: ["How it works in practice", "What reps should remember"],
    focusLabel: "Focus",
    focusItems: ["One clear takeaway", "Action for the next call"],
  },
  {
    heading: "Column two",
    body: "Standalone body copy when a column uses prose instead of bullet lists.",
  },
  {
    heading: "Column three",
    introduceLabel: "Key ideas",
    introduceItems: ["Outcome the buyer cares about", "Proof or credibility signal"],
  },
];

const mockExampleCards = [
  {
    topic: "Opening pitch",
    prospectQuestion: "So what does your company actually do?",
    goodResponse: "We help RevOps leaders cut forecast prep from days to one honest view.",
    goodWhyItems: ["Names a role", "States a concrete outcome"],
    badResponse: "We have AI, analytics, and integrations — want a demo?",
    badWhyItems: ["Feature dump", "No permission ask"],
  },
];

const mockMissionSections = {
  title: "[UI Test] Mission & values layout",
  lessonLabel: "Lesson 2",
  learningContentHeading: "Learning content",
  learningContentItems: [
    "Mission: help reps sound confident on day one",
    "Values: clarity, curiosity, respect for the buyer's time",
  ],
  sections: [
    {
      heading: "Standards",
      items: ["One clear message per call", "Explore before you pitch"],
    },
    {
      heading: "Customer experience",
      body: "Every interaction should feel like a conversation, not a brochure.",
    },
  ],
};

function mockPersonalityProfile(
  title: string,
  ordinalLabel: string,
): IcpPersonalityProfilePayload {
  return {
    title,
    lessonLabel: "Lesson 4",
    ordinalLabel,
    traits: ["Direct", "Time-boxed", "Outcome-focused"],
    oftenPrioritizes: ["Speed to decision", "Clear ROI", "Minimal fluff"],
    whatThisSoundsLike: [
      "“Bottom line — what changes for us?”",
      "“I've got five minutes.”",
    ],
    communicationTips: [
      "Lead with the outcome hypothesis",
      "Offer two concrete next steps",
    ],
  };
}

/** Full catalog of block types with mock payloads — for UI testing only. */
export const lessonUiTestFlow: ModuleFlowConfig = {
  moduleId: LESSON_UI_TEST_MODULE_ID,
  screens: [
    {
      type: "intro",
      id: "test-intro",
      payload: {
        title: "Lesson block UI test",
        body: "Walk through every Hatch lesson block type with mock data. Use Skip in the footer to move on without finishing activities — same shell as the sales rep course experience.",
        whatYoullDo: [
          "Read blocks (standard + Company Information layouts)",
          "Quizzes, notes, and interactive activities",
          "Arena stages and module assessment screens",
        ],
      },
    },
    {
      type: "read",
      id: "test-read",
      payload: {
        title: "[UI Test] Standard read",
        label: "Read",
        blocks: [
          { type: "paragraph", content: "Basic read card with paragraph, steps, rule, and example pair." },
          {
            type: "steps",
            steps: ["Step one — who you help", "Step two — what they get", "Step three — why you"],
          },
          { type: "rule", ruleLabel: "Rule", content: "Lead with the buyer, not the product." },
          {
            type: "example_pair",
            good: "We help sales leaders shorten ramp by half.",
            bad: "We do AI roleplay and analytics.",
          },
        ],
      },
    },
    {
      type: "read_personality_types",
      id: "test-read-personality-types",
      payload: {
        title: "[UI Test] Personality types read",
        label: "Read",
        blocks: [
          {
            type: "paragraph",
            content: "Adapt to how someone processes trust — not just what they say.",
          },
          {
            type: "steps",
            steps: [
              "Driver: time-boxed, outcome bullets.",
              "Expressive: story before mechanics.",
              "Analytical: proof and definitions.",
              "Amiable: safety and inclusion first.",
            ],
          },
        ],
      },
    },
    {
      type: "read_company_who_we_are",
      id: "test-read-company-who-we-are",
      payload: { title: "[UI Test] Who we are (3 column)", columns: mockThreeColumns },
    },
    {
      type: "read_company_examples",
      id: "test-read-company-examples",
      payload: { title: "[UI Test] Company examples", cards: mockExampleCards },
    },
    {
      type: "read_company_mission_values",
      id: "test-read-company-mission-values",
      payload: mockMissionSections,
    },
    {
      type: "read_role_understanding",
      id: "test-read-role-understanding",
      payload: { title: "[UI Test] Role understanding", columns: mockThreeColumns },
    },
    {
      type: "read_role_examples",
      id: "test-read-role-examples",
      payload: { title: "[UI Test] Role examples", cards: mockExampleCards },
    },
    {
      type: "read_role_business_impact",
      id: "test-read-role-business-impact",
      payload: { title: "[UI Test] Role business impact", columns: mockThreeColumns },
    },
    {
      type: "read_role_performance",
      id: "test-read-role-performance",
      payload: mockMissionSections,
    },
    {
      type: "read_role_kpi_examples",
      id: "test-read-role-kpi-examples",
      payload: { title: "[UI Test] Role KPI examples", cards: mockExampleCards },
    },
    {
      type: "read_icp_prospect",
      id: "test-read-icp-prospect",
      payload: { title: "[UI Test] ICP prospect", columns: mockThreeColumns },
    },
    {
      type: "read_icp_examples",
      id: "test-read-icp-examples",
      payload: { title: "[UI Test] ICP examples", cards: mockExampleCards },
    },
    {
      type: "read_icp_pain",
      id: "test-read-icp-pain",
      payload: mockMissionSections,
    },
    {
      type: "read_icp_emotions",
      id: "test-read-icp-emotions",
      payload: { ...mockMissionSections, title: "[UI Test] ICP emotions" },
    },
    {
      type: "read_icp_pain_examples",
      id: "test-read-icp-pain-examples",
      payload: { title: "[UI Test] ICP pain examples", cards: mockExampleCards },
    },
    {
      type: "read_icp_motivations",
      id: "test-read-icp-motivations",
      payload: { ...mockMissionSections, title: "[UI Test] ICP motivations" },
    },
    {
      type: "read_icp_motivation_examples",
      id: "test-read-icp-motivation-examples",
      payload: { title: "[UI Test] ICP motivation examples", cards: mockExampleCards },
    },
    {
      type: "read_icp_communication",
      id: "test-read-icp-communication",
      payload: { ...mockMissionSections, title: "[UI Test] ICP communication" },
    },
    {
      type: "read_icp_personality_conscientious",
      id: "test-read-icp-personality-conscientious",
      payload: mockPersonalityProfile("The Conscientious", "1."),
    },
    {
      type: "read_icp_personality_dominant",
      id: "test-read-icp-personality-dominant",
      payload: mockPersonalityProfile("The Dominant", "2."),
    },
    {
      type: "read_icp_personality_influencer",
      id: "test-read-icp-personality-influencer",
      payload: mockPersonalityProfile("The Influencer", "3."),
    },
    {
      type: "read_icp_personality_skeptical",
      id: "test-read-icp-personality-skeptical",
      payload: mockPersonalityProfile("The Skeptical Customer", "4."),
    },
    {
      type: "read_icp_personality_steady",
      id: "test-read-icp-personality-steady",
      payload: mockPersonalityProfile("The Steady Customer", "5."),
    },
    {
      type: "read_pitch_structure",
      id: "test-read-pitch-structure",
      payload: { ...mockMissionSections, title: "[UI Test] Pitch structure" },
    },
    {
      type: "read_pitch_examples",
      id: "test-read-pitch-examples",
      payload: { title: "[UI Test] Pitch examples", cards: mockExampleCards },
    },
    {
      type: "read_pitch_practice_intro",
      id: "test-read-pitch-practice-intro",
      payload: { ...mockMissionSections, title: "[UI Test] Pitch practice intro" },
    },
    {
      type: "read_pitch_delivery",
      id: "test-read-pitch-delivery",
      payload: { ...mockMissionSections, title: "[UI Test] Pitch delivery" },
    },
    {
      type: "read_pitch_delivery_examples",
      id: "test-read-pitch-delivery-examples",
      payload: { title: "[UI Test] Pitch delivery examples", cards: mockExampleCards },
    },
    {
      type: "read_pitch_delivery_practice",
      id: "test-read-pitch-delivery-practice",
      payload: { ...mockMissionSections, title: "[UI Test] Pitch delivery practice" },
    },
    {
      type: "read_pitch_customer_focus",
      id: "test-read-pitch-customer-focus",
      payload: { ...mockMissionSections, title: "[UI Test] Pitch customer focus" },
    },
    {
      type: "read_pitch_customer_examples",
      id: "test-read-pitch-customer-examples",
      payload: { title: "[UI Test] Pitch customer examples", cards: mockExampleCards },
    },
    {
      type: "read_pitch_engagement_practice",
      id: "test-read-pitch-engagement-practice",
      payload: { ...mockMissionSections, title: "[UI Test] Pitch engagement practice" },
    },
    {
      type: "read_discovery_purpose",
      id: "test-read-discovery-purpose",
      payload: { ...mockMissionSections, title: "[UI Test] Sales ramp read (discovery purpose)" },
    },
    {
      type: "read_discovery_examples",
      id: "test-read-discovery-examples",
      payload: { title: "[UI Test] Sales ramp examples (discovery)", cards: mockExampleCards },
    },
    {
      type: "note_icp_verify",
      id: "test-note-icp-verify",
      payload: mockNoteIcpVerifyPayload,
    },
    {
      type: "note_personality_adapt",
      id: "test-note-personality-adapt",
      payload: mockNotePersonalityAdaptPayload,
    },
    {
      type: "quiz",
      id: "test-quiz",
      payload: {
        question: '[UI Test] A prospect says: "We\'ve looked at a few tools already." Best response?',
        options: [
          "Our product is best-in-class.",
          "Which tools have you looked at, and what's been missing?",
          "I'll send a comparison sheet.",
        ],
        correctIndex: 1,
        feedbackRight: "Exploring what's missing keeps focus on their needs.",
        feedbackWrong: "Leading with your product can sound pitchy.",
      },
    },
    {
      type: "activity_so_what",
      id: "test-activity-so-what",
      payload: {
        featurePrompt: "Enter a product feature:",
        soWhatPrompts: [
          "So what does that mean for the buyer?",
          "So what if they don't have it?",
          "So what's the one outcome they care about?",
        ],
      },
    },
    {
      type: "activity_pitch_judge",
      id: "test-activity-pitch-judge",
      payload: {
        pitches: [
          { text: "We help companies save time.", isStrong: false, feedback: "Too vague." },
          {
            text: "We help sales leaders get reps productive faster. Got 15 minutes?",
            isStrong: true,
            feedback: "Clear outcome + permission ask.",
          },
        ],
      },
    },
    {
      type: "activity_signal_decoder",
      id: "test-activity-signal-decoder",
      payload: {
        signals: [
          "Asks for case studies early",
          "Says 'I need to run this by my team'",
          "Mentions past failed pilot",
        ],
        meanings: [
          "Multiple stakeholders involved",
          "Past skepticism — explore what went wrong",
          "Analytical buyer wants proof",
        ],
        pairs: [
          [0, 2],
          [1, 0],
          [2, 1],
        ],
      },
    },
    {
      type: "activity_call_kill",
      id: "test-activity-call-kill",
      payload: {
        successMessage: "Meeting booked — you clarified the real objection.",
        steps: [
          {
            prospectMessage: "This is more than we planned to spend.",
            choices: ["We have a payment plan.", "What would need to be true for this to fit?", "ROI is 3x."],
            correctIndex: 1,
          },
        ],
      },
    },
    {
      type: "activity_objection_autopsy",
      id: "test-activity-objection-autopsy",
      payload: {
        transcript: [
          { speaker: "prospect", text: "We've looked at a few options.", timestamp: "0:42" },
          { speaker: "rep", text: "Which ones? What's been missing so far?", timestamp: "0:48" },
          { speaker: "prospect", text: "Honestly, we're not sure we have budget this quarter.", timestamp: "1:02" },
          { speaker: "rep", text: "What would need to be true for this to fit your plan?", timestamp: "1:09" },
        ],
        killerLineIndex: 2,
        verdict: {
          finding: "Vague budget objection — the rep didn't clarify or reframe. Many reps walk away here.",
          fix: "\"I hear you. What would need to be true for this to fit your plan?\" — reframes the objection and uncovers the real blocker.",
        },
      },
    },
    {
      type: "activity_qualification_funnel",
      id: "test-activity-qualification-funnel",
      payload: {
        instruction: "Qualify or disqualify from human signals — not headcount alone.",
        prospects: [
          {
            displayName: "Sarah Martinez",
            painOrGoal: "Ramp is slow after week one",
            styleCue: "Wants a pilot with success metrics",
            personalStake: "Owns enablement; tied to quota attainment",
            correctVerdict: "qualify",
          },
          {
            displayName: "David Chen",
            painOrGoal: "No concrete problem — just exploring",
            styleCue: "Won't name decision process",
            personalStake: "Low urgency",
            correctVerdict: "disqualify",
          },
        ],
      },
    },
    {
      type: "activity_linkedin_autopsy",
      id: "test-activity-linkedin-autopsy",
      payload: {
        profileName: "Alex Rivera",
        profileHeadline: "VP Sales at Momentum Corp",
        instruction: "Review this LinkedIn profile and identify lines that reveal ICP fit.",
        profileSections: [
          { title: "Headline", content: "VP Sales · Building teams that close." },
          {
            title: "About",
            content:
              "Passionate about pipeline visibility.\nRecently rolled out CRM; adoption uneven.\nLove hiking.",
          },
          {
            title: "Experience",
            content:
              "VP Sales, Momentum Corp — 3 years\nLooking for ways to improve pipeline visibility without another big implementation.",
          },
        ],
        signalIndices: [1, 4],
      },
    },
    {
      type: "activity_personality_jukebox",
      id: "test-activity-personality-jukebox",
      payload: mockPersonalityJukeboxPayload,
    },
    {
      type: "activity_iceberg_dig",
      id: "test-activity-iceberg-dig",
      payload: mockIcebergDigPayload,
    },
    {
      type: "activity_push_or_pause",
      id: "test-activity-push-or-pause",
      payload: mockPushOrPausePayload,
    },
    {
      type: "activity_wire_tap",
      id: "test-activity-wire-tap",
      payload: mockWireTapPayload,
    },
    {
      type: "activity_conversation_mix",
      id: "test-activity-conversation-mix",
      payload: mockConversationMixPayload,
    },
    {
      type: "arena_intro",
      id: "test-arena-intro",
      payload: {
        title: "[UI Test] Conversation Arena intro",
        body: "Preview arena intro layout with stage list.",
        stages: [
          { title: "Your pitch", desc: "Hook and permission." },
          { title: "Discovery", desc: "Pain and consequence." },
        ],
        footer: "Brief → call → debrief.",
      },
    },
    {
      type: "situation_brief",
      id: "test-situation-brief",
      payload: {
        stageTitle: "[UI Test] Situation brief",
        stageIndex: 0,
        profile: arenaProspectProfile,
      },
    },
    {
      type: "situation_brief_2",
      id: "test-situation-brief-2",
      payload: {
        stageTitle: "[UI Test] Situation brief (dossier drop)",
        stageIndex: 0,
        profile: arenaProspectProfile,
      },
    },
    {
      type: "arena_call",
      id: "test-arena-call",
      payload: {
        stageTitle: "[UI Test] Arena call",
        prospectName: arenaProspectProfile.name,
        prospectSubtitle: arenaProspectProfile.headline,
        timeLimitSeconds: 60,
      },
    },
    {
      type: "arena_mentor",
      id: "test-arena-mentor",
      payload: { ...arenaMentorPayloads[0], isLastStage: false, passed: true },
    },
    {
      type: "module_assessment",
      id: "test-module-assessment",
      payload: {
        moduleTitle: "[UI Test] Module assessment",
        scenarioTitle: "Discovery call with Riley Park",
        prospectName: "Riley Park",
        prospectRole: "Director, Revenue Operations",
        scenarioBrief: "Run a tight discovery — uncover pain, timeline, and stakeholders.",
        objectives: ["Name one pain in their words", "Ask one consequence question", "Land a next step"],
        passingScore: 70,
        durationSeconds: 300,
      },
    },
    {
      type: "module_assessment_report",
      id: "test-module-assessment-report",
      payload: {
        moduleTitle: "[UI Test] Module assessment report",
        passingScore: 70,
      },
    },
    {
      type: "complete",
      id: "test-complete",
      payload: {
        title: "UI test complete",
        message: "You've viewed every block type in this test flow.",
        ctaLabel: "Back to library",
        accentColor: "green",
      },
    },
  ],
};
