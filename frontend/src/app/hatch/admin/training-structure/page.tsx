'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { TrainingDurationCard } from '@/features/hatch-admin/components/TrainingDurationCard';
import { TrainingMixSlider } from '@/features/hatch-admin/components/TrainingMixSlider';

type Duration = 'fast_track' | 'standard' | 'deep_ramp';

export default function TrainingStructurePage() {
  const router = useRouter();
  const {
    hatchConfig,
    loading,
    saving,
    error,
    fetchHatchConfig,
    saveHatchConfig,
    clearError,
  } = useHatchAdminStore();

  const [duration, setDuration] = useState<Duration>('standard');
  const [mix, setMix] = useState({ reading: 30, ai_calls: 40, quizzes: 30 });
  const [minAiCalls, setMinAiCalls] = useState(5);
  const [minPassingScore, setMinPassingScore] = useState(70);
  const [mustCompleteAll, setMustCompleteAll] = useState(true);
  const [canSkipOptional, setCanSkipOptional] = useState(false);
  const [canRetryFailed, setCanRetryFailed] = useState(true);

  useEffect(() => {
    fetchHatchConfig();
  }, [fetchHatchConfig]);

  useEffect(() => {
    if (hatchConfig) {
      setDuration((hatchConfig.training_duration as Duration) || 'standard');
      setMix(
        hatchConfig.training_mix || { reading: 30, ai_calls: 40, quizzes: 30 },
      );
      setMinAiCalls(hatchConfig.min_ai_calls ?? 5);
      setMinPassingScore(hatchConfig.min_passing_score ?? 70);
      setMustCompleteAll(hatchConfig.must_complete_all_modules ?? true);
      setCanSkipOptional(hatchConfig.can_skip_optional ?? false);
      setCanRetryFailed(hatchConfig.can_retry_failed ?? true);
    }
  }, [hatchConfig]);

  const handleSave = async () => {
    clearError();
    const success = await saveHatchConfig({
      training_duration: duration,
      training_mix: mix,
      min_ai_calls: minAiCalls,
      min_passing_score: minPassingScore,
      must_complete_all_modules: mustCompleteAll,
      can_skip_optional: canSkipOptional,
      can_retry_failed: canRetryFailed,
    });
    if (success) {
      router.push('/hatch/admin/course/create');
    }
  };

  if (loading && !hatchConfig) {
    return (
      <div className="flex items-center justify-center py-20">
        <Loader2 className="w-8 h-8 animate-spin text-muted-foreground" />
      </div>
    );
  }

  return (
    <div className="space-y-8 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-foreground">
          Configure Training
        </h1>
        <p className="text-muted-foreground mt-1">
          Set completion rules, training duration, content mix, and pacing.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Completion Rules */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">
          Completion Rules
        </h2>
        <div className="space-y-3">
          <div className="flex items-center justify-between p-4 rounded-xl bg-card border border-border">
            <div>
              <Label className="text-base font-medium">Must Complete All Modules</Label>
              <p className="text-sm text-muted-foreground mt-0.5">
                Require new hires to finish every module before being marked complete.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={mustCompleteAll}
              onClick={() => setMustCompleteAll(!mustCompleteAll)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                mustCompleteAll ? 'bg-primary' : 'bg-muted'
              }`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${
                mustCompleteAll ? 'translate-x-6' : 'translate-x-1'
              }`} />
            </button>
          </div>
          <div className="flex items-center justify-between p-4 rounded-xl bg-card border border-border">
            <div>
              <Label className="text-base font-medium">Can Skip Optional Modules</Label>
              <p className="text-sm text-muted-foreground mt-0.5">
                Allow new hires to skip modules marked as optional.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={canSkipOptional}
              onClick={() => setCanSkipOptional(!canSkipOptional)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                canSkipOptional ? 'bg-primary' : 'bg-muted'
              }`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${
                canSkipOptional ? 'translate-x-6' : 'translate-x-1'
              }`} />
            </button>
          </div>
          <div className="flex items-center justify-between p-4 rounded-xl bg-card border border-border">
            <div>
              <Label className="text-base font-medium">Can Retry Failed Modules</Label>
              <p className="text-sm text-muted-foreground mt-0.5">
                Allow new hires to retry modules they didn&apos;t pass.
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={canRetryFailed}
              onClick={() => setCanRetryFailed(!canRetryFailed)}
              className={`relative inline-flex h-6 w-11 items-center rounded-full transition-colors ${
                canRetryFailed ? 'bg-primary' : 'bg-muted'
              }`}
            >
              <span className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${
                canRetryFailed ? 'translate-x-6' : 'translate-x-1'
              }`} />
            </button>
          </div>
        </div>
      </section>

      {/* Training Duration */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">
          Training Duration
        </h2>
        <div className="grid grid-cols-3 gap-4">
          {(['fast_track', 'standard', 'deep_ramp'] as Duration[]).map((d) => (
            <TrainingDurationCard
              key={d}
              duration={d}
              selected={duration === d}
              onSelect={() => setDuration(d)}
            />
          ))}
        </div>
      </section>

      {/* Training Mix */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">
          Training Mix
        </h2>
        <p className="text-sm text-muted-foreground">
          Set the distribution of training activities. AI Calls must be at least
          30%.
        </p>
        <TrainingMixSlider
          value={mix}
          onChange={setMix}
          minAiCalls={30}
        />
      </section>

      {/* Live Practice Requirements */}
      <section className="space-y-4">
        <h2 className="text-lg font-semibold text-foreground">
          Live Practice Requirements
        </h2>
        <div className="grid grid-cols-2 gap-4">
          <div className="space-y-2">
            <Label htmlFor="min_ai_calls">Minimum AI Calls</Label>
            <Input
              id="min_ai_calls"
              type="number"
              min={1}
              max={50}
              value={minAiCalls}
              onChange={(e) => setMinAiCalls(parseInt(e.target.value) || 1)}
            />
            <p className="text-xs text-muted-foreground">
              Number of AI practice calls required
            </p>
          </div>
          <div className="space-y-2">
            <Label htmlFor="min_passing_score">Minimum Passing Score</Label>
            <Input
              id="min_passing_score"
              type="number"
              min={0}
              max={100}
              value={minPassingScore}
              onChange={(e) =>
                setMinPassingScore(parseInt(e.target.value) || 0)
              }
            />
            <p className="text-xs text-muted-foreground">
              Score out of 100 to pass
            </p>
          </div>
        </div>
      </section>

      <div className="flex gap-3 pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : null}
          {saving ? 'Saving...' : 'Save & Continue'}
        </Button>
        <Button
          variant="outline"
          onClick={() => router.push('/hatch/admin/product-context')}
        >
          Back
        </Button>
      </div>
    </div>
  );
}
