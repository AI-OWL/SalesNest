"use client";

import type {
  CompanyExamplesPayload,
  CompanyMissionValuesPayload,
  Screen,
} from "../screenFlowTypes";
import { IntroCard } from "./IntroCard";
import { ReadCard } from "./ReadCard";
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
import { ModuleAssessmentReport } from "./ModuleAssessmentReport";
import { CompanyWhoWeAreLesson } from "./CompanyWhoWeAreLesson";
import { CompanyExamplesLesson } from "./CompanyExamplesLesson";
import { CompanyMissionValuesLesson } from "./CompanyMissionValuesLesson";
import { IcpPersonalityLesson } from "./IcpPersonalityLesson";
import { isSalesRampReadScreenType } from "../salesRampReadTypes";
import { renderActivityScreen } from "../renderActivityScreen";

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
  /** Intro / immersive screens: return to editor or module map. */
  onBack?: () => void;
  backLabel?: string;
  /** In-module assessment → report handoff (admin / embedded learner shell). */
  moduleAssessmentSessionId?: string | null;
  onModuleAssessmentCallFinished?: (sessionId: string) => void;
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
  moduleAssessmentSessionId,
  onModuleAssessmentCallFinished,
  onBack,
  backLabel,
}: ScreenContentProps) {
  if (isSalesRampReadScreenType(screen.type)) {
    const rampPayload = screen.payload as CompanyMissionValuesPayload | CompanyExamplesPayload;
    if (screen.type.endsWith("_examples")) {
      return (
        <CompanyExamplesLesson
          screen={{
            type: "read_company_examples",
            id: screen.id,
            payload: rampPayload as CompanyExamplesPayload,
          }}
          onComplete={onStepComplete}
          variant={variant}
        />
      );
    }
    return (
      <CompanyMissionValuesLesson
        screen={{
          type: "read_company_mission_values",
          id: screen.id,
          payload: rampPayload as CompanyMissionValuesPayload,
        }}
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
          onBack={onBack}
          backLabel={backLabel}
        />
      );
    case "read": {
      const payload = screen.payload as unknown as Record<string, unknown>;
      if (Array.isArray(payload?.sections) && payload.sections.length > 0) {
        return (
          <CompanyMissionValuesLesson
            screen={{
              type: "read_company_mission_values",
              id: screen.id,
              payload: screen.payload as CompanyMissionValuesPayload,
            }}
            onComplete={onStepComplete}
            variant={variant}
          />
        );
      }
      if (Array.isArray(payload?.cards) && payload.cards.length > 0) {
        return (
          <CompanyExamplesLesson
            screen={{
              type: "read_company_examples",
              id: screen.id,
              payload: screen.payload as CompanyExamplesPayload,
            }}
            onComplete={onStepComplete}
            variant={variant}
          />
        );
      }
      return (
        <ReadCard
          screen={screen}
          onComplete={onStepComplete}
          showSectionTag={variant !== "admin"}
        />
      );
    }
    case "read_company_who_we_are":
      return <CompanyWhoWeAreLesson screen={screen} onComplete={onStepComplete} variant={variant} />;
    case "read_company_examples":
      return <CompanyExamplesLesson screen={screen} onComplete={onStepComplete} variant={variant} />;
    case "read_company_mission_values":
      return <CompanyMissionValuesLesson screen={screen} onComplete={onStepComplete} variant={variant} />;
    case "read_role_understanding":
    case "read_role_business_impact":
      return (
        <CompanyWhoWeAreLesson
          screen={{ type: "read_company_who_we_are", id: screen.id, payload: screen.payload }}
          onComplete={onStepComplete}
          variant={variant}
        />
      );
    case "read_role_examples":
    case "read_role_kpi_examples":
      return (
        <CompanyExamplesLesson
          screen={{ type: "read_company_examples", id: screen.id, payload: screen.payload }}
          onComplete={onStepComplete}
          variant={variant}
        />
      );
    case "read_role_performance":
      return (
        <CompanyMissionValuesLesson
          screen={{ type: "read_company_mission_values", id: screen.id, payload: screen.payload }}
          onComplete={onStepComplete}
          variant={variant}
        />
      );
    case "read_icp_prospect":
      return (
        <CompanyWhoWeAreLesson
          screen={{ type: "read_company_who_we_are", id: screen.id, payload: screen.payload }}
          onComplete={onStepComplete}
          variant={variant}
        />
      );
    case "read_icp_examples":
    case "read_icp_pain_examples":
    case "read_icp_motivation_examples":
      return (
        <CompanyExamplesLesson
          screen={{ type: "read_company_examples", id: screen.id, payload: screen.payload }}
          onComplete={onStepComplete}
          variant={variant}
        />
      );
    case "read_icp_pain":
    case "read_icp_emotions":
    case "read_icp_motivations":
    case "read_icp_communication":
      return (
        <CompanyMissionValuesLesson
          screen={{ type: "read_company_mission_values", id: screen.id, payload: screen.payload }}
          onComplete={onStepComplete}
          variant={variant}
        />
      );
    case "read_icp_personality_conscientious":
    case "read_icp_personality_dominant":
    case "read_icp_personality_influencer":
    case "read_icp_personality_skeptical":
    case "read_icp_personality_steady":
      return <IcpPersonalityLesson screen={screen} onComplete={onStepComplete} />;
    case "read_pitch_structure":
    case "read_pitch_practice_intro":
    case "read_pitch_delivery":
    case "read_pitch_delivery_practice":
    case "read_pitch_customer_focus":
    case "read_pitch_engagement_practice":
      return (
        <CompanyMissionValuesLesson
          screen={{ type: "read_company_mission_values", id: screen.id, payload: screen.payload }}
          onComplete={onStepComplete}
          variant={variant}
        />
      );
    case "read_pitch_examples":
    case "read_pitch_delivery_examples":
    case "read_pitch_customer_examples":
      return (
        <CompanyExamplesLesson
          screen={{ type: "read_company_examples", id: screen.id, payload: screen.payload }}
          onComplete={onStepComplete}
          variant={variant}
        />
      );
    case "read_personality_types":
      return (
        <ReadCard
          screen={{ type: "read", id: screen.id, payload: screen.payload }}
          onComplete={onStepComplete}
          showSectionTag={variant !== "admin"}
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
      return <ArenaMentor screen={screen} onComplete={onStepComplete} moduleId={moduleId ?? ''} />;
    case "module_assessment":
      return (
        <ModuleAssessment
          screen={screen}
          moduleId={moduleId}
          onAssessmentCallFinished={onModuleAssessmentCallFinished}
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
          sessionIdFromFlow={moduleAssessmentSessionId}
          onComplete={() => {
            onContinue?.();
          }}
        />
      );
    case "complete":
      return <CompleteScreen screen={screen} onContinue={onContinue} />;
    default:
      return null;
  }
}