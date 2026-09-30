'use client';

import { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { zodResolver } from '@hookform/resolvers/zod';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { ArrowLeft, ArrowRight } from '@phosphor-icons/react';
import { useReducedMotion } from 'framer-motion';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { LabModalEntry } from '@/components/lab/LabHeader';
import type { ModuleSource, ModuleTrack, SkillCategory } from '@/lib/types/lab';
import { createModuleFromLab } from '@/lib/api/labCreateModule';

const skillEnum = z.enum([
  'objections',
  'discovery',
  'pitch_flow',
  'closing',
  'technical',
  'competitor',
]);

const detailsSchema = z.object({
  title: z.string().trim().min(2, 'Name is required'),
  skills: z.array(skillEnum).min(1, 'Pick at least one skill'),
  difficulty: z.enum(['easy', 'medium', 'hard']),
  description: z.string().optional(),
});

type DetailsForm = z.infer<typeof detailsSchema>;

const SKILL_OPTIONS: { id: SkillCategory; label: string }[] = [
  { id: 'objections', label: 'Objections' },
  { id: 'discovery', label: 'Discovery' },
  { id: 'pitch_flow', label: 'Pitch flow' },
  { id: 'closing', label: 'Closing' },
  { id: 'technical', label: 'Technical' },
  { id: 'competitor', label: 'Competitor' },
];

type CreateModuleModalProps = {
  open: boolean;
  onOpenChange: (v: boolean) => void;
  entry: LabModalEntry;
  /** Refetch lab data after a successful create */
  onCreated?: () => void;
};

const STEPS = ['Track', 'Source', 'Details', 'Preview'] as const;

function entryToInitial(
  entry: LabModalEntry,
): { step: number; track: ModuleTrack; source: ModuleSource } {
  if (entry === 'dna') return { step: 2, track: 'experienced', source: 'dna' };
  if (entry === 'wizard') return { step: 0, track: 'new_hire', source: 'wizard' };
  if (entry === 'upload' || entry === 'import') return { step: 1, track: 'custom', source: 'upload' };
  return { step: 0, track: 'new_hire', source: 'dna' };
}

export function CreateModuleModal({ open, onOpenChange, entry, onCreated }: CreateModuleModalProps) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const init = useMemo(() => entryToInitial(entry), [entry]);
  const [step, setStep] = useState(init.step);
  const [track, setTrack] = useState<ModuleTrack>(init.track);
  const [source, setSource] = useState<ModuleSource>(init.source);
  const [outline, setOutline] = useState<{ title: string; type: string }[]>([
    { title: 'Theory — positioning recap', type: 'Theory' },
    { title: 'Voice practice — objection loop', type: 'Voice Practice' },
    { title: 'Knowledge check', type: 'Quiz' },
  ]);
  const [generating, setGenerating] = useState(false);
  const [genPct, setGenPct] = useState(0);
  const [genError, setGenError] = useState<string | null>(null);

  const form = useForm<DetailsForm>({
    resolver: zodResolver(detailsSchema),
    defaultValues: {
      title: '',
      skills: ['objections'],
      difficulty: 'medium',
      description: '',
    },
    mode: 'onChange',
  });

  useEffect(() => {
    if (!open) return;
    const n = entryToInitial(entry);
    setStep(n.step);
    setTrack(n.track);
    setSource(n.source);
    form.reset({
      title: '',
      skills: ['objections'],
      difficulty: 'medium',
      description: '',
    });
    setGenerating(false);
    setGenPct(0);
    setGenError(null);
  }, [open, entry, form]);

  const canNextFromDetails = form.formState.isValid;

  const goNext = async () => {
    if (step === 2) {
      const ok = await form.trigger();
      if (!ok) return;
      setStep(3);
      return;
    }
    if (step < 3) setStep((s) => s + 1);
  };

  const goBack = () => {
    if (step > 0) setStep((s) => Math.max(0, s - 1));
  };

  const runGenerate = async () => {
    setGenError(null);
    setGenerating(true);
    setGenPct(0);
    const values = form.getValues();
    const stepMs = reduceMotion ? 80 : 140;
    const timer = window.setInterval(() => {
      setGenPct((p) => (p >= 90 ? 90 : p + 5));
    }, stepMs);
    try {
      const result = await createModuleFromLab({
        title: values.title,
        description: values.description,
        track,
        source,
        skills: values.skills,
        difficulty: values.difficulty,
        outlinePreview: outline,
      });
      if ('error' in result) {
        setGenError(result.error);
        return;
      }
      setGenPct(100);
      onOpenChange(false);
      onCreated?.();
      router.push(`/hatch/admin/course/modules/${result.moduleId}`);
    } catch (e) {
      setGenError(e instanceof Error ? e.message : 'Something went wrong');
    } finally {
      window.clearInterval(timer);
      setGenerating(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent
        className={cn(
          'max-h-[min(92vh,880px)] w-[min(96vw,640px)] overflow-y-auto border p-0 sm:rounded-2xl',
        )}
        style={{
          background: 'var(--bg-2)',
          borderColor: 'var(--lab-bdr-2)',
          boxShadow: 'var(--shadow-modal)',
        }}
      >
        <DialogHeader className="space-y-1 border-b border-border px-5 pb-4 pt-5">
          <DialogTitle className="font-[family-name:var(--font-display)] text-lg">New module</DialogTitle>
          <DialogDescription className="text-sm text-muted-foreground">
            Four quick steps — Hatch drafts structure you can refine in the editor.
          </DialogDescription>
        </DialogHeader>

        <div className="px-5 pb-5">
          <div className="flex items-center justify-center gap-2 py-3" role="tablist" aria-label="Progress">
            {STEPS.map((label, i) => (
              <div key={label} className="flex items-center gap-1.5">
                <span
                  className={cn(
                    'flex h-2.5 w-2.5 rounded-full transition-colors',
                    i < step ? 'bg-[var(--signal)]' : i === step ? 'bg-[var(--lab-sig)]' : 'bg-muted',
                  )}
                  aria-label={`${label}${i === step ? ' current' : i < step ? ' complete' : ''}`}
                />
              </div>
            ))}
          </div>
          <p className="text-center text-sn-xs font-semibold uppercase tracking-wide text-muted-foreground">
            {STEPS[step]}
          </p>

          {step === 0 && (
            <div className="mt-4 space-y-3">
              <p className="text-sm font-semibold text-foreground">What type of training is this?</p>
              {(
                [
                  {
                    id: 'new_hire' as const,
                    title: 'New hire onboarding',
                    sub: 'Full ramp from day one',
                    accent: 'var(--lab-rose)',
                    bg: 'var(--lab-rose-10)',
                  },
                  {
                    id: 'experienced' as const,
                    title: 'Experienced reps',
                    sub: 'Targeted skill gap training',
                    accent: 'var(--lab-piv)',
                    bg: 'var(--lab-piv-10)',
                  },
                  {
                    id: 'custom' as const,
                    title: 'Custom / one off',
                    sub: 'Single module, specific topic',
                    accent: 'var(--lab-sig)',
                    bg: 'var(--lab-sig-10)',
                  },
                ] as const
              ).map((o) => (
                <button
                  key={o.id}
                  type="button"
                  onClick={() => setTrack(o.id)}
                  className={cn(
                    'flex w-full min-h-[44px] flex-col rounded-xl border p-3 text-left transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-sig)]',
                    track === o.id ? 'border-[var(--lab-sig-border)]' : 'border-border hover:border-[var(--lab-bdr-2)]',
                  )}
                  style={track === o.id ? { boxShadow: '0 0 0 1px var(--lab-sig-border)' } : undefined}
                >
                  <span className="text-sm font-bold text-foreground">{o.title}</span>
                  <span className="text-xs text-muted-foreground">{o.sub}</span>
                  <span className="mt-2 h-1 w-full rounded-full" style={{ background: o.bg }}>
                    <span className="block h-1 w-1/3 rounded-full" style={{ background: o.accent }} />
                  </span>
                </button>
              ))}
            </div>
          )}

          {step === 1 && (
            <div className="mt-4 space-y-3">
              <p className="text-sm font-semibold text-foreground">How should Hatch generate the content?</p>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {(
                  [
                    { id: 'dna' as const, label: 'From Company Information', hint: 'Recommended', featured: true },
                    { id: 'wizard' as const, label: 'Hatch', hint: 'Guided questions', featured: false },
                    { id: 'upload' as const, label: 'Upload document', hint: 'PDF / Doc / Text', featured: false },
                    { id: 'manual' as const, label: 'Start from scratch', hint: 'Blank canvas', featured: false },
                  ] as const
                ).map((o) => (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setSource(o.id)}
                    className={cn(
                      'relative flex min-h-[44px] flex-col rounded-xl border p-3 text-left text-sm font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-sig)]',
                      source === o.id
                        ? o.featured
                          ? 'border-[var(--lab-sig-border)]'
                          : 'border-[var(--info-border)]'
                        : 'border-border hover:border-[var(--lab-bdr-2)]',
                    )}
                    style={
                      o.featured && source === o.id
                        ? { boxShadow: '0 0 0 1px var(--lab-sig-border), 0 8px 28px -18px rgba(129,140,248,0.5)' }
                        : undefined
                    }
                  >
                    {o.featured ? (
                      <span className="absolute right-2 top-2 rounded-full bg-[var(--lab-sig)] px-1.5 py-0.5 text-[9px] font-bold uppercase text-white">
                        Recommended
                      </span>
                    ) : null}
                    <span className="text-foreground">{o.label}</span>
                    <span className="text-sn-xs font-normal text-muted-foreground">{o.hint}</span>
                  </button>
                ))}
              </div>
            </div>
          )}

          {step === 2 && (
            <form className="mt-4 space-y-4" onSubmit={(e) => e.preventDefault()}>
              <div className="space-y-1.5">
                <Label htmlFor="lab-mod-title">Module name</Label>
                <Input
                  id="lab-mod-title"
                  {...form.register('title')}
                  className="min-h-11"
                  placeholder="e.g. Price objection — monthly payment"
                />
                {form.formState.errors.title ? (
                  <p className="text-xs text-destructive">{form.formState.errors.title.message}</p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label>Target skills</Label>
                <div className="flex flex-wrap gap-2">
                  {SKILL_OPTIONS.map((s) => {
                    const selected = form.watch('skills').includes(s.id);
                    return (
                      <button
                        key={s.id}
                        type="button"
                        className={cn(
                          'min-h-11 rounded-full border px-3 text-xs font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-sig)]',
                          selected ? 'border-[var(--lab-sig-border)] bg-[var(--lab-sig-10)] text-foreground' : 'border-border bg-card',
                        )}
                        onClick={() => {
                          const cur = form.getValues('skills');
                          if (selected) {
                            form.setValue(
                              'skills',
                              cur.filter((x) => x !== s.id),
                              { shouldValidate: true },
                            );
                          } else {
                            form.setValue('skills', [...cur, s.id], { shouldValidate: true });
                          }
                        }}
                      >
                        {s.label}
                      </button>
                    );
                  })}
                </div>
                {form.formState.errors.skills ? (
                  <p className="text-xs text-destructive">{form.formState.errors.skills.message}</p>
                ) : null}
              </div>
              <div className="space-y-2">
                <Label>Difficulty</Label>
                <div className="flex rounded-xl border border-border p-1">
                  {(['easy', 'medium', 'hard'] as const).map((d) => (
                    <button
                      key={d}
                      type="button"
                      className={cn(
                        'min-h-11 flex-1 rounded-lg text-xs font-bold capitalize transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--lab-sig)]',
                        form.watch('difficulty') === d ? 'bg-muted text-foreground' : 'text-muted-foreground',
                      )}
                      onClick={() => form.setValue('difficulty', d, { shouldValidate: true })}
                    >
                      {d}
                    </button>
                  ))}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="lab-mod-desc">Description (optional)</Label>
                <Textarea id="lab-mod-desc" rows={3} {...form.register('description')} className="min-h-[88px] resize-y" />
              </div>
            </form>
          )}

          {step === 3 && (
            <div className="mt-4 space-y-4">
              <p className="text-sm text-muted-foreground">Outline preview for {form.watch('title') || 'your module'}</p>
              <ul className="space-y-2">
                {outline.map((row, idx) => (
                  <li
                    key={idx}
                    className="flex items-start justify-between gap-2 rounded-lg border border-border bg-card/60 px-3 py-2"
                  >
                    <Input
                      value={row.title}
                      onChange={(e) => {
                        const next = [...outline];
                        next[idx] = { ...row, title: e.target.value };
                        setOutline(next);
                      }}
                      className="h-9 border-0 bg-transparent px-0 text-sm font-semibold focus-visible:ring-0"
                    />
                    <span className="shrink-0 rounded-md border border-border px-2 py-0.5 text-sn-xs font-bold uppercase text-muted-foreground">
                      {row.type}
                    </span>
                  </li>
                ))}
              </ul>
              {generating || genPct > 0 ? (
                <div className="space-y-2">
                  <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                    <div
                      className="h-full rounded-full transition-[width] duration-150"
                      style={{ width: `${genPct}%`, background: 'var(--signal)' }}
                    />
                  </div>
                  <p className="text-center text-xs font-medium text-muted-foreground">
                    <span className="sn-sk inline-block h-3 w-28 rounded align-middle" /> Generating module sections…
                  </p>
                </div>
              ) : null}
              {genError ? (
                <p className="text-sm text-destructive" role="alert">
                  {genError}
                </p>
              ) : null}
            </div>
          )}

          <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-border pt-4">
            <Button
              type="button"
              variant="ghost"
              className="min-h-11 gap-1"
              onClick={goBack}
              disabled={step === 0 || generating}
            >
              <ArrowLeft className="h-4 w-4" aria-hidden />
              Back
            </Button>
            {step < 3 ? (
              <Button
                type="button"
                className="min-h-11 gap-1 font-semibold"
                style={{ background: 'var(--lab-sig)', color: '#fff' }}
                onClick={() => void goNext()}
                disabled={(step === 2 && !canNextFromDetails) || generating}
              >
                Next
                <ArrowRight className="h-4 w-4" aria-hidden />
              </Button>
            ) : (
              <Button
                type="button"
                className="min-h-11 font-semibold"
                style={{ background: 'var(--signal)', color: '#0f172a' }}
                disabled={generating}
                onClick={() => void runGenerate()}
              >
                {generating ? 'Generating…' : 'Generate module →'}
              </Button>
            )}
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
