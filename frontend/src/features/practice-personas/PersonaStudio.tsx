'use client';

import { useEffect, useMemo, useState } from 'react';
import Link from 'next/link';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Phone, Search } from 'lucide-react';
import { CALL_TYPES, callTypeLabel } from '@/features/admin-portal/callTypes';
import { PracticeVoiceCallOverlay } from '@/features/training/components/PracticeVoiceCallOverlay';
import { useAuthStore } from '@/store/authStore';
import { useVoiceSessionStore } from '@/store/voiceSessionStore';
import { PersonaPortrait } from './PersonaPortrait';
import {
  createPersona,
  listPersonaCalls,
  listPersonas,
  listVoices,
  loadGuidelines,
  materializePersona,
  startPersonaSession,
  voiceStatus,
  type PracticePersona,
} from './api';

const card = 'rounded-[14px] border border-[color:var(--line2)] bg-[color:var(--s1)]';
const quiet = 'inline-flex items-center justify-center rounded-lg border border-[color:var(--line2)] px-3 py-2 text-sn-sm font-medium text-[color:var(--t1)] transition-colors hover:bg-[color:var(--s3)]';
const primary = 'inline-flex items-center justify-center gap-2 rounded-lg bg-[color:var(--blue)] px-3 py-2 text-sn-sm font-semibold text-white transition-colors hover:bg-[color:var(--blue-h)] disabled:opacity-50';

function personKey(p: PracticePersona) {
  return p.custom ? p.id : `${p.name}|${p.job_title}|${p.company}`;
}

export function PersonaStudio({
  callType,
  initialCallType,
  historyHref,
  resultsBase = '/training',
  isAdmin = false,
  onAssignBot,
}: {
  callType?: string | null;
  initialCallType?: string | null;
  historyHref: string;
  resultsBase?: string;
  isAdmin?: boolean;
  onAssignBot?: (botId: string) => void;
}) {
  const { getToken } = useAuthStore();
  const qc = useQueryClient();
  const [draft, setDraft] = useState('');
  const [q, setQ] = useState('');
  const [pickedType, setPickedType] = useState<string | null>(callType ?? initialCallType ?? null);
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [detailType, setDetailType] = useState<string>(callType ?? initialCallType ?? 'cold_call');
  const [showCalls, setShowCalls] = useState(false);
  const [creating, setCreating] = useState(false);
  const [starting, setStarting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);

  useEffect(() => {
    const timer = window.setTimeout(() => setQ(draft.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [draft]);

  useEffect(() => {
    setPickedType(callType ?? initialCallType ?? null);
    if (callType || initialCallType) setDetailType(callType ?? initialCallType ?? 'cold_call');
    setSelectedKey(null);
    setShowCalls(false);
  }, [callType, initialCallType]);

  const activeType = callType ?? pickedType;
  const personas = useQuery({
    queryKey: ['practice-personas', activeType, q],
    queryFn: () => listPersonas(activeType, q),
    placeholderData: (prev) => prev,
  });
  const guidelines = useQuery({ queryKey: ['practice-guidelines'], queryFn: loadGuidelines, staleTime: 60_000 });
  const voice = useQuery({ queryKey: ['practice-voice'], queryFn: voiceStatus, staleTime: 60_000 });

  const rows = useMemo(() => personas.data?.personas ?? [], [personas.data]);
  const people = useMemo(() => {
    if (activeType) return rows;
    const seen = new Set<string>();
    return rows.filter((p) => {
      const key = personKey(p);
      if (seen.has(key)) return false;
      seen.add(key);
      return true;
    });
  }, [activeType, rows]);

  const selectedPerson = people.find((p) => personKey(p) === selectedKey) ?? people[0] ?? null;
  const selected = useMemo(() => {
    if (!selectedPerson) return null;
    if (selectedPerson.custom || activeType) return rows.find((p) => p.id === selectedPerson.id) ?? selectedPerson;
    return rows.find((p) => personKey(p) === personKey(selectedPerson) && p.call_type === detailType) ?? selectedPerson;
  }, [activeType, detailType, rows, selectedPerson]);

  const calls = useQuery({
    queryKey: ['practice-persona-calls', selected?.id],
    queryFn: () => listPersonaCalls(selected!.id),
    enabled: Boolean(selected && showCalls),
  });

  const countLabel = activeType
    ? `${people.length} ${callTypeLabel(activeType) ?? 'call'} personas`
    : `${people.length} buyer personas`;

  async function startCall(persona: PracticePersona) {
    setStarting(true);
    setError(null);
    try {
      const auth = await getToken();
      if (!auth) throw new Error('Sign in again to start the call.');
      useVoiceSessionStore.getState().disconnect();
      const started = await startPersonaSession(persona.id);
      setToken(auth);
      setSessionId(started.session_id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not start the call.');
    } finally {
      setStarting(false);
    }
  }

  async function assign(persona: PracticePersona) {
    if (!onAssignBot) return;
    setError(null);
    try {
      const botId = persona.bot_id ?? (await materializePersona(persona.id)).bot_id;
      onAssignBot(botId);
      void qc.invalidateQueries({ queryKey: ['practice-personas'] });
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not assign this persona.');
    }
  }

  return (
    <div className="space-y-4">
      {voice.data && !voice.data.configured ? (
        <p className={`${card} px-4 py-3 text-sn-sm text-[color:var(--t2)]`}>{voice.data.detail}</p>
      ) : null}
      {guidelines.data?.guidelines?.length ? (
        <p className="text-sn-sm text-[color:var(--t2)]">
          Every persona follows the workspace guidelines: {guidelines.data.guidelines.slice(0, 2).join(' · ')}
          {guidelines.data.guidelines.length > 2 ? '…' : ''}
        </p>
      ) : null}
      {error ? <p className="text-sn-sm text-[color:var(--rt)]">{error}</p> : null}

      <div className="flex flex-col gap-3 lg:flex-row lg:items-center">
        <label className="relative min-w-0 flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[color:var(--t3)]" aria-hidden />
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Search by name, job title, or company"
            className="w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] py-2 pl-9 pr-3 text-sn-sm text-[color:var(--t1)] outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--blue)]/40"
          />
        </label>
        <button type="button" className={primary} onClick={() => setCreating(true)}>Create persona</button>
      </div>

      {!callType ? (
        <div className="flex flex-wrap gap-2">
          <button type="button" className={pickedType == null ? primary : quiet} onClick={() => { setPickedType(null); setSelectedKey(null); setShowCalls(false); }}>
            All personas
          </button>
          {CALL_TYPES.map((t) => (
            <button key={t.id} type="button" className={pickedType === t.id ? primary : quiet} onClick={() => { setPickedType(t.id); setDetailType(t.id); setSelectedKey(null); setShowCalls(false); }}>
              {t.label}
            </button>
          ))}
        </div>
      ) : null}

      <p className="text-sn-xs text-[color:var(--t3)]">{personas.isLoading ? 'Loading personas' : countLabel}</p>
      {personas.isError ? <p className="text-sn-sm text-[color:var(--rt)]">{personas.error.message}</p> : null}

      <div className="grid gap-4 lg:grid-cols-[minmax(0,22rem)_minmax(0,1fr)]">
        <div className={`${card} max-h-[70vh] overflow-y-auto`}>
          {people.map((p) => {
            const active = selectedPerson ? personKey(selectedPerson) === personKey(p) : false;
            return (
              <button
                key={personKey(p)}
                type="button"
                onClick={() => { setSelectedKey(personKey(p)); setShowCalls(false); }}
                className={`flex w-full items-center gap-3 border-b border-[color:var(--line2)] px-4 py-3 text-left transition-colors hover:bg-[color:var(--s3)]/50 ${active ? 'bg-[color:var(--s3)]/60' : ''}`}
              >
                <PersonaPortrait name={p.name} portraitUrl={p.portrait_url} className="size-9 text-sn-xs" />
                <span className="min-w-0">
                  <span className="block truncate text-sn-sm font-semibold text-[color:var(--t1)]">{p.name}</span>
                  <span className="block truncate text-sn-xs text-[color:var(--t2)]">{[p.job_title, p.company].filter(Boolean).join(' @ ')}</span>
                </span>
              </button>
            );
          })}
          {!personas.isLoading && !people.length ? <p className="px-4 py-6 text-sn-sm text-[color:var(--t3)]">No personas match that search.</p> : null}
        </div>

        <div className={`${card} p-5`}>
          {!selected ? (
            <p className="text-sn-sm text-[color:var(--t3)]">Select a persona to practice.</p>
          ) : (
            <div className="space-y-4">
              <div className="flex items-start gap-3">
                <PersonaPortrait name={selected.name} portraitUrl={selected.portrait_url} className="size-16 text-sn-sm" />
                <div>
                  <p className="text-sn-xs font-semibold uppercase tracking-[0.08em] text-[color:var(--blue)]">{callTypeLabel(selected.call_type) ?? 'Persona'}</p>
                  <h2 className="mt-1 text-xl font-semibold text-[color:var(--t1)]">{selected.name}</h2>
                  <p className="text-sn-sm text-[color:var(--t2)]">{[selected.job_title, selected.company].filter(Boolean).join(' @ ')}</p>
                  <p className="mt-1 text-sn-xs text-[color:var(--t3)]">{[selected.gender, selected.voice_label, selected.tone, selected.custom ? 'Custom' : null].filter(Boolean).join(' · ')}</p>
                </div>
              </div>
              {!activeType && !selected.custom ? (
                <div className="flex flex-wrap gap-2">
                  {CALL_TYPES.map((t) => (
                    <button key={t.id} type="button" className={detailType === t.id ? primary : quiet} onClick={() => { setDetailType(t.id); setShowCalls(false); }}>
                      {t.label}
                    </button>
                  ))}
                </div>
              ) : null}
              <div>
                <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Roleplay</p>
                <p className="mt-1 text-sn-sm leading-6 text-[color:var(--t2)]">{selected.situation}</p>
              </div>
              {selected.opening_line ? <p className="text-sn-sm text-[color:var(--t1)]">Opens with: “{selected.opening_line}”</p> : null}
              <div className="flex flex-wrap gap-2">
                <button type="button" className={primary} disabled={starting} onClick={() => void startCall(selected)}>
                  <Phone className="size-4" aria-hidden />
                  {starting ? 'Starting…' : 'Call'}
                </button>
                <button type="button" className={quiet} onClick={() => setShowCalls(true)}>View calls</button>
                <Link className={quiet} href={`${historyHref}?persona=${encodeURIComponent(selected.id)}`}>Call history</Link>
                {isAdmin ? <button type="button" className={quiet} onClick={() => void assign(selected)}>Assign</button> : null}
              </div>
              {showCalls ? (
                <div className="border-t border-[color:var(--line2)] pt-4">
                  <p className="text-sn-sm font-semibold text-[color:var(--t1)]">Previous calls with {selected.name}</p>
                  {calls.isLoading ? <p className="mt-2 text-sn-sm text-[color:var(--t3)]">Loading calls</p> : null}
                  {calls.isError ? <p className="mt-2 text-sn-sm text-[color:var(--rt)]">{calls.error.message}</p> : null}
                  {calls.data && !calls.data.length ? <p className="mt-2 text-sn-sm text-[color:var(--t3)]">No calls with this persona yet.</p> : null}
                  <ul className="mt-2 divide-y divide-[color:var(--line2)]">
                    {(calls.data ?? []).map((c) => (
                      <li key={c.id}>
                        <Link href={`${resultsBase}/${c.id}/results?return_to=${encodeURIComponent(historyHref)}`} className="flex items-center justify-between py-2 text-sn-sm transition-colors hover:text-[color:var(--blue)]">
                          <span>{c.started_at ? new Date(c.started_at).toLocaleString() : 'Call'}</span>
                          <span className="tabular-nums text-[color:var(--t2)]">{c.score == null ? c.status : Math.round(c.score)}</span>
                        </Link>
                      </li>
                    ))}
                  </ul>
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>

      {creating ? <CreatePersona callType={activeType} onClose={() => setCreating(false)} onCreated={(id) => { setCreating(false); setSelectedKey(id); void qc.invalidateQueries({ queryKey: ['practice-personas'] }); }} /> : null}

      <PracticeVoiceCallOverlay
        open={sessionId !== null}
        sessionId={sessionId ?? ''}
        token={token}
        mode="ai-practice"
        returnTo={historyHref}
        onClose={() => {
          setSessionId(null);
          setToken(null);
          void qc.invalidateQueries({ queryKey: ['practice-persona-calls'] });
        }}
      />
    </div>
  );
}

function CreatePersona({
  callType,
  onClose,
  onCreated,
}: {
  callType: string | null;
  onClose: () => void;
  onCreated: (id: string) => void;
}) {
  const voices = useQuery({ queryKey: ['practice-voices'], queryFn: listVoices, staleTime: 60_000 });
  const [name, setName] = useState('');
  const [job, setJob] = useState('');
  const [company, setCompany] = useState('');
  const [gender, setGender] = useState<'male' | 'female'>('female');
  const [voiceId, setVoiceId] = useState('');
  const [type, setType] = useState(callType ?? 'cold_call');
  const [tone, setTone] = useState('');
  const [situation, setSituation] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const choices = (voices.data?.voices ?? []).filter((v) => v.gender === gender);

  useEffect(() => {
    if (!choices.some((v) => v.id === voiceId)) setVoiceId(choices[0]?.id ?? '');
  }, [choices, voiceId]);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const created = await createPersona({
        name, job_title: job, company, gender, call_type: type, tone, situation,
        goal: '', opening_line: '', objections: [], disc_type: 'C', voice_id: voiceId,
      });
      onCreated(created.id);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Could not create the persona.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 p-4">
      <form
        className={`${card} w-full max-w-lg space-y-3 p-5`}
        onSubmit={(e) => { e.preventDefault(); void submit(); }}
      >
        <h2 className="text-lg font-semibold text-[color:var(--t1)]">Create persona</h2>
        <p className="text-sn-sm text-[color:var(--t2)]">The persona follows the admin guidelines for this workspace.</p>
        <input required value={name} onChange={(e) => setName(e.target.value)} placeholder="Name" className="w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm" />
        <input required value={job} onChange={(e) => setJob(e.target.value)} placeholder="Job title, for example VP of Sales" className="w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm" />
        <input required value={company} onChange={(e) => setCompany(e.target.value)} placeholder="Company" className="w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm" />
        <div className="flex gap-2">
          <select value={gender} onChange={(e) => setGender(e.target.value as 'male' | 'female')} className="rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm">
            <option value="female">Female</option>
            <option value="male">Male</option>
          </select>
          <select value={voiceId} onChange={(e) => setVoiceId(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm">
            {choices.map((v) => <option key={v.id} value={v.id}>{v.name} voice</option>)}
          </select>
          <select value={type} onChange={(e) => setType(e.target.value)} className="min-w-0 flex-1 rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm">
            {CALL_TYPES.map((t) => <option key={t.id} value={t.id}>{t.label}</option>)}
          </select>
        </div>
        <input value={tone} onChange={(e) => setTone(e.target.value)} placeholder="Manner, for example direct and impatient" className="w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm" />
        <textarea required minLength={10} value={situation} onChange={(e) => setSituation(e.target.value)} placeholder="How this person behaves on the call" className="min-h-24 w-full rounded-lg border border-[color:var(--line2)] bg-[color:var(--s1)] px-3 py-2 text-sn-sm" />
        {error ? <p className="text-sn-sm text-[color:var(--rt)]">{error}</p> : null}
        <div className="flex justify-end gap-2">
          <button type="button" className={quiet} onClick={onClose}>Cancel</button>
          <button type="submit" className={primary} disabled={busy}>{busy ? 'Saving…' : 'Save persona'}</button>
        </div>
      </form>
    </div>
  );
}
