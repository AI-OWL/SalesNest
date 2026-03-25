'use client';

import { useEffect, useState, useCallback } from 'react';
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
import { filterScenariosByFocus } from '../focusFilter';

export interface PlaygroundViewProps {
  /** From `?focus=` on `/training/playground` — narrows the scenario grid */
  focusKey?: string | null;
}

export function PlaygroundView({ focusKey = null }: PlaygroundViewProps) {
  const router = useRouter();
  const { getToken } = useAuthStore();

  const [scenarios, setScenarios] = useState<PlaygroundScenario[]>([]);
  const [hasCompanyDna, setHasCompanyDna] = useState(true);
  const [loading, setLoading] = useState(true);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fetchScenarios = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const token = await getToken();
      if (!token) return;
      const data = await getPlaygroundScenarios(token);
      setScenarios(data.scenarios);
      setHasCompanyDna(data.has_company_dna);

      // Auto-generate presets when backend has org context but no scenarios yet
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

  const handleSelectScenario = async (scenarioId: string) => {
    const token = await getToken();
    if (!token) return;
    useVoiceSessionStore.getState().disconnect(); // Clear stale session state
    const result = await startPlaygroundSession({ scenario_id: scenarioId }, token);
    router.push(`/training/${result.session_id}`);
  };

  const handleCustomSubmit = async (prompt: string) => {
    const token = await getToken();
    if (!token) return;
    useVoiceSessionStore.getState().disconnect(); // Clear stale session state
    const result = await startPlaygroundSession({ custom_prompt: prompt }, token);
    router.push(`/training/${result.session_id}`);
  };

  // No preset scenarios yet — custom prompt still works
  if (!loading && !hasCompanyDna && scenarios.length === 0) {
    return (
      <div className="space-y-4">
        <CustomScenarioInput onSubmit={handleCustomSubmit} />

        <div className="bg-card rounded-2xl border border-border shadow-card p-8 text-center">
          <AlertCircle className="w-8 h-8 text-muted-foreground mx-auto mb-3" />
          <h3 className="text-sm font-bold text-foreground mb-1">
            No preset scenarios yet
          </h3>
          <p className="text-xs text-muted-foreground mb-4 max-w-md mx-auto">
            Describe your own buyer scenario above, or generate AI practice presets.
          </p>
          <button
            type="button"
            onClick={() => router.push('/ai-practice')}
            className="px-4 py-2.5 bg-primary rounded-xl text-white text-xs font-bold
              shadow-btn-3d transition-all duration-100 hover:brightness-110
              active:shadow-btn-3d-active active:translate-y-[3px]
              inline-flex items-center gap-1.5"
          >
            Open AI Practice
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>
    );
  }

  const filtered = filterScenariosByFocus(scenarios, focusKey || null);
  const showingAllBecauseNoMatch =
    Boolean(focusKey) && filtered.length === 0 && scenarios.length > 0;
  const displayedScenarios = showingAllBecauseNoMatch ? scenarios : filtered;

  return (
    <div className="space-y-4">
      {/* Custom scenario input */}
      <CustomScenarioInput onSubmit={handleCustomSubmit} />

      {focusKey && scenarios.length > 0 && (
        <p className="text-xs text-muted-foreground rounded-xl border border-border bg-muted/40 px-3 py-2">
          {showingAllBecauseNoMatch ? (
            <>
              No scenarios matched <span className="font-semibold text-foreground">{focusKey}</span>
              {' — showing all presets. '}
              <button
                type="button"
                className="font-semibold text-primary hover:underline"
                onClick={() => router.push('/training/playground')}
              >
                Clear focus
              </button>
            </>
          ) : (
            <>
              Filtered to <span className="font-semibold text-foreground">{focusKey}</span>
              {' · '}
              <button
                type="button"
                className="font-semibold text-primary hover:underline"
                onClick={() => router.push('/training/playground')}
              >
                Show all scenarios
              </button>
            </>
          )}
        </p>
      )}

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
        scenarios={displayedScenarios}
        loading={loading || generating}
        onSelect={handleSelectScenario}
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
    </div>
  );
}
