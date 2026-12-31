'use client';

import { useEffect, useRef, useState } from 'react';
import { Mic, MicOff } from 'lucide-react';
import { Segmented } from '@/features/admin-portal/AdminTabs';
import { Area, Checks, Field, human, INK, InlineError, Input, Modal, MUTED, Sub, TEXT_LINK, useToast } from '@/features/admin-portal/ui';
import { cn } from '@/lib/utils';
import { rev, useAct, whisperPrompt, type Collateral, type Person, type Whisper, type WhisperLine, type WhisperPrompt } from './api';
import { Btn, H3 } from './shared';

type Rec = { continuous: boolean; interimResults: boolean; start: () => void; stop: () => void; onresult: (e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void; onerror: (e: { error: string }) => void; onend: () => void };
const speech = () => {
  const w = window as unknown as { SpeechRecognition?: new () => Rec; webkitSpeechRecognition?: new () => Rec };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
};

function Dispatch({ w, item, people, onClose }: { w: Whisper; item: Collateral; people: Person[]; onClose: () => void }) {
  const toast = useToast();
  const [to, setTo] = useState<string[]>([]);
  const [message, setMessage] = useState('');
  const emails = people.filter((p) => p.email).map((p) => ({ id: p.email!, label: `${p.name} (${p.email})` }));
  const send = useAct(() => rev.post(`/whisper/sessions/${w.session_id}/collateral`, { collateral_id: item.id, to, message }, { 'X-Whisper-Token': w.token }), () => { toast('Queued for approval'); onClose(); });
  return (
    <Modal title={`Send ${item.title}`} text="This queues an email for approval in the review queue." onClose={onClose} onSubmit={() => send.mutate()} submit="Queue email" busy={send.isPending} disabled={!to.length} error={send.error}>
      {emails.length ? <Checks max={5} options={emails} value={to} onChange={setTo} /> : <Sub>Add a stakeholder with an email address to this deal first.</Sub>}
      <Field label="Message"><Area maxLength={2000} placeholder="Optional" value={message} onChange={(e) => setMessage(e.target.value)} /></Field>
    </Modal>
  );
}

export function WhisperPanel({ w, people, onClose }: { w: Whisper; people: Person[]; onClose: () => void }) {
  const [lines, setLines] = useState<WhisperLine[]>([]);
  const [prompts, setPrompts] = useState<WhisperPrompt[]>([]);
  const [speaker, setSpeaker] = useState<WhisperLine['speaker']>('buyer');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [quiet, setQuiet] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [listening, setListening] = useState(false);
  const [send, setSend] = useState<Collateral | null>(null);
  const st = useRef({ lines: [] as WhisperLine[], speaker, last: 0, busy: false, dirty: false, timer: 0 as unknown as ReturnType<typeof setTimeout>, abort: new AbortController(), rec: null as Rec | null });
  st.current.speaker = speaker;

  const ask = async () => {
    const s = st.current;
    if (!s.lines.length || s.abort.signal.aborted) return;
    const wait = s.last + w.min_gap_seconds * 1000 + 300 - Date.now();
    if (s.busy || wait > 0) {
      s.dirty = true;
      clearTimeout(s.timer);
      if (!s.busy) s.timer = setTimeout(ask, wait);
      return;
    }
    s.busy = true; s.dirty = false; s.last = Date.now();
    setBusy(true); setError(null);
    try {
      const p = await whisperPrompt(w, s.lines, s.abort.signal);
      setQuiet(p.kind === 'none' && !p.collateral);
      if (p.kind !== 'none' || p.collateral) setPrompts((all) => [p, ...all].slice(0, 8));
    } catch (e) {
      if (!s.abort.signal.aborted) setError(e instanceof Error ? e.message : 'Live coaching failed.');
    } finally {
      s.busy = false;
      if (!s.abort.signal.aborted) { setBusy(false); if (s.dirty) void ask(); }
    }
  };
  const add = (t: string) => {
    const line = t.trim().slice(0, 2000);
    if (!line) return;
    st.current.lines = [...st.current.lines, { speaker: st.current.speaker, text: line }].slice(-30);
    setLines(st.current.lines);
    void ask();
  };
  const listen = () => {
    const s = st.current;
    if (s.rec) { s.rec.onend = () => {}; s.rec.stop(); s.rec = null; setListening(false); return; }
    const R = speech();
    if (!R) return;
    const rec = new R();
    rec.continuous = true; rec.interimResults = false;
    rec.onresult = (e) => { for (let i = e.resultIndex; i < e.results.length; i++) if (e.results[i].isFinal) add(e.results[i][0].transcript); };
    rec.onerror = (e) => { if (e.error !== 'no-speech' && e.error !== 'aborted') { rec.onend = () => {}; s.rec = null; setListening(false); setError('Your browser couldn’t use the microphone. You can type instead.'); } };
    rec.onend = () => { try { rec.start(); } catch { s.rec = null; setListening(false); } };
    rec.start(); s.rec = rec; setListening(true);
  };

  useEffect(() => {
    const s = st.current;
    s.abort = new AbortController();
    return () => {
      s.abort.abort(); clearTimeout(s.timer);
      if (s.rec) { s.rec.onend = () => {}; s.rec.stop(); s.rec = null; }
    };
  }, []);
  const end = () => { void rev.del(`/whisper/sessions/${w.session_id}`, { 'X-Whisper-Token': w.token }).catch(() => {}); onClose(); };

  const [now, ...earlier] = prompts;
  return (
    <>
    <Modal side wide title="Live coaching" text="Prompts while you’re on a call. What you enter here isn’t saved." onClose={end}>
      <div aria-live="polite" className="flex min-h-24 flex-col justify-center gap-2 rounded-lg bg-[color:var(--s3)] p-4">
        {now ? <>
          <Sub>{human(now.kind === 'none' ? 'collateral' : now.kind)}</Sub>
          {now.prompt ? <p className={cn('text-[16px] font-medium', INK)}>{now.prompt}</p> : null}
          {now.collateral ? <div><Btn onClick={() => setSend(now.collateral)}>Send {now.collateral.title}</Btn></div> : null}
        </> : <p className={MUTED}>{quiet ? 'Nothing to add right now.' : 'Add what the buyer just said to get a prompt.'}</p>}
        {busy ? <Sub>Thinking…</Sub> : quiet && now ? <Sub>Nothing new to add.</Sub> : null}
      </div>
      {error ? <InlineError message={error} onRetry={lines.length ? () => void ask() : undefined} onDismiss={() => setError(null)} /> : null}
      <div className="flex flex-col gap-2">
        <Segmented label="Who is speaking" value={speaker} onChange={setSpeaker} options={[['buyer', 'Buyer'], ['rep', 'Me']]} />
        <div className="flex gap-2">
          <Input aria-label="What was said" placeholder="What was just said?" maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); add(text); setText(''); } }} />
          <Btn primary disabled={!text.trim()} onClick={() => { add(text); setText(''); }}>Add</Btn>
          {speech() ? <Btn aria-label={listening ? 'Stop listening' : 'Listen with microphone'} onClick={listen}>{listening ? <MicOff className="size-4" aria-hidden /> : <Mic className="size-4" aria-hidden />}</Btn> : null}
        </div>
        {listening ? <Sub>Listening. Your browser transcribes the audio.</Sub> : null}
      </div>
      {earlier.length ? <div className="flex flex-col gap-1.5"><H3>Earlier prompts</H3>{earlier.map((p) => <p key={p.at} className={MUTED}>{p.prompt || p.collateral?.title}</p>)}</div> : null}
      <div className="flex flex-col gap-2">
        <H3>Approved collateral</H3>
        {w.collateral.length ? w.collateral.map((c) => (
          <div key={c.id} className="flex items-center justify-between gap-3">
            <div className="min-w-0"><a href={c.url} target="_blank" rel="noreferrer" className={TEXT_LINK}>{c.title}</a><Sub className="line-clamp-2">{c.description}</Sub></div>
            <Btn onClick={() => setSend(c)}>Send</Btn>
          </div>
        )) : <Sub>An admin hasn’t approved any collateral yet.</Sub>}
      </div>
      <div className="flex justify-end"><Btn onClick={end}>End session</Btn></div>
    </Modal>
    {send ? <Dispatch w={w} item={send} people={people} onClose={() => setSend(null)} /> : null}
    </>
  );
}
