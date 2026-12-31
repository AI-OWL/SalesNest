'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckCircle2, LinkIcon } from 'lucide-react';
import { assessmentStep, type CandidateView } from '@/app/actions/assessment';
import { Area, Card, Empty, INK, InlineError, MUTED, Skeleton, Sub, Submit, when } from '@/features/admin-portal/ui';
import { cn } from '@/lib/utils';
import { Btn, H3 } from './shared';

type Step = Parameters<typeof assessmentStep>[1];

export function Assessment({ token }: { token: string }) {
  const [v, setV] = useState<CandidateView | null>(null);
  const [busy, setBusy] = useState<Step | null>('view');
  const [err, setErr] = useState<{ error: string; gone: boolean } | null>(null);
  const [text, setText] = useState('');
  const [confirm, setConfirm] = useState(false);
  const end = useRef<HTMLDivElement>(null);

  const run = useCallback(async (step: Step, turn?: { message: string; turn: number }) => {
    setBusy(step); setErr(null);
    const r = await assessmentStep(token, step, turn).catch(() => ({ data: undefined, error: "Couldn't reach the assessment. Try again.", gone: false }));
    setBusy(null);
    if (!r.data) { setErr({ error: r.error, gone: r.gone }); return; }
    setV(r.data);
    if (step === 'reply') setText('');
  }, [token]);
  useEffect(() => { void run('view'); }, [run]);
  useEffect(() => { if (v?.status === 'scoring' && !busy) { const t = setTimeout(() => void run('view'), 4000); return () => clearTimeout(t); } }, [v, busy, run]);
  const n = v?.transcript.length;
  useEffect(() => { if (n && n > 1) end.current?.scrollIntoView({ block: 'nearest' }); }, [n]);

  const over = v && (v.ended || v.turns_left === 0);
  return (
    <main className="sn-admin-theme sn-coaching min-h-0 flex-1 overflow-y-auto bg-[color:var(--bg)] px-4 py-8 text-[14px] text-[color:var(--t1)] sm:py-12">
      <div className="mx-auto flex max-w-2xl flex-col gap-4">
        {err?.gone ? <Card><Empty icon={LinkIcon} title="This link isn’t available" text="It may have expired or been withdrawn. Ask the person who sent it for a new one." /></Card>
          : !v ? (err ? <InlineError message={err.error} onRetry={() => void run('view')} /> : <Card><Skeleton rows={5} /></Card>)
          : (
            <>
              <header>
                <Sub>{v.company}</Sub>
                <h1 className={cn('text-[22px] font-semibold', INK)}>{v.title}</h1>
              </header>
              {v.status === 'completed' ? <Card><Empty icon={CheckCircle2} title="Assessment submitted" text={`Thanks, ${v.candidate}. ${v.company} has your responses. You can close this page.`} /></Card>
                : v.status === 'scoring' ? <Card pad><p role="status" className={MUTED}>Submitting your assessment…</p></Card>
                : v.status === 'invited' ? (
                  <Card pad>
                    <p>Hi {v.candidate}. You’ll have a written conversation with an AI buyer{[v.buyer === 'Buyer' ? '' : v.buyer, v.buyer_title].filter(Boolean).map((x) => `, ${x}`).join('')}.</p>
                    <p className={cn('whitespace-pre-wrap', MUTED)}>{v.brief}</p>
                    {v.goal && v.goal !== v.brief ? <div><H3>Your goal</H3><p className={MUTED}>{v.goal}</p></div> : null}
                    <Sub>You have up to {v.turns_left} replies. Your progress is saved, so you can return to this link until {when(v.expires_at)}.</Sub>
                    <div><Btn primary busy={busy === 'start'} onClick={() => void run('start')}>Start assessment</Btn></div>
                  </Card>
                ) : (
                  <>
                    <Card pad><p className={MUTED}>{v.goal || v.brief}</p></Card>
                    <ol aria-live="polite" className="flex flex-col gap-3">
                      {v.transcript.map((t, i) => (
                        <li key={i} className={cn('flex max-w-[85%] flex-col gap-1', t.role === 'candidate' ? 'self-end items-end' : 'self-start')}>
                          <Sub>{t.role === 'candidate' ? 'You' : v.buyer}</Sub>
                          <p className={cn('whitespace-pre-wrap break-words rounded-xl px-3.5 py-2.5', t.role === 'candidate' ? 'bg-[color:var(--bt)]' : 'border border-[color:var(--line)] bg-[color:var(--s1)]')}>{t.text}</p>
                        </li>
                      ))}
                      {busy === 'reply' ? <li><Sub>{v.buyer} is replying…</Sub></li> : null}
                    </ol>
                    <div ref={end} />
                    <Card pad>
                      {over ? <p>The conversation is over. Submit your assessment when you’re ready.</p> : (
                        <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (text.trim()) void run('reply', { message: text.trim(), turn: v.transcript.length }); }}>
                          <Area aria-label="Your reply" placeholder="Write your reply" required maxLength={2000} disabled={Boolean(busy)} value={text} onChange={(e) => setText(e.target.value)} />
                          <div className="flex items-center justify-between gap-3"><Sub>{v.turns_left} {v.turns_left === 1 ? 'reply' : 'replies'} left</Sub><Submit busy={busy === 'reply'} disabled={Boolean(busy) || !text.trim()}>Send</Submit></div>
                        </form>
                      )}
                      <div className={cn('flex flex-wrap items-center justify-between gap-3', !over && 'border-t border-[color:var(--line)] pt-3')}>
                        <Sub>{busy === 'finish' ? 'Submitting. This can take a minute.' : !v.can_finish ? 'Reply at least twice before submitting.' : confirm ? 'You can’t change your answers after submitting.' : 'Done with the conversation?'}</Sub>
                        <div className="flex gap-2">
                          {confirm && !busy ? <Btn onClick={() => setConfirm(false)}>Keep going</Btn> : null}
                          <Btn primary={Boolean(over) || confirm} busy={busy === 'finish'} disabled={!v.can_finish || Boolean(busy)} onClick={() => (confirm ? void run('finish') : setConfirm(true))}>{confirm ? 'Confirm submit' : 'Submit assessment'}</Btn>
                        </div>
                      </div>
                    </Card>
                  </>
                )}
              {err ? <InlineError message={err.error} onDismiss={() => setErr(null)} /> : null}
            </>
          )}
      </div>
    </main>
  );
}
