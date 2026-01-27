'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ProtectedRoute } from '@/components/auth/ProtectedRoute';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Alert, AlertDescription } from '@/components/ui/alert';
import { Loader2, Target, ArrowRight, ArrowLeft, CheckCircle } from 'lucide-react';
import { savePersonalSetup } from '@/features/invitations/api';

const PERSONAL_GOALS = [
  'Close more deals',
  'Improve cold calling skills',
  'Handle objections better',
  'Build stronger client relationships',
  'Increase average deal size',
  'Shorten sales cycle',
  'Improve discovery calls',
  'Master product demos',
];

const FOCUS_AREAS = [
  'Prospecting',
  'Discovery & Qualification',
  'Product Knowledge',
  'Objection Handling',
  'Negotiation',
  'Closing Techniques',
  'Follow-up & Nurturing',
  'Presentation Skills',
];

const DESIRED_OUTCOMES = [
  'Hit quota consistently',
  'Get promoted to senior rep',
  'Build a reliable pipeline',
  'Earn top performer status',
  'Develop my own sales playbook',
  'Improve win rate',
  'Reduce ramp-up time',
  'Become a team mentor',
];

function CheckboxGroup({
  options,
  selected,
  onChange,
}: {
  options: string[];
  selected: string[];
  onChange: (selected: string[]) => void;
}) {
  const toggle = (option: string) => {
    if (selected.includes(option)) {
      onChange(selected.filter((s) => s !== option));
    } else {
      onChange([...selected, option]);
    }
  };

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
      {options.map((option) => {
        const isSelected = selected.includes(option);
        return (
          <button
            key={option}
            type="button"
            onClick={() => toggle(option)}
            className={`flex items-center gap-3 p-3 rounded-lg border text-left text-sm transition-all ${
              isSelected
                ? 'border-primary bg-primary/5 text-foreground'
                : 'border-border bg-background text-muted-foreground hover:border-primary/50'
            }`}
          >
            <div
              className={`flex h-5 w-5 shrink-0 items-center justify-center rounded border ${
                isSelected
                  ? 'border-primary bg-primary text-white'
                  : 'border-border'
              }`}
            >
              {isSelected && <CheckCircle className="h-3 w-3" />}
            </div>
            {option}
          </button>
        );
      })}
    </div>
  );
}

const STEPS = [
  {
    title: 'Personal Goals',
    description: 'What do you want to achieve?',
    key: 'personal_goals' as const,
    options: PERSONAL_GOALS,
  },
  {
    title: 'Focus Areas',
    description: 'Where do you want to improve?',
    key: 'focus_areas' as const,
    options: FOCUS_AREAS,
  },
  {
    title: 'Desired Outcomes',
    description: 'What does success look like for you?',
    key: 'desired_outcomes' as const,
    options: DESIRED_OUTCOMES,
  },
];

function PersonalSetupContent() {
  const router = useRouter();
  const [step, setStep] = useState(0);
  const [selections, setSelections] = useState<Record<string, string[]>>({
    personal_goals: [],
    focus_areas: [],
    desired_outcomes: [],
  });
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const currentStep = STEPS[step];
  const isLast = step === STEPS.length - 1;

  const handleNext = async () => {
    if (isLast) {
      setSubmitting(true);
      setError(null);
      const result = await savePersonalSetup({
        personal_goals: selections.personal_goals,
        focus_areas: selections.focus_areas,
        desired_outcomes: selections.desired_outcomes,
      });

      if (result.error) {
        setError(result.error);
        setSubmitting(false);
        return;
      }

      router.push('/dashboard');
    } else {
      setStep(step + 1);
    }
  };

  return (
    <div className="min-h-screen bg-gradient-surface flex items-center justify-center p-6">
      <Card className="w-full max-w-lg border-0" variant="elevated">
        <CardHeader className="text-center">
          <div className="flex items-center justify-center mb-2">
            <Target className="w-8 h-8 text-primary" />
          </div>
          <CardTitle>{currentStep.title}</CardTitle>
          <CardDescription>{currentStep.description}</CardDescription>
          <div className="flex gap-1 justify-center mt-3">
            {STEPS.map((_, i) => (
              <div
                key={i}
                className={`h-1.5 w-8 rounded-full ${
                  i <= step ? 'bg-primary' : 'bg-muted'
                }`}
              />
            ))}
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <CheckboxGroup
            options={currentStep.options}
            selected={selections[currentStep.key]}
            onChange={(selected) =>
              setSelections({ ...selections, [currentStep.key]: selected })
            }
          />

          {error && (
            <Alert variant="destructive">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}

          <div className="flex justify-between">
            <Button
              variant="ghost"
              onClick={() => setStep(step - 1)}
              disabled={step === 0 || submitting}
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back
            </Button>
            <Button
              variant="gradient"
              onClick={handleNext}
              disabled={selections[currentStep.key].length === 0 || submitting}
            >
              {submitting ? (
                <>
                  <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                  Saving...
                </>
              ) : isLast ? (
                'Complete Setup'
              ) : (
                <>
                  Next
                  <ArrowRight className="w-4 h-4 ml-2" />
                </>
              )}
            </Button>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

export default function PersonalSetupPage() {
  return (
    <ProtectedRoute>
      <PersonalSetupContent />
    </ProtectedRoute>
  );
}
