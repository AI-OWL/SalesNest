'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useMutation, useQuery } from '@tanstack/react-query';
import { ArrowLeft, ArrowRight, Check, FileText, Headphones, Loader2, Upload, X } from 'lucide-react';
import { cn } from '@/lib/utils';
import { WORKSPACE_CONTENT_MAX } from '@/components/workspace/workspaceLayoutTokens';
import {
  createPlaygroundScenarioDraft,
  type PlaygroundConfirmedScenario,
  type PlaygroundScenarioDraft,
} from '@/features/training/api/playgroundScenarioDraft';
import {
  fetchAnalyticsSearchableMembers,
  fetchAdminTrainingScenarioStarters,
  postAdminTrainingScenario,
} from '@/features/hatch-admin/api';
import { LibraryScenarioAssignPicker } from '@/components/library/LibraryScenarioAssignPicker';

const STEPS = [
  { short: 'Describe' },
  { short: 'Review' },
  { short: 'Assign' },
] as const;

type Step = 0 | 1 | 2;

const ACCEPT = '.pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document';

const fieldBase =
  'w-full rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3 text-[14px] text-[color:var(--t1)] outline-none transition-colors placeholder:text-[color:var(--t3)] focus:border-[color:var(--blue)]';

export function LibraryScenarioCreateClient() {
  const router = useRouter();
  const fileRef = useRef<HTMLInputElement>(null);
  const [step, setStep] = useState<Step>(0);
  const [prompt, setPrompt] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [building, setBuilding] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [draft, setDraft] = useState<PlaygroundScenarioDraft | null>(null);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [personaName, setPersonaName] = useState('');
  const [openingLine, setOpeningLine] = useState('');
  const [situationBrief, setSituationBrief] = useState('');
  const [userNotes, setUserNotes] = useState('');
  const [objectionsText, setObjectionsText] = useState('');
  const [assigneeIds, setAssigneeIds] = useState<string[]>([]);

  const membersQuery = useQuery({
    queryKey: ['admin-analytics-members'],
    queryFn: async () => {
      const res = await fetchAnalyticsSearchableMembers();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load teammates');
      return res.data.members;
    },
  });

  const startersQuery = useQuery({
    queryKey: ['admin-training-scenario-starters'],
    queryFn: async () => {
      const res = await fetchAdminTrainingScenarioStarters();
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not load starters');
      return res.data.starters;
    },
  });

  const close = () => router.push('/training');

  const applyDraft = (next: PlaygroundScenarioDraft) => {
    setDraft(next);
    setTitle(next.title);
    setDescription(next.description ?? '');
    setPersonaName(next.persona_name);
    setOpeningLine(next.opening_line ?? '');
    setSituationBrief(next.situation_brief ?? '');
    setUserNotes(next.user_notes ?? '');
    setObjectionsText(next.objection_patterns.join('\n'));
  };

  const practicePrompt = useMemo(() => {
    if (!draft) return '';
    const objectionLines = objectionsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);
    const parts = [
      userNotes.trim() ? `User's scenario description:\n${userNotes.trim()}` : '',
      draft.practice_prompt?.trim() || '',
      title.trim(),
      description.trim(),
      situationBrief.trim(),
      openingLine.trim() ? `Opening line: ${openingLine.trim()}` : '',
      objectionLines.length ? `Objections: ${objectionLines.join('; ')}` : '',
      draft.document_summary?.trim() ? `From document: ${draft.document_summary.trim()}` : '',
    ].filter(Boolean);
    const deduped: string[] = [];
    for (const part of parts) {
      if (!deduped.length || deduped[deduped.length - 1] !== part) deduped.push(part);
    }
    return deduped.join('\n\n').slice(0, 8000);
  }, [draft, title, description, situationBrief, openingLine, userNotes, objectionsText]);

  const confirmed = (): PlaygroundConfirmedScenario | null => {
    if (!draft) return null;
    const disc = draft.persona_disc_type;
    const persona_disc_type = disc === 'D' || disc === 'I' || disc === 'S' || disc === 'C' ? disc : null;
    const objection_patterns = objectionsText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean)
      .slice(0, 12);
    return {
      title: title.trim() || draft.title,
      description: description.trim() || null,
      persona_name: personaName.trim() || draft.persona_name,
      persona_disc_type,
      difficulty: draft.difficulty,
      opening_line: openingLine.trim() || null,
      situation_brief: situationBrief.trim() || null,
      objection_patterns,
      user_notes: userNotes.trim() || null,
      document_summary: draft.document_summary,
      practice_prompt: practicePrompt.length >= 10 ? practicePrompt : draft.practice_prompt,
      system_prompt: draft.system_prompt,
      background: draft.background,
      tone: draft.tone,
      gender: draft.gender,
      industry: draft.industry,
      source: draft.source,
    };
  };

  const createMutation = useMutation({
    mutationFn: async (assigneeIds: string[]) => {
      const payload = confirmed();
      if (!payload) throw new Error('Review the scenario first');
      const res = await postAdminTrainingScenario({
        confirmed_scenario: payload,
        assignee_ids: assigneeIds,
      });
      if (res.error || !res.data) throw new Error(res.error ?? 'Could not create scenario');
      return res.data.scenario;
    },
    onSuccess: () => router.push('/training#training-hub-practice'),
    onError: (err: Error) => setError(err.message),
  });

  const canBuild = Boolean(file) || Boolean(prompt.trim());
  const canReview = Boolean(title.trim() && personaName.trim());

  const pickFile = (picked: File | null) => {
    if (!picked) return;
    const lower = picked.name.toLowerCase();
    if (!lower.endsWith('.pdf') && !lower.endsWith('.docx')) {
      setError('Use PDF or Word (.pdf, .docx).');
      return;
    }
    if (picked.size > 10 * 1024 * 1024) {
      setError('File must be under 10 MB.');
      return;
    }
    setError(null);
    setFile(picked);
  };

  const generateDraft = async () => {
    if (!canBuild || building) return;
    setBuilding(true);
    setError(null);
    try {
      const next = await createPlaygroundScenarioDraft({
        userPrompt: prompt.trim() || undefined,
        file,
      });
      const first = next.drafts[0];
      if (!first) throw new Error('No scenarios found in that document.');
      applyDraft(first);
      setStep(1);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not build the scenario.');
    } finally {
      setBuilding(false);
    }
  };

  return (
    <div
      className="sn-scrollbar-none flex min-h-0 flex-1 flex-col overflow-hidden bg-[color:var(--bg)]"
      style={{ fontFamily: 'var(--font-inter, system-ui, sans-serif)' }}
    >
      <header className="shrink-0 border-b border-[color:var(--line)] bg-[color:var(--bg)] px-5 py-5 sm:px-8">
        <div className={cn('mx-auto flex w-full items-center justify-between gap-4', WORKSPACE_CONTENT_MAX)}>
          <div className="flex items-center gap-3">
            <button
              type="button"
              aria-label="Back to Training Hub"
              onClick={close}
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
            >
              <ArrowLeft className="size-4" aria-hidden />
            </button>
            <div>
              <p className="text-[11px] font-semibold uppercase tracking-[0.1em] text-[color:var(--t3)]">
                Training Hub
              </p>
              <h1 className="text-[18px] font-bold tracking-tight text-[color:var(--t1)]">Create scenario</h1>
            </div>
          </div>
          <button
            type="button"
            aria-label="Close"
            onClick={close}
            className="flex size-8 items-center justify-center rounded-full border border-[color:var(--line2)] text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
          >
            <X className="size-4" aria-hidden />
          </button>
        </div>
      </header>

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className={cn('mx-auto w-full px-5 py-8 sm:px-8', WORKSPACE_CONTENT_MAX)}>
          <div className="mb-8">
            <StepStrip step={step} total={STEPS.length} />
          </div>

          {error ? (
            <div className="mb-6 rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--rt)] px-4 py-3 text-[13px] text-[color:var(--r)]">
              {error}
            </div>
          ) : null}

          <div
            className={
              step === 0
                ? undefined
                : 'rounded-[var(--r-xl)] border border-[color:var(--line2)] bg-[color:var(--s1)] px-6 py-8 sm:px-8'
            }
          >
            {step === 0 ? (
              <div className="flex flex-col gap-6 animate-in fade-in slide-in-from-bottom-2 duration-200">
                <StepHeading
                  title="What should they practice?"
                  sub="Describe the buyer and moment, or drop in a brief. We’ll draft a voice scenario you can review next."
                />

                {(startersQuery.isPending || (startersQuery.data?.length ?? 0) > 0) ? (
                <div className="flex flex-wrap gap-2">
                  {startersQuery.isPending
                    ? [0, 1, 2, 3].map((i) => (
                        <span
                          key={i}
                          className="h-8 w-36 animate-pulse rounded-full border border-[color:var(--line2)] bg-[color:var(--s2)]"
                        />
                      ))
                    : (startersQuery.data ?? []).map((starter) => {
                    const selected = prompt === starter;
                    return (
                      <button
                        key={starter}
                        type="button"
                        onClick={() => {
                          setPrompt(starter);
                          setError(null);
                        }}
                        className={cn(
                          'rounded-full border px-3.5 py-1.5 text-left text-[12px] font-medium transition-all duration-150',
                          selected
                            ? 'border-[color:var(--blue)] bg-[color:var(--bt)] text-[color:var(--t1)]'
                            : 'border-[color:var(--line2)] bg-[color:var(--s2)] text-[color:var(--t2)] hover:border-[color:var(--t2)] hover:text-[color:var(--t1)]',
                        )}
                      >
                        {starter}
                      </button>
                    );
                  })}
                </div>
                ) : null}

                <div className="rounded-[var(--r-xl)] bg-[color:var(--s2)] px-5 py-4">
                  <FieldLabel>Situation</FieldLabel>
                  <textarea
                    autoFocus
                    value={prompt}
                    onChange={(e) => {
                      setPrompt(e.target.value);
                      setError(null);
                    }}
                    rows={7}
                    maxLength={2000}
                    placeholder="e.g. skeptical CFO at a logistics company, stalling on signature after a strong demo…"
                    className="w-full resize-none bg-transparent text-[15px] leading-relaxed text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
                  />
                  <p className="mt-2 text-right text-[11px] tabular-nums text-[color:var(--t3)]">
                    {prompt.trim().length} / 2000
                  </p>
                </div>

                <input
                  ref={fileRef}
                  type="file"
                  accept={ACCEPT}
                  className="sr-only"
                  onChange={(e) => {
                    pickFile(e.target.files?.[0] ?? null);
                    e.target.value = '';
                  }}
                />

                {file ? (
                  <div className="flex items-center gap-3 rounded-[var(--r-xl)] border border-[color:var(--blue)] bg-[color:var(--bt)] px-5 py-4">
                    <FileText className="size-5 shrink-0 text-[color:var(--blue)]" aria-hidden />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[14px] font-semibold text-[color:var(--t1)]">{file.name}</p>
                      <p className="text-[12px] text-[color:var(--t2)]">
                        {(file.size / 1024).toFixed(0)} KB · we’ll read this when you continue
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setFile(null)}
                      className="rounded-full p-1.5 text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]"
                      aria-label="Remove attachment"
                    >
                      <X className="size-4" />
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    onClick={() => fileRef.current?.click()}
                    onDragOver={(e) => {
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'copy';
                    }}
                    onDrop={(e) => {
                      e.preventDefault();
                      pickFile(e.dataTransfer.files?.[0] ?? null);
                    }}
                    className="flex items-center gap-3 rounded-[var(--r-xl)] border border-dashed border-[color:var(--line2)] px-5 py-4 text-left transition-colors hover:border-[color:var(--t2)] hover:bg-[color:var(--s2)]"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-[var(--r-lg)] bg-[color:var(--s2)] text-[color:var(--blue)]">
                      <Upload className="size-4" aria-hidden />
                    </span>
                    <span>
                      <span className="block text-[14px] font-semibold text-[color:var(--t1)]">
                        Attach a PDF or Word brief
                      </span>
                      <span className="mt-0.5 block text-[12px] text-[color:var(--t3)]">
                        Optional · drop a file here or click to browse · up to 10 MB
                      </span>
                    </span>
                  </button>
                )}
              </div>
            ) : null}

            {step === 1 && draft ? (
              <>
                <StepHeading
                  title="Review the scenario"
                  sub="Check the buyer, situation, and opening line before you assign it to the team."
                />
                {draft.document_summary ? (
                  <div className="mb-5 rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-3">
                    <FieldLabel>From your document</FieldLabel>
                    <p className="text-[13px] leading-relaxed text-[color:var(--t2)]">{draft.document_summary}</p>
                  </div>
                ) : null}
                <div className="space-y-4">
                  <div>
                    <FieldLabel>Scenario title</FieldLabel>
                    <input value={title} onChange={(e) => setTitle(e.target.value)} className={fieldBase} />
                  </div>
                  <div>
                    <FieldLabel>What is happening</FieldLabel>
                    <textarea
                      value={description}
                      onChange={(e) => setDescription(e.target.value)}
                      rows={4}
                      className={cn(fieldBase, 'resize-y')}
                    />
                  </div>
                  <div>
                    <FieldLabel>Buyer name</FieldLabel>
                    <input value={personaName} onChange={(e) => setPersonaName(e.target.value)} className={fieldBase} />
                  </div>
                  <div>
                    <FieldLabel>Opening line</FieldLabel>
                    <textarea
                      value={openingLine}
                      onChange={(e) => setOpeningLine(e.target.value)}
                      rows={3}
                      className={cn(fieldBase, 'resize-y')}
                    />
                    <p className="mt-1.5 text-[12px] text-[color:var(--t3)]">What the prospect might say first.</p>
                  </div>
                  <div>
                    <FieldLabel>Situation brief</FieldLabel>
                    <textarea
                      value={situationBrief}
                      onChange={(e) => setSituationBrief(e.target.value)}
                      rows={4}
                      className={cn(fieldBase, 'resize-y')}
                    />
                  </div>
                  <div>
                    <FieldLabel>Objections (one per line)</FieldLabel>
                    <textarea
                      value={objectionsText}
                      onChange={(e) => setObjectionsText(e.target.value)}
                      rows={4}
                      className={cn(fieldBase, 'resize-y')}
                    />
                  </div>
                  <div>
                    <FieldLabel>Notes</FieldLabel>
                    <textarea
                      value={userNotes}
                      onChange={(e) => setUserNotes(e.target.value)}
                      rows={3}
                      className={cn(fieldBase, 'resize-y')}
                    />
                  </div>
                </div>
              </>
            ) : null}

            {step === 2 ? (
              <>
                <StepHeading
                  title="Who should practice this?"
                  sub="Assign teammates. The scenario appears first on their Practice page."
                />
                <p className="mb-5 text-[14px] text-[color:var(--t2)]">
                  <span className="font-semibold text-[color:var(--t1)]">{title.trim() || draft?.title}</span>
                  {personaName.trim() ? ` · ${personaName.trim()}` : ''}
                </p>
                <LibraryScenarioAssignPicker
                  members={membersQuery.data ?? []}
                  membersLoading={membersQuery.isPending}
                  initialIds={[]}
                  submitting={createMutation.isPending}
                  submitLabel="Create and assign"
                  hideActions
                  onSelectionChange={setAssigneeIds}
                  onSubmit={(ids) => createMutation.mutate(ids)}
                />
              </>
            ) : null}
          </div>
        </div>
      </div>

      <footer className="shrink-0 border-t border-[color:var(--line)] bg-[color:var(--bg)] py-4">
        <div
          className={cn(
            'mx-auto flex w-full items-center justify-between gap-4 px-5 sm:px-8',
            WORKSPACE_CONTENT_MAX,
          )}
        >
          <button
            type="button"
            onClick={() => {
              if (step === 0) close();
              else setStep((s) => Math.max(0, s - 1) as Step);
            }}
            className="flex shrink-0 items-center gap-2 rounded-[var(--r-lg)] border border-[color:var(--line2)] bg-[color:var(--s2)] px-4 py-2.5 text-[13px] font-medium text-[color:var(--t2)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--t1)]"
          >
            <ArrowLeft className="size-4" aria-hidden />
            {step === 0 ? 'Cancel' : 'Back'}
          </button>
          {step < 2 ? (
            <button
              type="button"
              disabled={step === 0 ? !canBuild || building : !canReview}
              onClick={() => {
                if (step === 0) void generateDraft();
                else setStep(2);
              }}
              className="flex shrink-0 items-center gap-2 rounded-[var(--r-lg)] bg-[color:var(--blue)] px-6 py-2.5 text-[13px] font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {building ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <>
                  Continue
                  <ArrowRight className="size-4" aria-hidden />
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              disabled={assigneeIds.length === 0 || createMutation.isPending}
              onClick={() => createMutation.mutate(assigneeIds)}
              className="flex shrink-0 items-center gap-2 rounded-[var(--r-lg)] bg-[color:var(--blue)] px-6 py-2.5 text-[13px] font-semibold text-white shadow-[0_4px_16px_rgba(79,142,247,0.28)] transition-all hover:bg-[color:var(--blue-h)] disabled:cursor-not-allowed disabled:opacity-40"
            >
              {createMutation.isPending ? (
                <Loader2 className="size-4 animate-spin" aria-hidden />
              ) : (
                <Headphones className="size-4" aria-hidden />
              )}
              Create and assign
            </button>
          )}
        </div>
      </footer>
    </div>
  );
}

function StepStrip({ step, total }: { step: number; total: number }) {
  return (
    <div className="w-full">
      <ol className="hidden items-center sm:flex" aria-label="Progress">
        {STEPS.map((s, i) => {
          const done = i < step;
          const active = i === step;
          return (
            <li key={s.short} className="flex flex-1 items-center">
              <div className="flex flex-col items-center gap-1.5">
                <span
                  className={cn(
                    'flex size-7 items-center justify-center rounded-full text-[11px] font-bold ring-2',
                    done || active
                      ? 'bg-[color:var(--blue)] text-white ring-[color:var(--bb)]'
                      : 'bg-[color:var(--s3)] text-[color:var(--t2)] ring-transparent',
                  )}
                >
                  {done ? <Check className="size-3.5" aria-hidden /> : i + 1}
                </span>
                <span
                  className={cn(
                    'text-[11px] font-medium',
                    active ? 'text-[color:var(--t1)]' : done ? 'text-[color:var(--t2)]' : 'text-[color:var(--t3)]',
                  )}
                >
                  {s.short}
                </span>
              </div>
              {i < total - 1 ? (
                <div
                  className={cn(
                    'mx-2 h-[2px] flex-1 rounded-full transition-colors duration-300',
                    i < step ? 'bg-[color:var(--blue)]' : 'bg-[color:var(--line2)]',
                  )}
                />
              ) : null}
            </li>
          );
        })}
      </ol>
      <div className="flex items-center gap-3 sm:hidden">
        <span className="text-[12px] font-medium text-[color:var(--t2)]">
          Step {step + 1} of {total}
        </span>
        <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[color:var(--line2)]">
          <div
            className="h-full rounded-full bg-[color:var(--blue)] transition-all duration-400"
            style={{ width: `${((step + 1) / total) * 100}%` }}
          />
        </div>
        <span className="text-[12px] text-[color:var(--t3)]">{STEPS[step].short}</span>
      </div>
    </div>
  );
}

function StepHeading({ title, sub }: { title: string; sub: string }) {
  return (
    <div className="mb-6">
      <h2 className="text-[22px] font-bold tracking-tight text-[color:var(--t1)]">{title}</h2>
      <p className="mt-1.5 max-w-[52ch] text-[13px] leading-relaxed text-[color:var(--t2)]">{sub}</p>
    </div>
  );
}

function FieldLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="mb-1.5 text-[12px] font-semibold uppercase tracking-widest text-[color:var(--t3)]">{children}</p>
  );
}
