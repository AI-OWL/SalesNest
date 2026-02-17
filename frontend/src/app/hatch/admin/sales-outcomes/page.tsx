'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useHatchAdminStore } from '@/store/hatchAdminStore';
import { SalesOutcomeCard } from '@/features/hatch-admin/components/SalesOutcomeCard';

const OUTCOME_KEYS = [
  'clear_problem_articulation',
  'strong_discovery',
  'objections_handled',
  'buyer_engagement',
  'controlled_conversation_flow',
];

export default function SalesOutcomesPage() {
  const router = useRouter();
  const {
    hatchConfig,
    checklist,
    loading,
    saving,
    error,
    fetchHatchConfig,
    fetchChecklist,
    saveHatchConfig,
    clearError,
  } = useHatchAdminStore();

  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    fetchHatchConfig();
    fetchChecklist();
  }, [fetchHatchConfig, fetchChecklist]);

  useEffect(() => {
    if (hatchConfig?.sales_outcomes) {
      setSelected(hatchConfig.sales_outcomes);
    }
  }, [hatchConfig]);

  const toggleOutcome = (key: string) => {
    setSelected((prev) => {
      if (prev.includes(key)) {
        return prev.filter((k) => k !== key);
      }
      if (prev.length >= 3) return prev;
      return [...prev, key];
    });
  };

  const handleSave = async () => {
    clearError();
    if (selected.length < 2 || selected.length > 3) return;
    const success = await saveHatchConfig({ sales_outcomes: selected });
    if (success) {
      router.push('/hatch/admin/product-context');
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
      {/* Overall setup progress */}
      {checklist && (
        <div>
          <div className="flex items-center justify-between mb-2">
            <p className="text-sm font-medium text-muted-foreground">
              Step {checklist.completed_count + 1} of {checklist.total_count} — Sales Outcomes
            </p>
          </div>
          <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
            <motion.div
              className="h-full rounded-full bg-primary"
              initial={{ width: 0 }}
              animate={{
                width: `${checklist.total_count > 0 ? (checklist.completed_count / checklist.total_count) * 100 : 0}%`,
              }}
              transition={{ duration: 0.4, ease: 'easeOut' }}
            />
          </div>
        </div>
      )}

      <div>
        <h1 className="text-2xl font-bold text-foreground">Sales Outcomes</h1>
        <p className="text-muted-foreground mt-1">
          Select 2-3 key outcomes you want your reps to achieve during training.
        </p>
      </div>

      {error && (
        <div className="p-3 rounded-lg bg-destructive/10 border border-destructive/30 text-sm text-destructive">
          {error}
        </div>
      )}

      <div className="space-y-4">
        <p className="text-sm text-muted-foreground">
          Selected: {selected.length}/3 (minimum 2)
        </p>
        <div className="grid grid-cols-1 gap-4">
          {OUTCOME_KEYS.map((key) => (
            <SalesOutcomeCard
              key={key}
              outcomeKey={key}
              selected={selected.includes(key)}
              onToggle={() => toggleOutcome(key)}
            />
          ))}
        </div>
      </div>

      <div className="flex gap-3 pt-4 border-t border-border">
        <Button
          onClick={handleSave}
          disabled={saving || selected.length < 2 || selected.length > 3}
        >
          {saving ? (
            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
          ) : null}
          {saving ? 'Saving...' : 'Save & Continue'}
        </Button>
        <Button variant="outline" onClick={() => router.push('/hatch/admin/company-dna')}>
          Back
        </Button>
      </div>
    </div>
  );
}
