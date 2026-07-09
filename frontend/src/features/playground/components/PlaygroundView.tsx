'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { RefreshCw, AlertCircle, ArrowRight } from 'lucide-react';
import { useAuthStore } from '@/store/authStore';
import {
  getPlaygroundScenarios,
  generatePlaygroundScenarios,
  startPlaygroundSession,
  type PlaygroundScenario,
} from '../api';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';
import { ScenarioGrid } from './ScenarioGrid';
import { CustomScenarioInput } from './CustomScenarioInput';
import { CallDirectionSelector, type CallDirection } from '@/features/training/components/CallDirectionSelector';
import { TrainingCaseSelector, type TrainingCallCase } from '@/features/training/components/TrainingCaseSelector';
import { ScenarioPreviewDialog } from '@/features/training/components/ScenarioPreviewDialog';
import { PracticeVoiceCallOverlay } from '@/features/training/components/PracticeVoiceCallOverlay';

export function PlaygroundView() {
  const router = useRouter();
  const { getToken } = useAuthStore();

  const [scenarios, setScenarios] = useState<PlaygroundScenario[]>([]);
  const [callPracticeDirection, setCallPracticeDirection] = useState<CallDirection>('outbound');
  const [trainingPracticeCase, setTrainingPracticeCase] = useState<TrainingCallCase>('typical');
  const [hasCompanyDna, setHasCompanyDna] = useState(true);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [previewScenario, setPreviewScenario] = useState<PlaygroundScenario | null>(null);
  const [previewStarting, setPreviewStarting] = useState(false);
  const [activeCallSessionId, setActiveCallSessionId] = useState<string | null>(null);
  const [callToken, setCallToken] = useState<string | null>(null);

  const beginPracticeCall = useCallback(async (sessionId: string) => {
    const token = await getToken();
    if (!token) return;
    setCallToken(token);
    setActiveCallSessionId(sessionId);
  }, [getToken]);

  const fetchScenarios = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = await getToken();
      if (!token) return;
      const data = await getPlaygroundScenarios(token);
      setScenarios(data.scenarios);
      setHasCompanyDna(data.has_company_dna);

      // Auto-generate if Company DNA exists but no scenarios yet
      if (data.scenarios.length === 0 && data.has_company_dna) {
        setGenerating(true);
        const generated = await generatePlaygroundScenarios(token);
        setScenarios(generated.scenarios);
        setHasCompanyDna(generated.has_company_dna);
        setGenerating(false);
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load scenarios');
      setGenerating(false);
    } finally {
      setLoading(false);
    }
  }, [getToken]);

  useEffect(() => {
    fetchScenarios();
  }, [fetchScenarios]);

  const handleGenerate = async () => {
    try {
      setGenerating(true);
      setError(null);
      const token = await getToken();
      if (!token) return;
      const data = await generatePlaygroundScenarios(token);
      setScenarios(data.scenarios);
      setHasCompanyDna(data.has_company_dna);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to generate scenarios');
    } finally {
      setGenerating(false);
    }
  };

  const handleConfirmPreviewStart = useCallback(async () => {
    if (!previewScenario) return;
    setPreviewStarting(true);
    try {
      const token = await getToken();
      if (!token) return;
      useVoiceSessionStore.getState().disconnect();
      const result = await startPlaygroundSession(
        {
          scenario_id: previewScenario.id,
          call_direction: callPracticeDirection,
          training_case: trainingPracticeCase,
        },
        token
      );
      setPreviewScenario(null);
      await beginPracticeCall(result.session_id);
    } finally {
      setPreviewStarting(false);
    }
  }, [previewScenario, getToken, beginPracticeCall, callPracticeDirection, trainingPracticeCase]);

  const openScenarioPreview = useCallback(async (scenario: PlaygroundScenario) => {
    setPreviewScenario(scenario);
  }, []);

  const handleCustomSubmit = async (prompt: string) => {
    const token = await getToken();
    if (!token) return;
    useVoiceSessionStore.getState().disconnect(); // Clear stale session state
    const result = await startPlaygroundSession(
      {
        custom_prompt: prompt,
        call_direction: callPracticeDirection,
        training_case: trainingPracticeCase,
      },
      token
    );
    await beginPracticeCall(result.session_id);
  };

  // No Company DNA — show setup prompt
  if (!loading && !hasCompanyDna && scenarios.length === 0) {
    return (
      <div className="space-y-6">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-start lg:gap-10">
          <div className="min-w-0 lg:pr-2">
            <CallDirectionSelector
              idPrefix="playground-dna"
              value={callPracticeDirection}
              onChange={setCallPracticeDirection}
              cardLayout="stacked"
            />
          </div>
          <div className="min-w-0 border-t border-border/60 pt-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
            <TrainingCaseSelector
              idPrefix="playground-dna-case"
              value={trainingPracticeCase}
              onChange={setTrainingPracticeCase}
              cardLayout="stacked"
            />
          </div>
        </div>
        <CustomScenarioInput onSubmit={handleCustomSubmit} />

        <div className="bg-card rounded-2xl border border-border shadow-card p-8 text-center">
          <AlertCircle className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <h3 className="text-sm font-bold text-foreground mb-1">
            Set up Company DNA for personalized scenarios
          </h3>
          <p className="text-xs text-muted-foreground mb-4 max-w-md mx-auto">
            Tell us about your company, product, and ideal customer so we can generate
            realistic buyer personas tailored to what you actually sell.
          </p>
          <button
            onClick={() => router.push('/hatch/admin/company-dna')}
            className="px-4 py-2.5 bg-primary rounded-xl text-white text-xs font-bold
              shadow-btn-3d transition-all duration-100 hover:brightness-110
              active:shadow-btn-3d-active active:translate-y-[3px]
              inline-flex items-center gap-1.5"
          >
            Set Up Company DNA
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
          <p className="text-[11px] text-muted-foreground mt-3">
            You can still use custom scenarios above without this setup.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6 not-italic font-sans">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-2 lg:items-start lg:gap-10">
        <div className="min-w-0 lg:pr-2">
          <CallDirectionSelector
            idPrefix="playground-main"
            value={callPracticeDirection}
            onChange={setCallPracticeDirection}
            cardLayout="stacked"
          />
        </div>
        <div className="min-w-0 border-t border-border/60 pt-8 lg:border-l lg:border-t-0 lg:pl-10 lg:pt-0">
          <TrainingCaseSelector
            idPrefix="playground-main-case"
            value={trainingPracticeCase}
            onChange={setTrainingPracticeCase}
            cardLayout="stacked"
          />
        </div>
      </div>
      <CustomScenarioInput onSubmit={handleCustomSubmit} />

      {/* Error state */}
      {error && (
        <div className="bg-destructive/5 border border-destructive/20 rounded-xl p-3 flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-destructive shrink-0" />
          <p className="text-xs text-destructive flex-1">{error}</p>
          <button
            onClick={fetchScenarios}
            className="text-xs font-bold text-destructive hover:underline shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Scenario grid */}
      <ScenarioGrid
        scenarios={scenarios}
        loading={loading || generating}
        onSelect={openScenarioPreview}
      />

      {/* Refresh link — only show when scenarios already loaded */}
      {!loading && !generating && scenarios.length > 0 && (
        <div className="flex justify-center">
          <button
            onClick={handleGenerate}
            disabled={generating}
            className="text-xs text-muted-foreground hover:text-foreground transition-colors
              flex items-center gap-1.5 disabled:opacity-60"
          >
            <RefreshCw className="w-3 h-3" />
            Refresh scenarios
          </button>
        </div>
      )}

      <ScenarioPreviewDialog
        scenario={previewScenario}
        open={previewScenario !== null}
        onOpenChange={(open) => {
          if (!open) setPreviewScenario(null);
        }}
        onStart={handleConfirmPreviewStart}
        starting={previewStarting}
      />

      <PracticeVoiceCallOverlay
        open={activeCallSessionId !== null}
        sessionId={activeCallSessionId ?? ''}
        token={callToken}
        mode="ai-practice"
        onClose={() => {
          setActiveCallSessionId(null);
          setCallToken(null);
        }}
      />
    </div>
  );
}
