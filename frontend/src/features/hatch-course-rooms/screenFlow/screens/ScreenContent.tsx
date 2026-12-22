"use client";

import type { LessonFooterNavHandlers, Screen } from "../screenFlowTypes";
import { IntroCard } from "./IntroCard";
import { TutorWelcome } from "./TutorWelcome";
import { MCQ } from "./MCQ";
import { SoWhatMachine } from "./SoWhatMachine";
import { PitchJudge } from "./PitchJudge";
import { SignalWireDecoder } from "./SignalWireDecoder";
import { CallKillSimulator } from "./CallKillSimulator";
import { ObjectionAutopsy } from "./ObjectionAutopsy";
import { QualificationFunnel } from "./QualificationFunnel";
import { LinkedInAutopsy } from "./LinkedInAutopsy";
import { ActivityPersonalityJukebox } from "./ActivityPersonalityJukebox";
import { ActivityIcebergDig } from "./ActivityIcebergDig";
import { ActivityPushOrPause } from "./ActivityPushOrPause";
import { ActivityWireTap } from "./ActivityWireTap";
import { ActivityConversationMix } from "./ActivityConversationMix";
import { NoteIcpVerify } from "./NoteIcpVerify";
import { NotePersonalityAdapt } from "./NotePersonalityAdapt";
import { ArenaIntro } from "./ArenaIntro";
import { SituationBrief } from "./SituationBrief";
import { ArenaCall } from "./ArenaCall";
import { ArenaMentor } from "./ArenaMentor";
import { CompleteScreen } from "./CompleteScreen";
import { ModuleAssessment } from "./ModuleAssessment";
import type { ModuleAssessmentUiPhase } from "./ModuleAssessment";
import { ModulePracticeCall } from "./ModulePracticeCall";
import type { ModulePracticeUiPhase } from "./ModulePracticeCall";
import { ModuleAssessmentReport } from "./ModuleAssessmentReport";
import { LessonSequenceScreen } from "./lessonSequence/LessonSequenceScreen";
import { renderActivityScreen } from "../renderActivityScreen";
import { PracticeActivityHost } from "../PracticeActivityHost";
import { isReadScreenType } from "../standardReadTypes";
import { normalizeReadPayload } from "../normalizeReadPayload";
import { TutorReadShell } from "../tutorShell/TutorReadShell";
import {
  FillInTheBlankCheckpoint,
  PredictThenRevealCheckpoint,
  TrafficLightCheckpoint,
  RankByPriorityCheckpoint,
  BuildTheResponseCheckpoint,
  TuneTheLineCheckpoint,
  CircleTheCategoryCheckpoint,
  McqCheckpoint,
  TrueFalseCheckpoint,
  TypeAnswerCheckpoint,
  KnowledgeCheckScreenView,
  AdminContentFallbackStrip,
} from "../checkpoints";
import type {
  FillBlankScreen,
  PredictRevealScreen,
  TrafficLightScreen,
  RankPriorityScreen,
  BuildResponseScreen,
  TuneTheLineScreen,
  CircleCategoryScreen,
  McqScreen,
  TrueFalseScreen,
  TypeAnswerScreen,
} from "../checkpoints/checkpointTypes";

export interface ScreenContentProps {
  screen: Screen;
  /** Called when step is done. Activity screens (e.g. Qualification Funnel) may pass false when failed. */
  onStepComplete: (passed?: boolean) => void;
  /** When user gets a wrong answer / fails an action — footer turns red with "Wrong". */
  onWrong?: () => void;
  /** Optional per-action success signal (used for transient footer celebration). */
  onCorrect?: () => void;
  /** When user clicks "Enter Building" on intro, advance to first block. */
  onEnterBuilding?: () => void;
  /** When on complete screen, called when user clicks continue (footer or in-screen). */
  onContinue?: () => void;
  /** Required for arena_mentor (chat API). Pass flow.moduleId from the renderer. */
  moduleId?: string;
  /** Course id for per-lesson content generation. */
  courseId?: string | null;
  /** Refresh module after generating a single placeholder lesson. */
  onLessonContentGenerated?: () => void | Promise<void>;
  /**
   * When true, tutor-read shell (pilot module OR any block with spokenBeats).
   * Takes precedence over StaticReadLesson / interactive pilot for read blocks.
   */
  tutorReadShellEnabled?: boolean;
  /** DB block title fallback for tutor shell / normalize. */
  blockTitle?: string | null;
  /** Footer Continue: paginate tutor reads / quiz questions before leaving the block. */
  onRegisterTutorNav?: (handlers: LessonFooterNavHandlers | null) => void;
  /**
   * When true, read blocks use the interactive orchestrator (pilot modules only).
   * When false/undefined, StaticReadLesson (scroll-to-complete).
   */
  interactiveReadEnabled?: boolean;
  /** Optional rendering variant. 'admin' is used for admin module preview; default is 'learner'. */
  variant?: "learner" | "admin";
  /** Admin editor: render learner UI without interactive actions (certification, debrief, complete). */
  preview?: boolean;
  /**
   * Admin live preview: allow internal brief→live / round transitions, but do not
   * persist progress or call real voice/mentor APIs.
   */
  previewInteractive?: boolean;
  /** Intro overview: course position + timing for the briefing chrome. */
  moduleIndex?: number | null;
  totalModules?: number | null;
  estimatedMinutes?: number | null;
  videoMinutes?: number | null;
  overviewProgressPercent?: number;
  /** Full module title for the intro heading (preferred over payload title split). */
  moduleTitle?: string | null;
  /** Intro overview: this module's lesson titles, in order. */
  lessonTitles?: string[];
  /** Intro / immersive screens: return to editor or module map. */
  onBack?: () => void;
  backLabel?: string;
  /** In-module assessment → report handoff (admin / embedded learner shell). */
  moduleAssessmentSessionId?: string | null;
  onModuleAssessmentCallFinished?: (sessionId: string) => void;
  onRegisterAssessmentStartCall?: (start: (() => void) | null) => void;
  onRegisterAssessmentAbort?: (abort: (() => void) | null) => void;
  onAssessmentUiPhaseChange?: (phase: ModuleAssessmentUiPhase) => void;
  onPracticeCallFinished?: () => void;
  onRegisterPracticeStartCall?: (start: (() => void) | null) => void;
  onRegisterPracticeAbort?: (abort: (() => void) | null) => void;
  onPracticeUiPhaseChange?: (phase: ModulePracticeUiPhase) => void;
  /** Actual next flow screen type for coach close-beat honesty. */
  nextScreenType?: string | null;
  /** When remounting a paginated read after Back, open the last page. */
  resumeReadAtLastPage?: boolean;
  /** Answered practice: show the saved attempt, no new scoring. */
  reviewLocked?: boolean;
  /** Film Room rematch — rotates knowledge-check / post-read question variants. */
  rematchNonce?: number;
}

export function ScreenContent({
  screen,
  onStepComplete,
  onWrong,
  onCorrect,
  onEnterBuilding,
  onContinue,
  moduleId,
  courseId,
  onLessonContentGenerated,
  tutorReadShellEnabled = false,
  interactiveReadEnabled = false,
  onRegisterTutorNav,
  variant = "learner",
  preview = false,
  previewInteractive = false,
  moduleAssessmentSessionId,
  onModuleAssessmentCallFinished,
  onRegisterAssessmentStartCall,
  onRegisterAssessmentAbort,
  onAssessmentUiPhaseChange,
  onPracticeCallFinished,
  onRegisterPracticeStartCall,
  onRegisterPracticeAbort,
  onPracticeUiPhaseChange,
  onBack,
  backLabel,
  moduleIndex = null,
  totalModules = null,
  estimatedMinutes = null,
  videoMinutes = null,
  overviewProgressPercent = 0,
  moduleTitle = null,
  lessonTitles,
  nextScreenType = null,
  resumeReadAtLastPage = false,
  reviewLocked = false,
  rematchNonce = 0,
}: ScreenContentProps) {
  void tutorReadShellEnabled;
  void interactiveReadEnabled;
  const contentReviewMode = variant === "admin" || preview;
  if (isReadScreenType(screen.type)) {
    const rawContent =
      screen.payload && typeof screen.payload === "object" && !Array.isArray(screen.payload)
        ? (screen.payload as Record<string, unknown>)
        : {};
    const blockTitle =
      typeof rawContent.__blockTitle === "string"
        ? rawContent.__blockTitle
        : null;
    return (
      <>
        {contentReviewMode ? <AdminContentFallbackStrip payload={rawContent} /> : null}
        <TutorReadShell
        key={screen.id}
        payload={normalizeReadPayload(screen.type, rawContent, {
          blockTitle,
        })}
        onComplete={onStepComplete}
        variant={variant}
        moduleId={moduleId}
        blockId={screen.id}
        blockType={screen.type}
        rawContent={rawContent}
        blockTitle={blockTitle}
        onRegisterTutorNav={onRegisterTutorNav}
        courseId={courseId}
        onLessonContentGenerated={onLessonContentGenerated}
        nextScreenType={nextScreenType}
        resumeAtLastPage={resumeReadAtLastPage}
      />
      </>
    );
  }

  switch (screen.type) {
    case "intro":
      return (
        <IntroCard
          screen={screen}
          onComplete={onStepComplete}
          onEnterBuilding={onEnterBuilding}
          showModuleLabelBadge={variant !== "admin"}
          variant={variant}
          onBack={onBack}
          backLabel={backLabel}
          moduleTitle={moduleTitle}
          moduleIndex={moduleIndex}
          totalModules={totalModules}
          estimatedMinutes={estimatedMinutes}
          videoMinutes={videoMinutes}
          progressPercent={overviewProgressPercent}
          lessonTitles={lessonTitles}
        />
      );
    case "tutor_welcome":
      return (
        <TutorWelcome
          screen={screen}
          onComplete={() => {
            if (onContinue) onContinue();
            else onStepComplete();
          }}
        />
      );
    case "note_icp_verify":
      return (
        <PracticeActivityHost
          screen={screen}
          variant={variant}
          contentReviewMode={contentReviewMode}
          moduleId={moduleId}
          onStepComplete={() => onStepComplete()}
          reviewLocked={reviewLocked}
        >
          {(coach) => (
            <NoteIcpVerify
              screen={screen}
              onComplete={() => {
                coach.onCorrect?.();
                coach.onComplete();
              }}
            />
          )}
        </PracticeActivityHost>
      );
    case "note_personality_adapt":
      return (
        <PracticeActivityHost
          screen={screen}
          variant={variant}
          contentReviewMode={contentReviewMode}
          moduleId={moduleId}
          onStepComplete={() => onStepComplete()}
          reviewLocked={reviewLocked}
        >
          {(coach) => (
            <NotePersonalityAdapt
              screen={screen}
              onComplete={() => {
                coach.onCorrect?.();
                coach.onComplete();
              }}
            />
          )}
        </PracticeActivityHost>
      );    case "quiz":
      return (
        <PracticeActivityHost
          screen={screen}
          variant={variant}
          contentReviewMode={contentReviewMode}
          moduleId={moduleId}
          onStepComplete={() => onStepComplete()}
          reviewLocked={reviewLocked}
        >
          {(coach) => (
            <MCQ
              screen={screen}
              moduleId={moduleId}
              onWrong={() => {
                coach.onWrong?.();
                onWrong?.();
              }}
              onCorrect={() => {
                coach.onCorrect?.();
              }}
              onRegisterTutorNav={onRegisterTutorNav}
              reviewLocked={reviewLocked}
              onComplete={(passed) => {
                coach.onComplete(passed);
              }}
            />
          )}
        </PracticeActivityHost>
      );
    case "knowledge_check":
      return (
        <PracticeActivityHost
          screen={screen}
          variant={variant}
          contentReviewMode={contentReviewMode}
          moduleId={moduleId}
          onStepComplete={() => onStepComplete()}
          reviewLocked={reviewLocked}
        >
          {(coach) => (
            <KnowledgeCheckScreenView
              screen={screen}
              rematchNonce={rematchNonce}
              variant={variant}
              preview={preview}
              moduleId={moduleId}
              onComplete={() => {
                coach.onCorrect?.();
                coach.onComplete();
              }}
            />
          )}
        </PracticeActivityHost>
      );
    case "lesson_sequence":
      return (
        <>
          {contentReviewMode ? (
            <AdminContentFallbackStrip payload={screen.payload as unknown as Record<string, unknown>} />
          ) : null}
          <LessonSequenceScreen
            key={screen.id}
            screen={screen}
            moduleId={moduleId}
            preview={contentReviewMode}
            onStepComplete={() => onStepComplete()}
            onRegisterTutorNav={onRegisterTutorNav}
          />
        </>
      );
    case "activity_so_what":
      return renderActivityScreen(
        screen,
        onStepComplete,
        (s, coach) => (
          <SoWhatMachine
            screen={s}
            onComplete={coach.onComplete}
            onWrong={coach.onWrong}
            onCorrect={coach.onCorrect}
            showActivityPill={variant !== "admin"}
            variant={variant}
          />
        ),
        { variant, moduleId, courseId, onLessonContentGenerated, reviewLocked },
      );
    case "activity_pitch_judge":
      return renderActivityScreen(
        screen,
        onStepComplete,
        (s, coach) => (
          <PitchJudge
            screen={s}
            onComplete={coach.onComplete}
            onWrong={() => {
              coach.onWrong();
              onWrong?.();
            }}
            onCorrect={() => {
              coach.onCorrect();
              onCorrect?.();
            }}
          />
        ),
        { variant, moduleId, courseId, onLessonContentGenerated, reviewLocked },
      );
    case "activity_signal_decoder":
      return renderActivityScreen(
        screen,
        onStepComplete,
        (s, coach) => (
          <SignalWireDecoder
            screen={s}
            onComplete={coach.onComplete}
            onWrong={coach.onWrong}
            onCorrect={coach.onCorrect}
          />
        ),
        { variant, moduleId, courseId, onLessonContentGenerated, reviewLocked },
      );
    case "activity_call_kill":
      return renderActivityScreen(
        screen,
        onStepComplete,
        (s, coach) => (
          <CallKillSimulator
            screen={s}
            onComplete={coach.onComplete}
            onWrong={() => {
              coach.onWrong();
              onWrong?.();
            }}
            onCorrect={() => {
              coach.onCorrect();
              onCorrect?.();
            }}
            showActivityPill={variant !== "admin"}
            variant={variant}
          />
        ),
        { variant, moduleId, courseId, onLessonContentGenerated, reviewLocked },
      );
    case "activity_objection_autopsy":
      return renderActivityScreen(
        screen,
        onStepComplete,
        (s, coach) => (
          <ObjectionAutopsy
            screen={s}
            onComplete={coach.onComplete}
            onWrong={coach.onWrong}
            onCorrect={coach.onCorrect}
            variant={variant}
          />
        ),
        { variant, moduleId, courseId, onLessonContentGenerated, reviewLocked },
      );
    case "activity_qualification_funnel":
      return renderActivityScreen(
        screen,
        onStepComplete,
        (s, coach) => (
          <QualificationFunnel
            screen={s}
            onComplete={coach.onComplete}
            onWrong={() => {
              coach.onWrong();
              onWrong?.();
            }}
            onCorrect={() => {
              coach.onCorrect();
              onCorrect?.();
            }}
          />
        ),
        { variant, moduleId, courseId, onLessonContentGenerated, reviewLocked },
      );
    case "activity_linkedin_autopsy":
      return renderActivityScreen(
        screen,
        onStepComplete,
        (s, coach) => (
          <LinkedInAutopsy
            screen={s}
            onComplete={coach.onComplete}
            onWrong={coach.onWrong}
            onCorrect={coach.onCorrect}
            variant={variant}
          />
        ),
        { variant, moduleId, courseId, onLessonContentGenerated, reviewLocked },
      );
    case "activity_personality_jukebox":
      return renderActivityScreen(
        screen,
        onStepComplete,
        (s, coach) => (
          <ActivityPersonalityJukebox
            screen={s}
            onComplete={coach.onComplete}
            onWrong={coach.onWrong}
            onCorrect={coach.onCorrect}
            variant={variant}
          />
        ),
        { variant, moduleId, courseId, onLessonContentGenerated, reviewLocked },
      );
    case "activity_iceberg_dig":
      return renderActivityScreen(
        screen,
        onStepComplete,
        (s, coach) => (
          <ActivityIcebergDig
            screen={s}
            onComplete={coach.onComplete}
            onWrong={() => {
              coach.onWrong();
              onWrong?.();
            }}
            onCorrect={() => {
              coach.onCorrect();
              onCorrect?.();
            }}
            variant={variant}
          />
        ),
        { variant, moduleId, courseId, onLessonContentGenerated, reviewLocked },
      );
    case "activity_push_or_pause":
      return renderActivityScreen(
        screen,
        onStepComplete,
        (s, coach) => (
          <ActivityPushOrPause
            screen={s}
            onComplete={coach.onComplete}
            onWrong={coach.onWrong}
            onCorrect={coach.onCorrect}
          />
        ),
        { variant, moduleId, courseId, onLessonContentGenerated, reviewLocked },
      );
    case "activity_wire_tap":
      return renderActivityScreen(
        screen,
        onStepComplete,
        (s, coach) => (
          <ActivityWireTap screen={s} onComplete={coach.onComplete} variant={variant} />
        ),
        { variant, moduleId, courseId, onLessonContentGenerated, reviewLocked },
      );
    case "activity_conversation_mix":
      return renderActivityScreen(
        screen,
        onStepComplete,
        (s, coach) => (
          <ActivityConversationMix
            screen={s}
            onComplete={coach.onComplete}
            onWrong={coach.onWrong}
            onCorrect={coach.onCorrect}
            variant={variant}
          />
        ),
        { variant, moduleId, courseId, onLessonContentGenerated, reviewLocked },
      );
    case "checkpoint_fill_blank":
      return (
        <FillInTheBlankCheckpoint
          screen={screen as FillBlankScreen}
          onComplete={onStepComplete}
          variant={variant}
          moduleId={moduleId}
        />
      );
    case "checkpoint_predict_reveal":
      return (
        <PredictThenRevealCheckpoint
          screen={screen as PredictRevealScreen}
          onComplete={onStepComplete}
          variant={variant}
          moduleId={moduleId}
        />
      );
    case "checkpoint_traffic_light":
      return (
        <TrafficLightCheckpoint
          screen={screen as TrafficLightScreen}
          onComplete={onStepComplete}
          variant={variant}
          moduleId={moduleId}
        />
      );
    case "checkpoint_rank_priority":
      return (
        <RankByPriorityCheckpoint
          screen={screen as RankPriorityScreen}
          onComplete={onStepComplete}
          variant={variant}
          moduleId={moduleId}
        />
      );
    case "checkpoint_build_response":
      return (
        <BuildTheResponseCheckpoint
          screen={screen as BuildResponseScreen}
          onComplete={onStepComplete}
          variant={variant}
          moduleId={moduleId}
        />
      );
    case "checkpoint_tune_the_line":
      return (
        <TuneTheLineCheckpoint
          screen={screen as TuneTheLineScreen}
          onComplete={onStepComplete}
          variant={variant}
          moduleId={moduleId}
        />
      );
    case "checkpoint_circle_category":
      return (
        <CircleTheCategoryCheckpoint
          screen={screen as CircleCategoryScreen}
          onComplete={onStepComplete}
          variant={variant}
          moduleId={moduleId}
        />
      );
    case "checkpoint_mcq":
      return (
        <McqCheckpoint
          screen={screen as McqScreen}
          onComplete={onStepComplete}
          variant={variant}
          moduleId={moduleId}
        />
      );
    case "checkpoint_true_false":
      return (
        <TrueFalseCheckpoint
          screen={screen as TrueFalseScreen}
          onComplete={onStepComplete}
          variant={variant}
          moduleId={moduleId}
        />
      );
    case "checkpoint_type_answer":
      return (
        <TypeAnswerCheckpoint
          screen={screen as TypeAnswerScreen}
          onComplete={onStepComplete}
          variant={variant}
          moduleId={moduleId}
        />
      );
    case "arena_intro":
      return <ArenaIntro screen={screen} onComplete={onStepComplete} />;
    case "situation_brief":
    case "situation_brief_2":
      return (
        <SituationBrief
          screen={screen}
          onComplete={onStepComplete}
          onContinue={onContinue}
        />
      );
    case "arena_call":
      return <ArenaCall screen={screen} onComplete={onStepComplete} />;
    case "arena_mentor":
      return (
        <ArenaMentor
          screen={screen}
          onComplete={onStepComplete}
          moduleId={moduleId ?? ""}
          previewInteractive={previewInteractive}
        />
      );
    case "module_practice_call":
      return (
        <ModulePracticeCall
          screen={screen}
          moduleId={moduleId}
          preview={preview}
          onRegisterStartCall={onRegisterPracticeStartCall}
          onRegisterAbort={onRegisterPracticeAbort}
          onUiPhaseChange={onPracticeUiPhaseChange}
          onPracticeCallFinished={onPracticeCallFinished}
          onComplete={() => {
            onContinue?.();
          }}
        />
      );
    case "module_assessment":
      // No coach mascot / PracticeActivityHost — assessment is voice-only.
      return (
        <ModuleAssessment
          screen={screen}
          moduleId={moduleId}
          preview={preview}
          onAssessmentCallFinished={onModuleAssessmentCallFinished}
          onRegisterStartCall={onRegisterAssessmentStartCall}
          onRegisterAbort={onRegisterAssessmentAbort}
          onUiPhaseChange={onAssessmentUiPhaseChange}
          onComplete={() => {
            onContinue?.();
          }}
        />
      );
    case "module_assessment_report":
      // No coach mascot — debrief report only.
      return (
        <ModuleAssessmentReport
          screen={screen}
          moduleId={moduleId}
          preview={preview}
          sessionIdFromFlow={moduleAssessmentSessionId}
          onComplete={() => {
            onContinue?.();
          }}
        />
      );
    case "complete":
      return <CompleteScreen screen={screen} preview={preview} onContinue={onContinue} />;
    default:
      return (
        <div className="mx-auto w-full max-w-lg px-6 py-12 text-center">
          <p className="text-sm font-medium text-[color:var(--t1)]">
            This lesson step isn’t supported yet.
          </p>
          <p className="mt-2 text-xs text-[color:var(--t2)]">
            Block type: <code className="font-mono">{screen.type}</code>
          </p>
        </div>
      );
  }
}
