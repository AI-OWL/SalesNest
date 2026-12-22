import type { ReactNode } from "react";
import type { LessonVisual } from "@/features/visual-learning/types";
import type { SalesRampReadScreenType } from "./salesRampReadTypes";
import type {
  FillBlankScreen,
  TrafficLightScreen,
  PredictRevealScreen,
  TuneTheLineScreen,
  BuildResponseScreen,
  CircleCategoryScreen,
  RankPriorityScreen,
  McqScreen,
  TrueFalseScreen,
  TypeAnswerScreen,
} from "./checkpoints/checkpointTypes";

/**
 * Data-driven screen flow for Product, ICP, Objections modules.
 * Each screen: Read | Quiz | Activity (SoWhat, PitchJudge, etc.) | Complete.
 *
 * Compatible with AI generation and real data: pass ModuleFlowConfig
 * (moduleId + screens[]) to ScreenFlowRenderer. Each screen must have type, id,
 * and payload matching the interfaces below. Optional payload fields have UI fallbacks.
 */

// ---------------------------------------------------------------------------
// Screen type discriminants
// ---------------------------------------------------------------------------

export type LessonFooterNavHandlers = {
  onContinue: () => "consumed" | "done";
  onBack: () => "consumed" | "done";
  continueLabel?: string;
  pageLabel?: string;
  /** When true, footer Continue stays disabled (in-block pagination). */
  continueDisabled?: boolean;
};

export type ScreenType =
  | "intro"
  | "tutor_welcome"
  | "read"
  | "read_company_who_we_are"
  | "read_company_examples"
  | "read_company_mission_values"
  | "read_role_understanding"
  | "read_role_examples"
  | "read_role_business_impact"
  | "read_role_performance"
  | "read_role_kpi_examples"
  | "read_icp_prospect"
  | "read_icp_examples"
  | "read_icp_pain"
  | "read_icp_emotions"
  | "read_icp_pain_examples"
  | "read_icp_motivations"
  | "read_icp_motivation_examples"
  | "read_icp_communication"
  | "read_icp_personality_conscientious"
  | "read_icp_personality_dominant"
  | "read_icp_personality_influencer"
  | "read_icp_personality_skeptical"
  | "read_icp_personality_steady"
  | "read_pitch_structure"
  | "read_pitch_examples"
  | "read_pitch_practice_intro"
  | "read_pitch_delivery"
  | "read_pitch_delivery_examples"
  | "read_pitch_delivery_practice"
  | "read_pitch_customer_focus"
  | "read_pitch_customer_examples"
  | "read_pitch_engagement_practice"
  | SalesRampReadScreenType
  | "quiz"
  | "knowledge_check"
  | "lesson_sequence"
  | "activity_so_what"
  | "activity_pitch_judge"
  | "activity_signal_decoder"
  | "activity_call_kill"
  | "activity_objection_autopsy"
  | "activity_qualification_funnel"
  | "activity_linkedin_autopsy"
  | "activity_personality_jukebox"
  | "activity_iceberg_dig"
  | "activity_push_or_pause"
  | "activity_wire_tap"
  | "activity_conversation_mix"
  | "checkpoint_fill_blank"
  | "checkpoint_traffic_light"
  | "checkpoint_predict_reveal"
  | "checkpoint_tune_the_line"
  | "checkpoint_build_response"
  | "checkpoint_circle_category"
  | "checkpoint_rank_priority"
  | "checkpoint_mcq"
  | "checkpoint_true_false"
  | "checkpoint_type_answer"
  | "read_personality_types"
  | "note_icp_verify"
  | "note_personality_adapt"
  | "arena_intro"
  | "situation_brief"
  | "situation_brief_2"
  | "arena_call"
  | "arena_mentor"
  | "module_practice_call"
  | "module_assessment"
  | "module_assessment_report"
  | "complete";

// ---------------------------------------------------------------------------
// Intro screen (first screen of every module)
// ---------------------------------------------------------------------------

/** Three-column Company Information overview (learn / outcomes / certification). */
export interface CompanyOverviewBrief {
  learnHeading?: string;
  learnItems: string[];
  outcomesHeading?: string;
  outcomes: string[];
  certificationHeading?: string;
  certificationIntro?: string;
  certificationCriteriaHeading?: string;
  certificationCriteria: string[];
}

export interface IntroScreenPayload {
  title: string;
  body: string;
  whatYoullDo?: string[];
  subtitle?: string;
  /** Optional extended fields for building-intro style UI */
  moduleLabel?: string;
  titleAccent?: string;
  floorLabel?: string;
  missionTitle?: string;
  objectives?: Array<{ num: string; text: string; tag: string }>;
  reward?: { icon: string; label: string; text: string };
  accentColor?: "red" | "cyan";
  buildingSvg?: ReactNode;
  onEnter?: () => void;
  /** When set, intro renders the Company Information — Overview three-column layout */
  companyOverview?: CompanyOverviewBrief;
  /** Optional estimated minutes for the module overview sidebar */
  estimatedMinutes?: number;
}

export interface IntroScreen {
  type: "intro";
  id: string;
  payload: IntroScreenPayload;
}

// ---------------------------------------------------------------------------
// Tutor welcome (synthetic — injected after intro)
// ---------------------------------------------------------------------------

export interface TutorWelcomeScreen {
  type: "tutor_welcome";
  id: string;
  payload: {
    moduleTitle: string;
    /** Full first-meet intro only on the first course module. */
    isFirstModule?: boolean;
    /** Outline block this synthetic screen belongs to (intro). */
    __parentBlockId?: string;
  };
}

// ---------------------------------------------------------------------------
// Read screen
// ---------------------------------------------------------------------------

export interface ReadContentBlock {
  type: "paragraph" | "rule" | "steps" | "example_pair";
  content?: string;
  steps?: string[];
  good?: string;
  bad?: string;
  ruleLabel?: string;
}

export interface ReadScreenPayload {
  title: string;
  label?: string;
  blocks: ReadContentBlock[];
  /** Optional extended fields for dossier-style UI */
  meta?: string;
  blockNum?: number;
  typeTag?: string;
  statusLabel?: string;
}

export interface ReadScreen {
  type: "read";
  id: string;
  payload: ReadScreenPayload;
}

/** Lesson 1 — Who We Are (three-column Company Information layout). */
export interface CompanyWhoWeAreColumn {
  heading: string;
  introduceLabel?: string;
  introduceItems?: string[];
  explainLabel?: string;
  explainItems?: string[];
  focusLabel?: string;
  focusItems?: string[];
  body?: string;
  adminCustomizationArea?: boolean;
}

export interface CompanyWhoWeArePayload {
  title: string;
  lessonLabel?: string;
  columns: CompanyWhoWeAreColumn[];
  adminCustomizationArea?: boolean;
}

export interface CompanyWhoWeAreScreen {
  type: "read_company_who_we_are";
  id: string;
  payload: CompanyWhoWeArePayload;
}

export interface CompanyExampleCard {
  topic?: string;
  prospectQuestion: string;
  goodResponse: string;
  goodWhyItems?: string[];
  badResponse: string;
  badWhyItems?: string[];
}

export interface CompanyExamplesPayload {
  title: string;
  lessonLabel?: string;
  /** Wireframe cards (preferred). */
  cards?: CompanyExampleCard[];
  /** Legacy single-pair layout. */
  goodExample?: string;
  goodWhy?: string;
  badExample?: string;
  badWhyItems?: string[];
  adminCustomizationArea?: boolean;
}

export interface CompanyExamplesScreen {
  type: "read_company_examples";
  id: string;
  payload: CompanyExamplesPayload;
}

export interface CompanyMissionSection {
  heading: string;
  items?: string[];
  body?: string;
}

export interface CompanyMissionValuesPayload {
  title: string;
  lessonLabel?: string;
  learningContentHeading?: string;
  learningContentItems?: string[];
  body?: string;
  sections?: CompanyMissionSection[];
  adminCustomizationArea?: boolean;
}

export interface CompanyMissionValuesScreen {
  type: "read_company_mission_values";
  id: string;
  payload: CompanyMissionValuesPayload;
}

/** Module 2 — reuses Company Information lesson layouts with role-specific payloads. */
export type RoleLessonScreen =
  | { type: "read_role_understanding"; id: string; payload: CompanyWhoWeArePayload }
  | { type: "read_role_business_impact"; id: string; payload: CompanyWhoWeArePayload }
  | { type: "read_role_examples"; id: string; payload: CompanyExamplesPayload }
  | { type: "read_role_kpi_examples"; id: string; payload: CompanyExamplesPayload }
  | { type: "read_role_performance"; id: string; payload: CompanyMissionValuesPayload };

/** Module 3 — reuses Company Information lesson layouts with ICP-specific payloads. */
export type IcpLessonScreen =
  | { type: "read_icp_prospect"; id: string; payload: CompanyWhoWeArePayload }
  | { type: "read_icp_examples"; id: string; payload: CompanyExamplesPayload }
  | { type: "read_icp_pain"; id: string; payload: CompanyMissionValuesPayload }
  | { type: "read_icp_emotions"; id: string; payload: CompanyMissionValuesPayload }
  | { type: "read_icp_pain_examples"; id: string; payload: CompanyExamplesPayload }
  | { type: "read_icp_motivations"; id: string; payload: CompanyMissionValuesPayload }
  | { type: "read_icp_motivation_examples"; id: string; payload: CompanyExamplesPayload }
  | { type: "read_icp_communication"; id: string; payload: CompanyMissionValuesPayload };

export interface IcpPersonalityProfilePayload {
  title: string;
  lessonLabel?: string;
  ordinalLabel?: string;
  traits: string[];
  oftenPrioritizes: string[];
  whatThisSoundsLike: string[];
  communicationTips: string[];
}

export type IcpPersonalityScreen = {
  type:
    | "read_icp_personality_conscientious"
    | "read_icp_personality_dominant"
    | "read_icp_personality_influencer"
    | "read_icp_personality_skeptical"
    | "read_icp_personality_steady";
  id: string;
  payload: IcpPersonalityProfilePayload;
};

/** Module 4 — reuses Company Information lesson layouts with pitch-specific payloads. */
/** Modules 5–13 — sectioned read lessons (same payload shape as Company Information). */
export type SalesRampReadScreen = {
  type: SalesRampReadScreenType;
  id: string;
  payload: CompanyMissionValuesPayload | CompanyExamplesPayload;
};

export type PitchLessonScreen =
  | { type: "read_pitch_structure"; id: string; payload: CompanyMissionValuesPayload }
  | { type: "read_pitch_examples"; id: string; payload: CompanyExamplesPayload }
  | { type: "read_pitch_practice_intro"; id: string; payload: CompanyMissionValuesPayload }
  | { type: "read_pitch_delivery"; id: string; payload: CompanyMissionValuesPayload }
  | { type: "read_pitch_delivery_examples"; id: string; payload: CompanyExamplesPayload }
  | { type: "read_pitch_delivery_practice"; id: string; payload: CompanyMissionValuesPayload }
  | { type: "read_pitch_customer_focus"; id: string; payload: CompanyMissionValuesPayload }
  | { type: "read_pitch_customer_examples"; id: string; payload: CompanyExamplesPayload }
  | { type: "read_pitch_engagement_practice"; id: string; payload: CompanyMissionValuesPayload };

/** Same payload as read; distinct block type for AI-generated personality-type copy. */
export interface ReadPersonalityTypesScreen {
  type: "read_personality_types";
  id: string;
  payload: ReadScreenPayload;
}

// ---------------------------------------------------------------------------
// Note checkpoints (reflection — not scored)
// ---------------------------------------------------------------------------

export interface NoteIcpVerifyField {
  label: string;
  placeholder: string;
}

export interface NoteIcpVerifyScreen {
  type: "note_icp_verify";
  id: string;
  payload: {
    promptText: string;
    fields: NoteIcpVerifyField[];
  };
}

export interface NotePersonalityAdaptScreen {
  type: "note_personality_adapt";
  id: string;
  payload: {
    promptText: string;
    /** Typically the four type names (e.g. Driver, Expressive, Analytical, Amiable). */
    personalityTypes: string[];
  };
}

// ---------------------------------------------------------------------------
// Quiz (MCQ) screen
// ---------------------------------------------------------------------------

export interface QuizQuestionPayload {
  question: string;
  options: string[] | Array<{ text: string; correct?: boolean }>;
  correctIndex?: number;
  correct_answer?: number;
  correct_index?: number;
  feedbackRight?: string;
  feedbackWrong?: string;
  explanation?: string;
}

export interface QuizScreenPayload extends QuizQuestionPayload {
  /** 5 questions when the module quiz is a set. Legacy screens omit this. */
  questions?: QuizQuestionPayload[];
  /** When true, MCQ fetches a fresh LLM question set per learner (Company Information). */
  dynamicPerLearner?: boolean;
  dynamic?: boolean;
}

export interface QuizScreen {
  type: "quiz";
  id: string;
  payload: QuizScreenPayload;
}

/**
 * Feature 2 — module pre-assessment sequential checkpoint session.
 * Payload mirrors SequentialCheckpointSession (version 1 + items[5–7]).
 */
export interface KnowledgeCheckScreen {
  type: "knowledge_check";
  id: string;
  payload: {
    version: 1;
    title?: string;
    items: unknown[];
  };
}

// ---------------------------------------------------------------------------
// Lesson sequence: context → core knowledge → why → guided → open → check
// (one block per lesson; steps rendered in order inside the screen)
// ---------------------------------------------------------------------------

export interface LessonKeyPoint {
  id: string;
  text: string;
  source?: string;
  grounded?: boolean;
}

interface LessonStepBase {
  id: string;
  title?: string;
}

export interface LessonContextStep extends LessonStepBase {
  type: "context";
  scenario: string;
  role?: string;
  stakes?: string;
  question?: string;
}

export interface LessonCoreKnowledgeStep extends LessonStepBase {
  type: "core_knowledge";
  summary: string;
  sections: Array<{ id: string; heading: string; body: string; keyPointId?: string }>;
  keyFacts: Array<{ id: string; fact: string; source?: string; keyPointId?: string }>;
  /** Grounded interactive_3d visual (model / scene / labeled photos). */
  visual?: LessonVisual;
}

export interface LessonWhyStep extends LessonStepBase {
  type: "why_it_matters";
  body: string;
}

export interface LessonGuidedPracticeStep extends LessonStepBase {
  type: "guided_practice";
  format: "best_response" | "diagnose" | "next_step";
  scenario?: string;
  prompt: string;
  hint: string;
  choices: Array<{ id: string; text: string; correct?: boolean; feedback: string }>;
  explanation: string;
  keyPointId?: string;
}

export interface LessonOpenPracticeStep extends LessonStepBase {
  type: "open_practice";
  format: "scenario_response" | "free_response" | "roleplay";
  scenario?: string;
  prompt: string;
  criteria: string[];
  exemplar: string;
  keyPointId?: string;
}

export type LessonCheckQuestion =
  | {
      id: string;
      kind: "mcq";
      prompt: string;
      explanation: string;
      keyPointId?: string;
      options: string[];
      correctIndex: number;
    }
  | {
      id: string;
      kind: "true_false";
      prompt: string;
      explanation: string;
      keyPointId?: string;
      correct: boolean;
    }
  | {
      id: string;
      kind: "ranking";
      prompt: string;
      explanation: string;
      keyPointId?: string;
      /** Correct order. The player shuffles for display. */
      items: string[];
    };

export interface LessonCheckStep extends LessonStepBase {
  type: "check";
  questions: LessonCheckQuestion[];
}

export type LessonStep =
  | LessonContextStep
  | LessonCoreKnowledgeStep
  | LessonWhyStep
  | LessonGuidedPracticeStep
  | LessonOpenPracticeStep
  | LessonCheckStep;

export interface LessonSequencePayload {
  version: 1;
  title: string;
  lessonKey?: string;
  keyPoints?: LessonKeyPoint[];
  steps: LessonStep[];
  /** Generation diagnostics for admins (fallback steps, fact-check outcome). */
  quality?: {
    fallbackSteps?: string[];
    factCheckFallback?: boolean;
    groundedKeyPoints?: number;
    adminApproved?: boolean;
  };
}

export interface LessonSequenceScreen {
  type: "lesson_sequence";
  id: string;
  payload: LessonSequencePayload;
}

// ---------------------------------------------------------------------------
// Activity: So What Machine
// ---------------------------------------------------------------------------

export interface SoWhatScreen {
  type: "activity_so_what";
  id: string;
  payload: {
    featurePrompt: string;
    soWhatPrompts: [string, string, string];
  };
}

// ---------------------------------------------------------------------------
// Activity: Pitch Judge
// ---------------------------------------------------------------------------

export interface PitchJudgeScreen {
  type: "activity_pitch_judge";
  id: string;
  payload: {
    pitches: { text: string; isStrong: boolean; feedback?: string; tag?: string; quote?: string; verdict?: string }[];
  };
}

// ---------------------------------------------------------------------------
// Activity: Signal Wire Decoder
// ---------------------------------------------------------------------------

export interface SignalDecoderScreen {
  type: "activity_signal_decoder";
  id: string;
  payload: {
    signals: string[];
    meanings: string[];
    pairs: [number, number][]; // [signalIndex, meaningIndex] for each correct pair
  };
}

// ---------------------------------------------------------------------------
// Activity: Call Kill Simulator
// ---------------------------------------------------------------------------

export interface CallKillStep {
  prospectMessage: string;
  choices: string[];
  correctIndex: number;
  wrongMessage?: string;
}

export type CallKillChoice = { text: string; correct: boolean; why?: string };

export interface CallKillScreen {
  type: "activity_call_kill";
  id: string;
  payload: {
    steps: CallKillStep[];
    successMessage?: string;
    /** Optional: when provided, used instead of deriving from steps */
    script?: Array<{ prospect: string; choices: CallKillChoice[] }>;
    contactName?: string;
    contactTitle?: string;
    contactCompany?: string;
    contactAvatar?: string;
  };
}

// ---------------------------------------------------------------------------
// Activity: Objection Autopsy
// ---------------------------------------------------------------------------

export type ObjectionTranscriptLine =
  | string
  | { speaker: "rep" | "prospect"; text: string; timestamp?: string; killMarker?: string };

export interface ObjectionAutopsyScreen {
  type: "activity_objection_autopsy";
  id: string;
  payload: {
    transcript: string[] | ObjectionTranscriptLine[];
    killerLineIndex: number;
    verdict?: string | { finding?: string; fix?: string };
    caseLabel?: string;
    caseSub?: string;
  };
}

// ---------------------------------------------------------------------------
// Activity: Qualification Funnel (ICP)
// ---------------------------------------------------------------------------

export interface QualificationFunnelProspect {
  displayName: string;
  /** What they are trying to fix or achieve — primary “their need” column. */
  painOrGoal: string;
  /** How they talk, decide, or buy — “how they buy” column. */
  styleCue: string;
  /** Personal consequences or accountability — “what’s at stake” column. */
  personalStake: string;
  correctVerdict: "qualify" | "disqualify";
  hint?: string;
}

export interface QualificationFunnelScreen {
  type: "activity_qualification_funnel";
  id: string;
  payload: {
    prospects: QualificationFunnelProspect[];
    instruction?: string;
    initialScore?: number;
  };
}

// ---------------------------------------------------------------------------
// Activity: LinkedIn Autopsy (ICP)
// ---------------------------------------------------------------------------

export interface LinkedInAutopsyScreen {
  type: "activity_linkedin_autopsy";
  id: string;
  payload: {
    /** Profile sections to display (e.g. headline, summary, experience lines). */
    profileSections: { title?: string; content: string }[];
    /** Indices into a flat list of "taggable" items (e.g. by content order) that are signals. */
    signalIndices: number[];
    instruction?: string;
    profileName?: string;
    profileHeadline?: string;
  };
}

// ---------------------------------------------------------------------------
// Activity: Personality Jukebox (match vibe → track)
// ---------------------------------------------------------------------------

export interface JukeboxTrack {
  id: string;
  name: string;
  vibe: string;
  personalityType: "driver" | "expressive" | "analytical" | "amiable";
}

export interface PersonalityJukeboxRound {
  scenario: string;
  tracks: JukeboxTrack[];
  correctTrackId: string;
  feedback: string;
}

export interface PersonalityJukeboxScreen {
  type: "activity_personality_jukebox";
  id: string;
  payload: { rounds?: PersonalityJukeboxRound[] };
}

// ---------------------------------------------------------------------------
// Activity: Iceberg dig (probe deeper motivations)
// ---------------------------------------------------------------------------

export interface IcebergProbeRound {
  probes: Array<{ letter: "A" | "B" | "C"; text: string; correct: boolean }>;
  revealedLayerText: string;
  nextSurfaceText: string;
}

export interface IcebergDigScreen {
  type: "activity_iceberg_dig";
  id: string;
  payload: {
    initialSurface?: string;
    rounds?: IcebergProbeRound[];
  };
}

// ---------------------------------------------------------------------------
// Activity: Push or pause (rapid judgment)
// ---------------------------------------------------------------------------

export type TensionLevel = "low" | "medium" | "high" | "critical";

export interface PushPauseScenario {
  tension: TensionLevel;
  situation: string;
  correct: "push" | "pause";
  feedback: string;
}

export interface PushOrPauseScreen {
  type: "activity_push_or_pause";
  id: string;
  payload: { scenarios?: PushPauseScenario[] };
}

// ---------------------------------------------------------------------------
// Activity: Wire tap (tap on buying signals during playback)
// ---------------------------------------------------------------------------

export interface WireTapLine {
  speaker: "rep" | "prospect";
  text: string;
  t: number;
  showSignalPulse?: boolean;
}

export interface WireTapSignal {
  id: string;
  t: number;
  label: string;
}

export interface WireTapScreen {
  type: "activity_wire_tap";
  id: string;
  payload: {
    prospectName?: string;
    prospectRole?: string;
    signalBrief?: string;
    totalDuration?: number;
    lines?: WireTapLine[];
    signals?: WireTapSignal[];
  };
}

// ---------------------------------------------------------------------------
// Activity: Conversation Mix (pick 3 approach moves per buyer personality)
// ---------------------------------------------------------------------------

export type WardrobePersonality = "driver" | "amiable" | "analytical" | "expressive";

export interface ConversationMixRound {
  personality: WardrobePersonality;
  prospectName: string;
  role: string;
  cues: [string, string, string];
  correctItemIds: [string, string, string];
  /** Six move ids shown this round (must include all three correctItemIds). */
  optionIds?: string[];
}

export interface ConversationMixScreen {
  type: "activity_conversation_mix";
  id: string;
  payload: { rounds?: ConversationMixRound[] };
}


// ---------------------------------------------------------------------------
// Arena: intro (Conversation Arena module)
// ---------------------------------------------------------------------------

export interface ArenaIntroScreen {
  type: "arena_intro";
  id: string;
  payload: {
    title: string;
    body: string;
    stages: Array<{ title: string; desc: string }>;
    footer?: string;
  };
}

// ---------------------------------------------------------------------------
// Arena: situation brief (LinkedIn-DNA style intel)
// ---------------------------------------------------------------------------

export interface SituationBriefProfile {
  url?: string;
  companyBanner: string;
  name: string;
  headline: string;
  location?: string;
  connections?: string;
  about: string;
  post1: string;
  post2: string;
  experience: Array<{ role: string; company: string; period: string }>;
  /** Optional for situation_brief_2 (incoming-call UX) */
  stressLevel?: number;
  windowSeconds?: number;
  intelPills?: Array<{ emoji: string; label: string }>;
}

export interface SituationBriefScreen {
  type: "situation_brief";
  id: string;
  payload: {
    stageTitle: string;
    stageIndex?: number;
    profile?: SituationBriefProfile;
  };
}

/** Dossier Drop variant: same payload as situation_brief, different UX (classified file, redactions, static photo). */
export interface SituationBrief2Screen {
  type: "situation_brief_2";
  id: string;
  payload: SituationBriefScreen["payload"];
}

// ---------------------------------------------------------------------------
// Arena: practice call (voice bot placeholder)
// ---------------------------------------------------------------------------

export interface ArenaCallScreen {
  type: "arena_call";
  id: string;
  payload: {
    stageTitle: string;
    /** Prospect name (must match situation_brief profile for consistency). */
    prospectName?: string;
    /** e.g. "VP Sales · TechFlow" */
    prospectSubtitle?: string;
    instruction?: string;
    voicePlaceholder?: string;
    /** Countdown length in seconds (e.g. 60 = 1 min). Timer shows 0:59, 0:58, … */
    timeLimitSeconds?: number;
  };
}

// ---------------------------------------------------------------------------
// Arena: AI mentor (debrief + grade)
// ---------------------------------------------------------------------------

export interface ArenaMentorTranscriptLine {
  id: number;
  speaker: "you" | "prospect";
  text: string;
  annotation?: { type: "win" | "miss"; text: string };
}

export interface ArenaMentorScreen {
  type: "arena_mentor";
  id: string;
  payload: {
    stageTitle: string;
    debrief?: string;
    isLastStage?: boolean;
    passed?: boolean;
    prospectName?: string;
    prospectRole?: string;
    prospectCompany?: string;
    transcript?: ArenaMentorTranscriptLine[];
    coachOpener?: string;
    /** Shown as a second coach bubble: invite optional follow-ups before Continue. */
    mentorFollowUpPrompt?: string;
    quickQuestions?: string[];
    coachResponses?: Record<string, string>;
    score?: number;
    strengths?: string[];
    weaknesses?: string[];
  };
}

// ---------------------------------------------------------------------------
// Module voice assessment (before complete)
// ---------------------------------------------------------------------------

export interface ModulePracticeCallScreen {
  type: "module_practice_call";
  id: string;
  payload: {
    moduleTitle: string;
    scenarioTitle: string;
    prospectName: string;
    prospectRole: string;
    scenarioBrief: string;
    responsePattern: string[];
    primaryObjection?: string;
    durationSeconds?: number;
  };
}

export interface ModuleAssessmentScreen {
  type: "module_assessment";
  id: string;
  payload: {
    moduleTitle: string;
    scenarioTitle: string;
    prospectName: string;
    prospectRole: string;
    scenarioBrief: string;
    objectives: string[];
    passingScore: number;
    durationSeconds: number;
  };
}

/** In-flow post-call report after module voice assessment (data from training session). */
export interface ModuleAssessmentReportScreen {
  type: "module_assessment_report";
  id: string;
  payload: {
    moduleTitle: string;
    passingScore: number;
    __parentBlockId?: string;
  };
}

// ---------------------------------------------------------------------------
// Complete screen
// ---------------------------------------------------------------------------

export interface CompleteScreen {
  type: "complete";
  id: string;
  payload?: {
    message?: string;
    badge?: string;
    title?: string;
    subtitle?: string;
    ctaLabel?: string;
    accentColor?: "red" | "cyan" | "green";
  };
}

// ---------------------------------------------------------------------------
// Union and flow
// ---------------------------------------------------------------------------

export type Screen =
  | IntroScreen
  | TutorWelcomeScreen
  | ReadScreen
  | CompanyWhoWeAreScreen
  | CompanyExamplesScreen
  | CompanyMissionValuesScreen
  | RoleLessonScreen
  | IcpLessonScreen
  | IcpPersonalityScreen
  | PitchLessonScreen
  | SalesRampReadScreen
  | ReadPersonalityTypesScreen
  | NoteIcpVerifyScreen
  | NotePersonalityAdaptScreen
  | QuizScreen
  | KnowledgeCheckScreen
  | LessonSequenceScreen
  | SoWhatScreen
  | PitchJudgeScreen
  | SignalDecoderScreen
  | CallKillScreen
  | ObjectionAutopsyScreen
  | QualificationFunnelScreen
  | LinkedInAutopsyScreen
  | PersonalityJukeboxScreen
  | IcebergDigScreen
  | PushOrPauseScreen
  | WireTapScreen
  | ConversationMixScreen
  | FillBlankScreen
  | TrafficLightScreen
  | PredictRevealScreen
  | TuneTheLineScreen
  | BuildResponseScreen
  | CircleCategoryScreen
  | RankPriorityScreen
  | McqScreen
  | TrueFalseScreen
  | TypeAnswerScreen
  | ArenaIntroScreen
  | SituationBriefScreen
  | SituationBrief2Screen
  | ArenaCallScreen
  | ArenaMentorScreen
  | ModulePracticeCallScreen
  | ModuleAssessmentScreen
  | ModuleAssessmentReportScreen
  | CompleteScreen;

/** Flow for one module. AI/API: return this shape to drive ScreenFlowRenderer. */
export interface ModuleFlowConfig {
  moduleId: string;
  screens: Screen[];
  /** hatch_modules.order_index — used to scope interactive read / tutor shell pilots. */
  moduleOrderIndex?: number;
  /** Parent course title (e.g. salesnest_new_hire) — tutor-shell pilot gate. */
  courseTitle?: string;
  /** Parent course id — preferred tutor-shell pilot gate (stable vs title). */
  courseId?: string;
}
