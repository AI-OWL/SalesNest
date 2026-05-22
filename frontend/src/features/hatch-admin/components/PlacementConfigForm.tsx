'use client';

import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { Badge } from '@/components/ui/badge';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  CheckCircle2,
  Loader2,
  Lock,
  Sparkles,
  ToggleLeft,
  ToggleRight,
} from 'lucide-react';
import {
  type PlacementConfig,
  type PlacementConfigInput,
  getPlacementConfig,
  savePlacementConfig,
  generatePlacementContent,
  setNeverSkipModules,
} from '@/features/hatch-placement/api';

interface PlacementConfigFormProps {
  className?: string;
}

export function PlacementConfigForm({ className }: PlacementConfigFormProps) {
  const [config, setConfig] = useState<PlacementConfig | null>(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [enabled, setEnabled] = useState(false);
  const [threshold, setThreshold] = useState(80);

  useEffect(() => {
    loadConfig();
  }, []);

  const loadConfig = async () => {
    setLoading(true);
    setError(null);
    const result = await getPlacementConfig();
    if (result.status === 404) {
      setConfig(null);
      setLoading(false);
      return;
    }
    if (result.error) {
      setError(result.error);
      setLoading(false);
      return;
    }
    setConfig(result.data);
    setEnabled(result.data?.enabled ?? false);
    setThreshold(Math.round((result.data?.placement_threshold ?? 0.8) * 100));
    setLoading(false);
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    const data: PlacementConfigInput = {
      enabled,
      placement_threshold: threshold / 100,
    };
    const result = await savePlacementConfig(data);
    if (result.error) {
      setError(result.error);
      setSaving(false);
      return;
    }
    setConfig(result.data);
    setSaving(false);
  };

  const handleGenerate = async () => {
    setGenerating(true);
    setError(null);
    const result = await generatePlacementContent();
    if (result.error) {
      setError(result.error);
      setGenerating(false);
      return;
    }
    setConfig(result.data);
    setGenerating(false);
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12">
        <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
      </div>
    );
  }

  const quizCount = config?.quiz_questions?.length ?? 0;
  const callCount = config?.call_scenarios?.length ?? 0;
  const neverSkipCount = config?.never_skip_module_ids?.length ?? 0;

  return (
    <div className={cn('space-y-6', className)}>
      <div>
        <h2 className="text-lg font-semibold text-foreground">
          Placement Assessment
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Allow experienced reps to skip modules they&apos;ve already mastered.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          {error}
        </div>
      )}

      {/* Toggle */}
      <div className="flex items-center justify-between p-4 rounded-lg border border-border bg-card">
        <div>
          <p className="font-medium text-foreground">Enable Placement</p>
          <p className="text-sm text-muted-foreground">
            New hires can take a placement assessment before starting the course
          </p>
        </div>
        <button
          onClick={() => setEnabled(!enabled)}
          className="text-2xl"
        >
          {enabled ? (
            <ToggleRight className="w-10 h-10 text-primary" />
          ) : (
            <ToggleLeft className="w-10 h-10 text-muted-foreground" />
          )}
        </button>
      </div>

      {/* Threshold */}
      <div className="space-y-2">
        <Label htmlFor="threshold">Skip Threshold (%)</Label>
        <div className="flex items-center gap-3">
          <Input
            id="threshold"
            type="number"
            min={50}
            max={100}
            value={threshold}
            onChange={(e) => setThreshold(parseInt(e.target.value) || 80)}
            className="w-24"
          />
          <span className="text-sm text-muted-foreground">
            Reps must score at least {threshold}% to skip a module
          </span>
        </div>
      </div>

      {/* Save */}
      <Button onClick={handleSave} disabled={saving}>
        {saving ? <Loader2 className="w-4 h-4 mr-2 animate-spin" /> : null}
        {saving ? 'Saving...' : 'Save Settings'}
      </Button>

      {/* Content generation */}
      {config && (
        <div className="space-y-4 pt-4 border-t border-border">
          <div className="flex items-center justify-between">
            <div>
              <p className="font-medium text-foreground">
                Assessment Content
              </p>
              <p className="text-sm text-muted-foreground">
                Hatch-generated quiz questions and call scenarios
              </p>
            </div>
            <Button
              variant="outline"
              onClick={handleGenerate}
              disabled={generating}
            >
              {generating ? (
                <Loader2 className="w-4 h-4 mr-2 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4 mr-2" />
              )}
              {generating ? 'Generating...' : 'Generate Content'}
            </Button>
          </div>

          {/* Content status */}
          <div className="grid grid-cols-3 gap-3">
            <div className="p-3 rounded-lg border border-border bg-card text-center">
              <p className="text-xl font-bold text-foreground">{quizCount}</p>
              <p className="text-xs text-muted-foreground">Quiz Questions</p>
            </div>
            <div className="p-3 rounded-lg border border-border bg-card text-center">
              <p className="text-xl font-bold text-foreground">{callCount}</p>
              <p className="text-xs text-muted-foreground">Call Scenarios</p>
            </div>
            <div className="p-3 rounded-lg border border-border bg-card text-center">
              <p className="text-xl font-bold text-foreground">
                {neverSkipCount}
              </p>
              <p className="text-xs text-muted-foreground">
                Never-Skip Modules
              </p>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
