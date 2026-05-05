'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { HatchPageHeader } from '@/components/hatch/HatchPageHeader';
import { hatchSectionSurface } from '@/components/hatch/hatchUiTokens';
import { HatchFullPageSkeleton } from '@/components/hatch/HatchFullPageSkeleton';

export default function CompletionRulesPage() {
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

  const [mustCompleteAll, setMustCompleteAll] = useState(true);
  const [canSkipOptional, setCanSkipOptional] = useState(false);
  const [canRetryFailed, setCanRetryFailed] = useState(true);

  useEffect(() => {
    fetchHatchConfig();
  }, [fetchHatchConfig]);

  useEffect(() => {
    if (hatchConfig) {
      setMustCompleteAll(hatchConfig.must_complete_all_modules ?? true);
      setCanSkipOptional(hatchConfig.can_skip_optional ?? false);
      setCanRetryFailed(hatchConfig.can_retry_failed ?? true);
    }
  }, [hatchConfig]);

  const handleSave = async () => {
    clearError();
    const success = await saveHatchConfig({
      must_complete_all_modules: mustCompleteAll,
      can_skip_optional: canSkipOptional,
      can_retry_failed: canRetryFailed,
    });
    if (success) {
      router.push('/hatch/admin/training-structure');
    }
  };

  if (loading && !hatchConfig) {
    return (
      <div className="py-10">
        <HatchFullPageSkeleton page="Completion rules" detail="loading training program configuration" />
      </div>
    );
  }

  return (
    <div className="max-w-2xl space-y-8">
      <HatchPageHeader
        badge="Rules"
        title="Completion rules"
        description="Configure how new reps progress through the training program."
      />

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="space-y-6">
        {/* Must Complete All Modules */}
        <div className={hatchSectionSurface('flex items-center justify-between p-4')}>
          <div>
            <Label className="text-base font-medium">
              Must Complete All Modules
            </Label>
            <p className="text-sm text-muted-foreground mt-0.5">
              Require new reps to finish every module before being marked complete.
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
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${
                mustCompleteAll ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Can Skip Optional */}
        <div className={hatchSectionSurface('flex items-center justify-between p-4')}>
          <div>
            <Label className="text-base font-medium">
              Can Skip Optional Modules
            </Label>
            <p className="text-sm text-muted-foreground mt-0.5">
              Allow new reps to skip modules marked as optional.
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
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${
                canSkipOptional ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>

        {/* Can Retry Failed */}
        <div className={hatchSectionSurface('flex items-center justify-between p-4')}>
          <div>
            <Label className="text-base font-medium">
              Can Retry Failed Modules
            </Label>
            <p className="text-sm text-muted-foreground mt-0.5">
              Allow new reps to retry modules they didn&apos;t pass.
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
            <span
              className={`inline-block h-4 w-4 transform rounded-full bg-card transition-transform ${
                canRetryFailed ? 'translate-x-6' : 'translate-x-1'
              }`}
            />
          </button>
        </div>
      </div>

      <div className="flex gap-3 pt-4 border-t border-border">
        <Button onClick={handleSave} disabled={saving}>
          {saving ? (
            <span className="sn-sk-circle mr-2 inline-block h-4 w-4 shrink-0" aria-hidden />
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
