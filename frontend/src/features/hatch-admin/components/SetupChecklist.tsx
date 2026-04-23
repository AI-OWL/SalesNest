'use client';

import { Check, ChevronRight } from 'lucide-react';
import { motion } from 'framer-motion';
import { Button } from '@/components/ui/button';
import type { ChecklistData, ChecklistItemData } from '@/features/hatch-admin/api';

const stepDescriptions: Record<string, string> = {
  company_dna: 'Tell us about your company and what you sell. AI will build your profile.',
  product_context: 'Add your product details, value props, and common objections.',
  training_config: 'Set completion rules, training duration, content mix, and pacing.',
  generate_curriculum: 'Generate your AI training course based on your company data.',
  invite_new_hires: 'Invite reps to start their onboarding journey.',
};

interface SetupChecklistProps {
  checklist: ChecklistData;
  onNavigate: (route: string) => void;
}

export function SetupChecklist({ checklist, onNavigate }: SetupChecklistProps) {
  const { items, completed_count, total_count } = checklist;
  const sorted = [...items].sort((a, b) => a.order - b.order);
  const nextIncomplete = sorted.find((item) => !item.completed);
  const progressPercent = total_count > 0 ? (completed_count / total_count) * 100 : 0;

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="rounded-xl border border-border bg-card p-6 sm:p-8 overflow-visible"
    >
      {/* Header + Progress */}
      <div className="mb-6">
        <h2 className="text-xl font-bold text-foreground mb-1">Get your program ready</h2>
        <p className="text-sm text-muted-foreground mb-4">
          {completed_count} of {total_count} steps complete
        </p>
        <div className="h-2 w-full rounded-full bg-muted overflow-hidden">
          <motion.div
            className="h-full rounded-full bg-primary"
            initial={{ width: 0 }}
            animate={{ width: `${progressPercent}%` }}
            transition={{ duration: 0.6, ease: 'easeOut' }}
          />
        </div>
      </div>

      {/* Step list */}
      <div className="space-y-1">
        {sorted.map((item) => {
          const isNext = nextIncomplete?.key === item.key;
          return (
            <StepRow
              key={item.key}
              item={item}
              isNext={isNext}
              description={stepDescriptions[item.key] ?? ''}
              onNavigate={onNavigate}
            />
          );
        })}
      </div>
    </motion.div>
  );
}

function StepRow({
  item,
  isNext,
  description,
  onNavigate,
}: {
  item: ChecklistItemData;
  isNext: boolean;
  description: string;
  onNavigate: (route: string) => void;
}) {
  if (isNext) {
    return (
      <button
        onClick={() => onNavigate(item.route)}
        className="w-full text-left rounded-xl border border-primary/25 bg-primary/5 p-4 sm:p-5 transition-colors hover:bg-primary/10 hover:border-primary/40"
      >
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-semibold text-primary-foreground">
              {item.order}
            </span>
            <div className="min-w-0">
              <span className="text-sm font-semibold text-foreground block">{item.label}</span>
              {description && (
                <p className="mt-1 text-xs sm:text-sm text-muted-foreground leading-relaxed">
                  {description}
                </p>
              )}
            </div>
          </div>
          <Button size="sm" className="pointer-events-none shrink-0 h-8 text-xs">
            Start
            <ChevronRight className="ml-1 h-4 w-4" />
          </Button>
        </div>
      </button>
    );
  }

  if (item.completed) {
    return (
      <button
        onClick={() => onNavigate(item.route)}
        className="w-full text-left flex items-center gap-3 rounded-xl border border-border/80 bg-muted/20 p-4 transition-colors hover:bg-muted/40 opacity-90"
      >
        <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-emerald-500/15 text-emerald-600 dark:text-emerald-400">
          <Check className="h-4 w-4" />
        </span>
        <span className="text-sm text-muted-foreground">{item.label}</span>
      </button>
    );
  }

  // Future incomplete step
  return (
    <button
      onClick={() => onNavigate(item.route)}
      className="w-full text-left flex items-center gap-3 rounded-xl border border-border bg-card p-4 transition-colors hover:bg-muted/30"
    >
      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-border text-xs font-medium text-muted-foreground">
        {item.order}
      </span>
      <span className="text-sm text-muted-foreground">{item.label}</span>
    </button>
  );
}
