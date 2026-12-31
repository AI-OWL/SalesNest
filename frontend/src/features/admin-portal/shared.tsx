'use client';

import { useState } from 'react';
import Link from 'next/link';
import { adminApi, useAdminContext, useAdminMutation, useAdminQuery } from './api';
import type { Assignment, AssignmentInput, Bot } from './types';
import { Area, Checks, Empty, Field, Input, Load, Modal, plural, Select, Sub, Sub2, TEXT_LINK, useToast } from './ui';

export type AssignPreset = { repIds?: string[]; skill?: string | null; botId?: string; note?: string; source?: AssignmentInput['source_type'] };

export function AssignDialog({ preset = {}, onClose }: { preset?: AssignPreset; onClose: () => void }) {
  const ctx = useAdminContext();
  const bots = useAdminQuery<Bot[]>('/roleplay/bots');
  const toast = useToast();
  const [target, setTarget] = useState(preset.botId ? `bot:${preset.botId}` : preset.skill ? `skill:${preset.skill}` : '');
  const [team, setTeam] = useState('');
  const [reps, setReps] = useState<string[]>(preset.repIds ?? []);
  const [due, setDue] = useState('');
  const [note, setNote] = useState(preset.note ?? '');
  const save = useAdminMutation(
    (b: AssignmentInput) => adminApi.post<{ created: Assignment[]; skipped: number }>('/assignments', b),
    (r) => {
      const skipped = r.skipped ? `${plural(r.skipped, 'rep')} already had this drill open` : '';
      toast(r.created.length ? [`Assigned to ${plural(r.created.length, 'rep')}`, skipped].filter(Boolean).join('. ') : skipped || 'Nothing was assigned');
      onClose();
    },
  );
  const [kind, id] = target.split(':');
  const tomorrow = new Date(Date.now() + 86_400_000).toLocaleDateString('en-CA');

  return (
    <Modal
      title="Assign a drill" text="Reps get a notification and find the drill in their practice hub. It completes automatically when they finish it."
      onClose={onClose} submit="Assign" busy={save.isPending} error={save.error} disabled={!id || (!team && !reps.length)}
      onSubmit={() => save.mutate({
        ...(kind === 'bot' ? { bot_id: id } : { skill_id: id }),
        rep_ids: reps,
        team_id: team || undefined,
        source_type: preset.source ?? 'manual',
        due_at: due ? new Date(`${due}T23:59:00`).toISOString() : undefined,
        note: note.trim() || undefined,
      })}
    >
      <Load q={ctx} rows={3}>
        {(c) => !c.reps.length ? <Empty title="No reps to assign yet" action={{ label: 'Invite Rep', href: '/admin/teams/invites' }} /> : (
          <>
            <Field label="Drill">
              <Select value={target} onChange={setTarget} placeholder="Choose a bot or skill drill" options={[
                ...(bots.data ?? []).map((b): [string, string] => [`bot:${b.id}`, `Bot: ${b.name}`]),
                ...c.skills.map((s): [string, string] => [`skill:${s.id}`, `Skill drill: ${s.label}`]),
              ]} />
            </Field>
            {bots.isError ? <Sub>Couldn&apos;t load your bots. Skill drills are still available.</Sub> : null}
            {c.teams.length ? <Field label="Whole team"><Select value={team} onChange={setTeam} options={c.teams} placeholder="No team" /></Field> : null}
            <div className="flex flex-col gap-1.5">
              <span className="text-[12px] font-medium">Reps {reps.length ? <Sub2>({reps.length} selected)</Sub2> : null}</span>
              <Checks options={c.reps} value={reps} onChange={setReps} />
            </div>
            <Field label="Due date" hint="Leave blank to use the workspace default."><Input type="date" min={tomorrow} value={due} onChange={(e) => setDue(e.target.value)} /></Field>
            <Field label="Note"><Area rows={2} maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} /></Field>
          </>
        )}
      </Load>
    </Modal>
  );
}

export function useAssign() {
  const [preset, setPreset] = useState<AssignPreset | null>(null);
  return { assign: setPreset, dialog: preset ? <AssignDialog preset={preset} onClose={() => setPreset(null)} /> : null };
}

export const MoreLink = ({ href, children }: { href: string; children: string }) => <Link href={href} className={TEXT_LINK}>{children}</Link>;
