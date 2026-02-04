/**
 * Hatch Placement Store
 *
 * Manages state for the placement assessment flow.
 * Follows the same Zustand pattern as hatchAdminStore.ts.
 */

import { create } from 'zustand';
import {
  type PlacementConfig,
  type PlacementAttempt,
  type QuizSubmitResult,
  type CallStartResult,
  type CallCompleteResult,
  type PlacementCompleteResult,
  type PlacementResults,
  getPlacementConfig,
  getPlacementAttempt,
  startPlacement,
  submitQuiz,
  startPlacementCall,
  completePlacementCall,
  completePlacement,
  getPlacementResults,
} from '@/features/hatch-placement/api';

type PlacementStep = 'landing' | 'quiz' | 'calls' | 'results';

interface HatchPlacementState {
  // Data
  config: PlacementConfig | null;
  attempt: PlacementAttempt | null;
  quizResult: QuizSubmitResult | null;
  currentCallResult: CallStartResult | null;
  placementResult: PlacementCompleteResult | null;
  results: PlacementResults | null;

  // Quiz state
  quizAnswers: Record<number, number>;
  currentQuestionIndex: number;

  // Call state
  currentScenarioIndex: number;

  // Navigation
  currentStep: PlacementStep;

  // UI state
  loading: boolean;
  submitting: boolean;
  generating: boolean;
  error: string | null;
  initialized: boolean;

  // Actions - Config
  fetchConfig: () => Promise<void>;

  // Actions - Attempt lifecycle
  initialize: () => Promise<void>;
  startPlacement: (enrollmentId: string) => Promise<boolean>;
  skipPlacement: () => void;

  // Actions - Quiz
  setQuizAnswer: (questionIndex: number, selectedOption: number) => void;
  nextQuestion: () => void;
  prevQuestion: () => void;
  goToQuestion: (index: number) => void;
  submitQuiz: () => Promise<QuizSubmitResult | null>;

  // Actions - Calls
  startCall: (scenarioIndex: number) => Promise<CallStartResult | null>;
  completeCall: (
    scenarioIndex: number,
    trainingSessionId: string
  ) => Promise<CallCompleteResult | null>;
  nextScenario: () => void;

  // Actions - Complete
  completePlacement: () => Promise<PlacementCompleteResult | null>;
  fetchResults: () => Promise<void>;

  // Actions - UI
  setStep: (step: PlacementStep) => void;
  clearError: () => void;
  reset: () => void;
}

const initialState = {
  config: null,
  attempt: null,
  quizResult: null,
  currentCallResult: null,
  placementResult: null,
  results: null,
  quizAnswers: {},
  currentQuestionIndex: 0,
  currentScenarioIndex: 0,
  currentStep: 'landing' as PlacementStep,
  loading: false,
  submitting: false,
  generating: false,
  error: null,
  initialized: false,
};

export const useHatchPlacementStore = create<HatchPlacementState>((set, get) => ({
  ...initialState,

  // --- Config ---

  fetchConfig: async () => {
    set({ loading: true, error: null });
    try {
      const result = await getPlacementConfig();
      if (result.status === 404) {
        set({ config: null, loading: false });
        return;
      }
      if (result.error) {
        set({ error: result.error, loading: false });
        return;
      }
      set({ config: result.data, loading: false });
    } catch {
      set({ error: 'Failed to load placement config', loading: false });
    }
  },

  // --- Attempt Lifecycle ---

  initialize: async () => {
    const { initialized, loading } = get();
    if (initialized || loading) return;
    set({ loading: true, error: null });
    try {
      // Load config and attempt in parallel
      const [configResult, attemptResult] = await Promise.all([
        getPlacementConfig(),
        getPlacementAttempt(),
      ]);

      const config = configResult.error ? null : configResult.data;
      const attempt = attemptResult.error ? null : attemptResult.data;

      // Determine step based on attempt state
      let currentStep: PlacementStep = 'landing';
      if (attempt) {
        if (attempt.status === 'completed') {
          currentStep = 'results';
        } else if (!attempt.quiz_submitted) {
          currentStep = 'quiz';
        } else if (
          attempt.calls_completed < (config?.call_scenarios?.length ?? 3)
        ) {
          currentStep = 'calls';
        } else {
          currentStep = 'results';
        }
      }

      set({
        config,
        attempt,
        currentStep,
        currentScenarioIndex: attempt?.calls_completed ?? 0,
        loading: false,
        initialized: true,
      });
    } catch {
      set({
        error: 'Failed to initialize placement',
        loading: false,
        initialized: true,
      });
    }
  },

  startPlacement: async (enrollmentId: string) => {
    set({ submitting: true, error: null });
    try {
      const result = await startPlacement({ enrollment_id: enrollmentId });
      if (result.error) {
        set({ error: result.error, submitting: false });
        return false;
      }
      set({
        attempt: result.data,
        currentStep: 'quiz',
        currentQuestionIndex: 0,
        quizAnswers: {},
        submitting: false,
      });
      return true;
    } catch {
      set({ error: 'Failed to start placement', submitting: false });
      return false;
    }
  },

  skipPlacement: () => {
    // User chose to skip placement and start from beginning
    set({ currentStep: 'results' });
  },

  // --- Quiz ---

  setQuizAnswer: (questionIndex: number, selectedOption: number) => {
    set((state) => ({
      quizAnswers: { ...state.quizAnswers, [questionIndex]: selectedOption },
    }));
  },

  nextQuestion: () => {
    set((state) => ({
      currentQuestionIndex: state.currentQuestionIndex + 1,
    }));
  },

  prevQuestion: () => {
    set((state) => ({
      currentQuestionIndex: Math.max(0, state.currentQuestionIndex - 1),
    }));
  },

  goToQuestion: (index: number) => {
    set({ currentQuestionIndex: index });
  },

  submitQuiz: async () => {
    const { quizAnswers } = get();
    set({ submitting: true, error: null });
    try {
      const answers = Object.entries(quizAnswers).map(([idx, selected]) => ({
        question_index: parseInt(idx),
        selected,
      }));
      const result = await submitQuiz({ answers });
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({
        quizResult: result.data,
        currentStep: 'calls',
        currentScenarioIndex: 0,
        submitting: false,
      });
      // Refresh attempt
      const attemptResult = await getPlacementAttempt();
      if (attemptResult.data) {
        set({ attempt: attemptResult.data });
      }
      return result.data;
    } catch {
      set({ error: 'Failed to submit quiz', submitting: false });
      return null;
    }
  },

  // --- Calls ---

  startCall: async (scenarioIndex: number) => {
    set({ submitting: true, error: null });
    try {
      const result = await startPlacementCall(scenarioIndex);
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({ currentCallResult: result.data, submitting: false });
      return result.data;
    } catch {
      set({ error: 'Failed to start placement call', submitting: false });
      return null;
    }
  },

  completeCall: async (
    scenarioIndex: number,
    trainingSessionId: string
  ) => {
    set({ submitting: true, error: null });
    try {
      const result = await completePlacementCall(scenarioIndex, {
        training_session_id: trainingSessionId,
      });
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({ currentCallResult: null, submitting: false });
      // Refresh attempt
      const attemptResult = await getPlacementAttempt();
      if (attemptResult.data) {
        set({ attempt: attemptResult.data });
      }
      return result.data;
    } catch {
      set({ error: 'Failed to complete placement call', submitting: false });
      return null;
    }
  },

  nextScenario: () => {
    const { currentScenarioIndex, config } = get();
    const totalScenarios = config?.call_scenarios?.length ?? 3;
    if (currentScenarioIndex + 1 >= totalScenarios) {
      // All calls done, move to complete
      set({ currentStep: 'results' });
    } else {
      set({ currentScenarioIndex: currentScenarioIndex + 1 });
    }
  },

  // --- Complete ---

  completePlacement: async () => {
    set({ submitting: true, error: null });
    try {
      const result = await completePlacement();
      if (result.error) {
        set({ error: result.error, submitting: false });
        return null;
      }
      set({
        placementResult: result.data,
        currentStep: 'results',
        submitting: false,
      });
      return result.data;
    } catch {
      set({ error: 'Failed to complete placement', submitting: false });
      return null;
    }
  },

  fetchResults: async () => {
    set({ loading: true, error: null });
    try {
      const result = await getPlacementResults();
      if (result.error) {
        set({ error: result.error, loading: false });
        return;
      }
      set({ results: result.data, loading: false });
    } catch {
      set({ error: 'Failed to load results', loading: false });
    }
  },

  // --- UI ---

  setStep: (step: PlacementStep) => set({ currentStep: step }),
  clearError: () => set({ error: null }),
  reset: () => set(initialState),
}));
