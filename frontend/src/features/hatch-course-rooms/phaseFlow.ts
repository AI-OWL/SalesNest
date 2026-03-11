// Legacy phase-based flow helpers (ordering, gating) have been removed.
// PhaseFlow is now only used as an optional state bundle for a few legacy
// block cards (quick answer, interactive call, game plan, debrief).

export interface PhaseFlowState {
  currentPhase: number;
  coldAttempt: string;
  coldScore: number;
  callQuality: 'best' | 'ok' | 'weak' | null;
  gamePlanLines: { line1: string; line2: string };
  timerExpired: boolean;
}

export const initialPhaseFlowState: PhaseFlowState = {
  currentPhase: 1,
  coldAttempt: '',
  coldScore: 0,
  callQuality: null,
  gamePlanLines: { line1: '', line2: '' },
  timerExpired: false,
};

export interface PhaseFlowActions {
  setColdAttempt: (v: string) => void;
  setColdScore: (v: number) => void;
  setCallQuality: (v: PhaseFlowState['callQuality']) => void;
  setGamePlanLines: (v: PhaseFlowState['gamePlanLines']) => void;
  setTimerExpired: (v: boolean) => void;
}

// No-op helpers were previously exported from here:
// - buildOrderedBlocks
// - getLockedIndices
// - getSafeIndex
// - getNextPhaseAfterComplete
// They are no longer used now that the rooms feature uses screen-based flows.
