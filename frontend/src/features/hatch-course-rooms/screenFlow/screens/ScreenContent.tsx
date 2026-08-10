"use client";

import type { Screen } from "../screenFlowTypes";
import { IntroCard } from "./IntroCard";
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
import { LessonVideo } from "./LessonVideo";
import { ModuleAssessment } from "./ModuleAssessment";
import type { ModuleAssessmentUiPhase } from "./ModuleAssessment";
import { ModuleAssessmentReport } from "./ModuleAssessmentReport";
import { renderActivityScreen } from "../renderActivityScreen";
import { isReadScreenType } from "../standardReadTypes";
import { normalizeReadPayload } from "../normalizeReadPayload";
import { StandardReadLesson } from "./StandardReadLesson";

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
  overviewProgressPercent?: number;
  /** Intro / immersive screens: return to editor or module map. */
  onBack?: () => void;
  backLabel?: string;
  /** In-module assessment → report handoff (admin / embedded learner shell). */
  moduleAssessmentSessionId?: string | null;
  onModuleAssessmentCallFinished?: (sessionId: string) => void;
  onRegisterAssessmentStartCall?: (start: (() => void) | null) => void;
  onRegisterAssessmentAbort?: (abort: (() => void) | null) => void;
  onAssessmentUiPhaseChange?: (phase: ModuleAssessmentUiPhase) => void;
}

export function ScreenContent({
  screen,
  onStepComplete,
  onWrong,
  onCorrect,
  onEnterBuilding,
  onContinue,
  moduleId,
  variant = "learner",
  preview = false,
  previewInteractive = false,
  moduleAssessmentSessionId,
  onModuleAssessmentCallFinished,
  onRegisterAssessmentStartCall,
  onRegisterAssessmentAbort,
  onAssessmentUiPhaseChange,
  onBack,
  backLabel,
  moduleIndex = null,
  totalModules = null,
  estimatedMinutes = null,
  overviewProgressPercent = 0,
}: ScreenContentProps) {
  if (isReadScreenType(screen.type)) {
    return (
      <StandardReadLesson
        payload={normalizeReadPayload(screen.type, screen.payload ?? {})}
        onComplete={onStepComplete}
        variant={variant}
      />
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
          moduleIndex={moduleIndex}
          totalModules={totalModules}
          estimatedMinutes={estimatedMinutes}
          progressPercent={overviewProgressPercent}
        />
      );
    case "note_icp_verify":
      return <NoteIcpVerify screen={screen} onComplete={onStepComplete} />;
    case "note_personality_adapt":
      return <NotePersonalityAdapt screen={screen} onComplete={onStepComplete} />;
    case "quiz":
      return <MCQ screen={screen} onComplete={onStepComplete} onWrong={onWrong} />;
    case "activity_so_what":
      return renderActivityScreen(screen, onStepComplete, (s) => (
        <SoWhatMachine
          screen={s}
          onComplete={onStepComplete}
          showActivityPill={variant !== "admin"}
        />
      ));
    case "activity_pitch_judge":
      return renderActivityScreen(screen, onStepComplete, (s) => (
        <PitchJudge screen={s} onComplete={onStepComplete} onWrong={onWrong} onCorrect={onCorrect} />
      ));
    case "activity_signal_decoder":
      return renderActivityScreen(screen, onStepComplete, (s) => (
        <SignalWireDecoder screen={s} onComplete={onStepComplete} />
      ));
    case "activity_call_kill":
      return renderActivityScreen(screen, onStepComplete, (s) => (
        <CallKillSimulator
          screen={s}
          onComplete={onStepComplete}
          onWrong={onWrong}
          showActivityPill={variant !== "admin"}
        />
      ));
    case "activity_objection_autopsy":
      return renderActivityScreen(screen, onStepComplete, (s) => (
        <ObjectionAutopsy screen={s} onComplete={onStepComplete} />
      ));
    case "activity_qualification_funnel":
      return renderActivityScreen(screen, onStepComplete, (s) => (
        <QualificationFunnel screen={s} onComplete={onStepComplete} onWrong={onWrong} />
      ));
    case "activity_linkedin_autopsy":
      return renderActivityScreen(screen, onStepComplete, (s) => (
        <LinkedInAutopsy screen={s} onComplete={onStepComplete} />
      ));
    case "activity_personality_jukebox":
      return renderActivityScreen(screen, onStepComplete, (s) => (
        <ActivityPersonalityJukebox screen={s} onComplete={onStepComplete} />
      ));
    case "activity_iceberg_dig":
      return renderActivityScreen(screen, onStepComplete, (s) => (
        <ActivityIcebergDig screen={s} onComplete={onStepComplete} onWrong={onWrong} />
      ));
    case "activity_push_or_pause":
      return renderActivityScreen(screen, onStepComplete, (s) => (
        <ActivityPushOrPause screen={s} onComplete={onStepComplete} />
      ));
    case "activity_wire_tap":
      return renderActivityScreen(screen, onStepComplete, (s) => (
        <ActivityWireTap screen={s} onComplete={onStepComplete} />
      ));
    case "activity_conversation_mix":
      return renderActivityScreen(screen, onStepComplete, (s) => (
        <ActivityConversationMix screen={s} onComplete={onStepComplete} />
      ));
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
    case "module_assessment":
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
    case "lesson_video":
      return (
        <LessonVideo
          screen={screen}
          preview={preview}
          onComplete={() => onStepComplete(true)}
        />
      );
    case "complete":
      return <CompleteScreen screen={screen} preview={preview} onContinue={onContinue} />;
    default:
      return null;
  }
}
