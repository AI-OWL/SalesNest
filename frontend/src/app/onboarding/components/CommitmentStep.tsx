'use client';

import { Checkbox } from '@/components/ui/checkbox';
import { Button } from '@/components/ui/button';

interface CommitmentStepProps {
  accepted: boolean;
  onAcceptChange: (accepted: boolean) => void;
  onComplete: () => void;
  loading?: boolean;
}

const commitments = [
  'I will practice at least 3 times per week',
  'I will review my session feedback after each practice',
  'I will apply what I learn to real conversations',
];

export function CommitmentStep({
  accepted,
  onAcceptChange,
  onComplete,
  loading = false,
}: CommitmentStepProps) {
  return (
    <div className="space-y-6">
      <div>
        <h2 className="text-lg font-semibold text-foreground">
          Your Commitment
        </h2>
        <p className="text-sm text-muted-foreground mt-1">
          Sales improvement takes practice. Commit to getting better.
        </p>
      </div>

      <div className="space-y-4 rounded-lg border border-border p-4 bg-surface">
        {commitments.map((text, idx) => (
          <div key={idx} className="flex items-start gap-3">
            <div className="flex h-5 w-5 items-center justify-center rounded-full bg-primary/10 text-primary text-xs font-bold mt-0.5">
              {idx + 1}
            </div>
            <p className="text-sm text-foreground">{text}</p>
          </div>
        ))}
      </div>

      <div className="flex items-center gap-3 pt-2">
        <Checkbox
          id="commitment"
          checked={accepted}
          onCheckedChange={(checked) => onAcceptChange(checked === true)}
        />
        <label
          htmlFor="commitment"
          className="text-sm text-foreground cursor-pointer"
        >
          I commit to improving my sales skills
        </label>
      </div>

      <Button
        onClick={onComplete}
        disabled={!accepted || loading}
        className="w-full"
        size="lg"
      >
        {loading ? 'Setting up your Nest...' : 'Complete Setup'}
      </Button>
    </div>
  );
}
