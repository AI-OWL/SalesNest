interface OnboardingProgressProps {
  step: number;
  totalSteps: number;
  pathLabel?: string;
}

export function OnboardingProgress({
  step,
  totalSteps,
  pathLabel,
}: OnboardingProgressProps) {
  const percent = (step / totalSteps) * 100;

  return (
    <div className="mb-6">
      <div className="flex justify-between text-xs text-muted-foreground mb-1">
        <span>
          {pathLabel ? `${pathLabel} — ` : ''}Step {step} of {totalSteps}
        </span>
        <span>{Math.round(percent)}%</span>
      </div>
      <div className="h-2 bg-muted rounded-full overflow-hidden">
        <div
          className="h-full bg-primary transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>
    </div>
  );
}
