'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { ENTERPRISE_SURFACE_STATIC } from '@/components/layout/enterprisePageChrome';
import { cn } from '@/lib/utils';
import {
  addFact,
  displayFactValue,
  getBrief,
  regenerateBrief,
  type Brief,
} from '@/features/open-house/api';

export function BriefView({ listingId }: { listingId: string }) {
  const [brief, setBrief] = useState<Brief | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const [keyName, setKeyName] = useState('roof_age');

  const load = useCallback(async () => {
    try {
      setBrief(await getBrief(listingId));
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not load the brief.');
    }
  }, [listingId]);

  useEffect(() => {
    void load();
  }, [load]);

  async function saveNote(event: FormEvent) {
    event.preventDefault();
    if (!note.trim()) return;
    try {
      await addFact(listingId, {
        field_group: 'agent_notes',
        field_key: keyName.trim() || 'agent_note',
        field_value: note.trim(),
        source: 'agent_note',
        visibility: 'brief_visible',
      });
      setNote('');
      setBrief(await regenerateBrief(listingId));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not save that note.');
    }
  }

  if (!brief && !error) {
    return <p className="text-sm text-[color:var(--t2)]">Building the brief from verified facts…</p>;
  }

  return (
    <div className="flex flex-col gap-4">
      {error ? <p className="text-sm text-[color:var(--t1)]">{error}</p> : null}
      {brief ? (
        <>
          <p className="text-sm text-[color:var(--t2)]">
            Brief v{brief.version} · {brief.status === 'fresh' ? 'Fresh' : 'Stale — not a live open house brief'}
          </p>
          <article className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col gap-3 p-4 text-sm text-[color:var(--t1)]')}>
            <h2 className="font-semibold">Property</h2>
            <p>{brief.property_overview}</p>
            <h2 className="font-semibold">Area</h2>
            <p>{brief.area_overview}</p>
            <h2 className="font-semibold">Functional buyer needs</h2>
            <p>{brief.buyer_needs}</p>
            <h2 className="font-semibold">Still to verify</h2>
            <ul className="list-disc pl-5">
              {brief.questions_to_verify.map((item) => (
                <li key={item}>{item}</li>
              ))}
            </ul>
          </article>
          <div className={cn(ENTERPRISE_SURFACE_STATIC, 'overflow-x-auto')}>
            <table className="w-full text-left text-sm">
              <thead className="text-[color:var(--t3)]">
                <tr>
                  <th className="px-4 py-2 font-medium">Field</th>
                  <th className="px-4 py-2 font-medium">Value</th>
                  <th className="px-4 py-2 font-medium">Source</th>
                  <th className="px-4 py-2 font-medium">Checked</th>
                </tr>
              </thead>
              <tbody>
                {brief.fields.map((field) => (
                  <tr key={`${field.field_group}:${field.field_key}`} className="border-t border-[color:var(--line)]">
                    <td className="px-4 py-2 text-[color:var(--t1)]">{field.label}</td>
                    <td className="px-4 py-2 text-[color:var(--t1)]">{displayFactValue(field.value, field.source)}</td>
                    <td className="px-4 py-2 capitalize text-[color:var(--t2)]">{field.source.replace(/_/g, ' ')}</td>
                    <td className="px-4 py-2 text-[color:var(--t2)]">
                      {field.verified_at ? new Date(field.verified_at).toLocaleString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <form onSubmit={(event) => void saveNote(event)} className={cn(ENTERPRISE_SURFACE_STATIC, 'flex flex-col gap-2 p-4')}>
            <p className="text-sm text-[color:var(--t2)]">
              An agent note is supporting input. It does not mark the listing active.
            </p>
            <input
              value={keyName}
              onChange={(event) => setKeyName(event.target.value)}
              className="rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2 text-sm"
              aria-label="Fact name"
            />
            <textarea
              value={note}
              onChange={(event) => setNote(event.target.value)}
              className="min-h-24 rounded-lg border border-[color:var(--line)] bg-[color:var(--s1)] px-3 py-2 text-sm"
              placeholder="What you want on the brief, in your own words"
            />
            <button type="submit" className="w-fit rounded-lg border border-[color:var(--line)] px-3 py-2 text-sm font-medium">
              Save note and refresh the brief
            </button>
          </form>
        </>
      ) : null}
    </div>
  );
}
