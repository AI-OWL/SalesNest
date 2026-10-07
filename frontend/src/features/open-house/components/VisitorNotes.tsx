'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import { addVisitorNote, listVisitorNotes, requestNextStep, type VisitorNote } from '@/features/open-house/api';

const EMPTY = {
  visitor_priorities: '',
  liked_features: '',
  concerns: '',
  property_fit_assessment: '',
  questions_to_research: '',
  representation_status: 'unknown',
  preferred_contact_method: 'none',
  consented_to_next_step: false,
  consent_detail: '',
};

export function VisitorNotes({ listingId }: { listingId: string }) {
  const [form, setForm] = useState(EMPTY);
  const [notes, setNotes] = useState<VisitorNote[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<string | null>(null);

  const load = useCallback(async () => {
    const page = await listVisitorNotes(listingId);
    setNotes(page.notes);
  }, [listingId]);

  useEffect(() => {
    void load().catch((err) => setError(err instanceof Error ? err.message : 'Could not load notes.'));
  }, [load]);

  function setField(key: string, value: string | boolean) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    setSaved(null);
    try {
      const note = await addVisitorNote(listingId, form);
      setSaved(note.id);
      setForm(EMPTY);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save the note.');
    }
  }

  async function nextStep(note: VisitorNote) {
    setError(null);
    try {
      await requestNextStep(listingId, note.id, 'Follow the next step they agreed to');
      setSaved(note.id);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'That next step needs explicit consent.');
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <p className="text-sm text-[color:var(--t2)]">
        These notes are about real visitors. They are not used to build practice scenarios or to score calls.
        Nothing is sent to a CRM or a marketing list unless they consented and you record what they agreed to.
      </p>
      <form onSubmit={(event) => void submit(event)} className={cn(ENTERPRISE_SURFACE_STATIC, 'grid gap-3 p-4 text-sm')}>
        {(
          [
            ['visitor_priorities', 'What they wanted'],
            ['liked_features', 'What they liked'],
            ['concerns', 'Concerns'],
            ['property_fit_assessment', 'How the property fit'],
            ['questions_to_research', 'Questions to research'],
          ] as const
        ).map(([key, label]) => (
          <label key={key} className="flex flex-col gap-1 text-[color:var(--t1)]">
            {label}
            <textarea
              value={form[key]}
              onChange={(event) => setField(key, event.target.value)}
              className="min-h-16 rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2"
            />
          </label>
        ))}
        <label className="flex flex-col gap-1">
          Representation
          <select
            value={form.representation_status}
            onChange={(event) => setField('representation_status', event.target.value)}
            className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2"
          >
            <option value="unknown">Unknown</option>
            <option value="has_agent">Has an agent</option>
            <option value="no_agent">No agent</option>
          </select>
        </label>
        <label className="flex flex-col gap-1">
          Preferred contact
          <select
            value={form.preferred_contact_method}
            onChange={(event) => setField('preferred_contact_method', event.target.value)}
            className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2"
          >
            <option value="none">None</option>
            <option value="email">Email</option>
            <option value="call">Call</option>
            <option value="text">Text</option>
          </select>
        </label>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={form.consented_to_next_step}
            onChange={(event) => setField('consented_to_next_step', event.target.checked)}
          />
          They agreed to a next step
        </label>
        <label className="flex flex-col gap-1">
          What they agreed to
          <textarea
            value={form.consent_detail}
            onChange={(event) => setField('consent_detail', event.target.value)}
            className="min-h-16 rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2"
          />
        </label>
        <button type="submit" className="w-fit rounded-lg border border-[color:var(--blue)] bg-[color:var(--s2)] px-3 py-2 font-medium">
          Save visitor note
        </button>
      </form>
      {error ? <p className="text-sm text-[color:var(--t1)]">{error}</p> : null}
      {saved ? <p className="text-sm text-[color:var(--t2)]">Saved.</p> : null}
      <ul className="flex flex-col gap-2">
        {notes.map((note) => (
          <li key={note.id} className={cn(ENTERPRISE_SURFACE_STATIC, 'p-4 text-sm text-[color:var(--t1)]')}>
            <p>{note.visitor_priorities || 'No priorities recorded.'}</p>
            <p className="mt-1 text-[color:var(--t2)]">
              Consent: {note.consented_to_next_step && note.consent_detail ? note.consent_detail : 'not given'}
            </p>
            <button type="button" onClick={() => void nextStep(note)} className="mt-2 text-sm underline-offset-2 hover:underline">
              Record the next step they agreed to
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
