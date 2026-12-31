'use client';

import { useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ListChecks, Plus, Trash2 } from 'lucide-react';
import { api } from '@/lib/api/authFetch';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

const MAX_RULES = 30;
const MAX_CHARS = 300;

type GuidelinesResponse = { guidelines: string[] };

export const ROLEPLAY_GUIDELINES_QUERY_KEY = ['roleplay-guidelines'] as const;

async function fetchGuidelines(): Promise<string[]> {
  const { data, error } = await api.get<GuidelinesResponse>('/api/playground/guidelines');
  if (error) throw new Error(error);
  return data?.guidelines ?? [];
}

async function saveGuidelines(guidelines: string[]): Promise<string[]> {
  const { data, error } = await api.put<GuidelinesResponse>('/api/playground/guidelines', {
    guidelines,
  });
  if (error) throw new Error(error);
  return data?.guidelines ?? [];
}

export function GuidelinesNote({ rules }: { rules: string[] }) {
  if (!rules.length) return null;
  return (
    <details className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] text-sn-sm text-[color:var(--t2)]">
      <summary className="flex cursor-pointer list-none items-center gap-2 rounded-2xl px-4 py-3 transition-colors hover:bg-[color:var(--s3)]/60 [&::-webkit-details-marker]:hidden">
        <ListChecks className="size-4 shrink-0 text-[color:var(--blue)]" aria-hidden />
        <span className="min-w-0 flex-1 font-medium text-[color:var(--t1)]">
          {rules.length === 1 ? '1 bot rule for this workspace' : `${rules.length} bot rules for this workspace`}
        </span>
        <span className="font-medium text-[color:var(--blue)]">View</span>
      </summary>
      <ul className="max-h-48 list-disc space-y-1 overflow-y-auto pb-4 pl-10 pr-4">
        {rules.map((rule) => (
          <li key={rule} className="break-words">
            {rule}
          </li>
        ))}
      </ul>
    </details>
  );
}

export function WorkspaceGuidelinesNote() {
  const userId = useAuthStore((s) => s.user?.id);
  const { data } = useQuery({
    queryKey: [...ROLEPLAY_GUIDELINES_QUERY_KEY, userId],
    queryFn: fetchGuidelines,
    enabled: Boolean(userId),
    staleTime: 60_000,
  });
  return <GuidelinesNote rules={data ?? []} />;
}

export function RoleplayGuidelinesPanel() {
  const userId = useAuthStore((s) => s.user?.id);
  const queryClient = useQueryClient();
  const [draft, setDraft] = useState('');
  const [formError, setFormError] = useState<string | null>(null);

  const queryKey = [...ROLEPLAY_GUIDELINES_QUERY_KEY, userId] as const;
  const { data: rules = [], isPending, error } = useQuery({
    queryKey,
    queryFn: fetchGuidelines,
    enabled: Boolean(userId),
    staleTime: 60_000,
  });

  const save = useMutation({
    mutationFn: saveGuidelines,
    onSuccess: (next) => {
      queryClient.setQueryData(queryKey, next);
      setFormError(null);
    },
    onError: (err: Error) => {
      setFormError(err.message || 'Could not save bot rules');
    },
  });

  const addRule = () => {
    const rule = draft.replace(/\s+/g, ' ').trim();
    if (!rule) {
      setFormError('Write a rule before adding it.');
      return;
    }
    if (rule.length > MAX_CHARS) {
      setFormError(`Each rule must be ${MAX_CHARS} characters or fewer.`);
      return;
    }
    if (rules.some((existing) => existing.toLowerCase() === rule.toLowerCase())) {
      setFormError('That rule is already on the list.');
      return;
    }
    if (rules.length >= MAX_RULES) {
      setFormError(`You can save up to ${MAX_RULES} rules.`);
      return;
    }
    save.mutate([...rules, rule], {
      onSuccess: () => setDraft(''),
    });
  };

  return (
    <section className="rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s1)] p-5">
      <div className="flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[color:color-mix(in_oklab,var(--blue)_12%,var(--s2))] text-[color:var(--blue)]">
          <ListChecks className="size-4" aria-hidden />
        </span>
        <div className="min-w-0">
          <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--t3)]">
            Voice bot
          </p>
          <h2 className="mt-1 text-sn-md font-semibold tracking-tight text-[color:var(--t1)]">
            Bot rules
          </h2>
          <p className="mt-1 max-w-[56ch] text-sn-sm leading-relaxed text-[color:var(--t2)]">
            These rules shape new scenarios and every LiveKit practice call. The bot stays the buyer.
          </p>
        </div>
      </div>

      {isPending ? (
        <div className="mt-4 space-y-2">
          <div className="sn-skeleton-shimmer h-10 rounded-xl" />
          <div className="sn-skeleton-shimmer h-10 rounded-xl" />
        </div>
      ) : error ? (
        <p className="mt-4 text-sn-sm text-[color:var(--r)]">Could not load bot rules. Refresh and try again.</p>
      ) : rules.length === 0 ? (
        <p className="mt-4 text-sn-sm text-[color:var(--t2)]">
          No rules yet. Add one your reps and the buyer should follow.
        </p>
      ) : (
        <ul className="mt-4 space-y-2">
          {rules.map((rule) => (
            <li
              key={rule}
              className="flex items-start gap-3 rounded-xl bg-[color:var(--s2)] px-3 py-2.5"
            >
              <p className="min-w-0 flex-1 text-sn-sm leading-relaxed text-[color:var(--t1)]">{rule}</p>
              <button
                type="button"
                onClick={() => save.mutate(rules.filter((item) => item !== rule))}
                disabled={save.isPending}
                className="flex size-8 shrink-0 items-center justify-center rounded-lg text-[color:var(--t3)] transition-colors hover:bg-[color:var(--s3)] hover:text-[color:var(--r)] disabled:opacity-50"
                aria-label={`Remove rule: ${rule}`}
              >
                <Trash2 className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}

      <form
        className="mt-4 flex flex-col gap-2 sm:flex-row"
        onSubmit={(event) => {
          event.preventDefault();
          addRule();
        }}
      >
        <label className="sr-only" htmlFor="roleplay-guideline-draft">
          New bot rule
        </label>
        <input
          id="roleplay-guideline-draft"
          value={draft}
          maxLength={MAX_CHARS}
          onChange={(event) => {
            setDraft(event.target.value);
            if (formError) setFormError(null);
          }}
          placeholder="Example: Never promise a discount without manager approval"
          className={cn(
            'h-10 min-w-0 flex-1 rounded-xl border border-[color:var(--line2)] bg-[color:var(--s2)] px-3 text-sn-sm text-[color:var(--t1)]',
            'placeholder:text-[color:var(--t3)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40',
          )}
        />
        <button
          type="submit"
          disabled={save.isPending}
          className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-[color:var(--blue)] px-3.5 text-sn-sm font-semibold text-white transition-opacity hover:opacity-90 disabled:opacity-50"
        >
          <Plus className="size-4" aria-hidden />
          Add rule
        </button>
      </form>
      {formError ? <p className="mt-2 text-sn-xs text-[color:var(--r)]">{formError}</p> : null}
    </section>
  );
}
