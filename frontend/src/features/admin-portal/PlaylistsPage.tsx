'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ListVideo } from 'lucide-react';
import { adminApi, qs, useAdminMutation, useAdminQuery } from './api';
import { callTypeLabel } from './callTypes';
import type { Activity, Playlist, PlaylistInput, Report, Source } from './types';
import { activityHref, Area, Badge, callLength, Card, Checks, Confirm, Empty, Field, human, InlineError, Input, joined, Load, Modal, Page, Paged, plural, PRIMARY_BTN, QUIET_BTN, Row, Rows, Score, Select, Strong, Sub, Sub2, useParam, useToast, when } from './ui';

const MAX_CALLS = 50;
const SOURCES: [string, string][] = [['all', 'All calls'], ['practice', 'Simulated calls'], ['real', 'Real calls']];
const kind = (a: Activity) => (a.source === 'real' ? 'Real' : 'Simulated');
const title = (a: Activity) => a.title || (a.source === 'real' ? 'Real call' : 'Practice call');

function PlaylistEditor({ playlist, onClose }: { playlist?: Playlist; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(playlist?.name ?? '');
  const [description, setDescription] = useState(playlist?.description ?? '');
  const [picked, setPicked] = useState(playlist?.calls.map((c) => c.id) ?? []);
  const [source, setSource] = useState<Source>('all');
  const [search, setSearch] = useState('');
  const [from] = useState(() => new Date(Date.now() - 364 * 86_400_000).toLocaleDateString('en-CA'));
  const q = useAdminQuery<Report>(`/reports${qs({ date_from: from, source, limit: '200' })}`, { poll: false, keep: true });
  const save = useAdminMutation(
    (body: PlaylistInput) => (playlist ? adminApi.patch(`/playlists/${playlist.id}`, body) : adminApi.post('/playlists', body)),
    () => { toast(playlist ? 'Playlist updated' : 'Playlist created'); onClose(); },
  );
  const remove = useAdminMutation(() => adminApi.del(`/playlists/${playlist!.id}`));

  return (
    <Modal wide title={playlist ? `Edit ${playlist.name}` : 'New playlist'} onClose={onClose} submit={playlist ? 'Save playlist' : 'Create playlist'} busy={save.isPending} error={save.error} disabled={!name.trim()}
      onSubmit={() => save.mutate({ name: name.trim(), description: description.trim() || null, call_ids: picked })}>
      <Field label="Name"><Input required maxLength={120} placeholder="Best discovery calls" value={name} onChange={(e) => setName(e.target.value)} /></Field>
      <Field label="Description"><Area rows={2} maxLength={500} placeholder="Optional" value={description} onChange={(e) => setDescription(e.target.value)} /></Field>
      <div className="flex flex-col gap-2">
        <span className="text-[12px] font-medium">Calls <Sub2>({picked.length} of {MAX_CALLS} selected)</Sub2></span>
        <div className="flex flex-wrap gap-2">
          <Input aria-label="Search calls" placeholder="Search by rep or title" className="h-8 min-w-40 flex-1" value={search} onChange={(e) => setSearch(e.target.value)} onKeyDown={(e) => { if (e.key === 'Enter') e.preventDefault(); }} />
          <Select label="Call source" className="h-8 w-40" value={source} onChange={(v) => setSource(v as Source)} options={SOURCES} />
        </div>
        <Load q={q} rows={3}>{(d) => {
          const seen = new Set(d.rows.map((r) => r.id));
          const all = [...(playlist?.calls ?? []).filter((c) => !seen.has(c.id) && (source === 'all' || c.source === source)), ...d.rows];
          const needle = search.trim().toLowerCase();
          const hits = all.filter((a) => `${a.rep_name} ${title(a)}`.toLowerCase().includes(needle));
          if (!all.length) return <Sub>No calls from your reps in the last year.</Sub>;
          if (!hits.length) return <Sub>No calls match your search.</Sub>;
          return (
            <>
              <Checks max={MAX_CALLS} value={picked} onChange={setPicked} options={hits.map((a) => ({ id: a.id, label: joined(a.rep_name, title(a), kind(a), a.overall != null && `Score ${a.overall}`, when(a.occurred_at)) }))} />
              {d.total > d.rows.length ? <Sub>Showing the newest {d.rows.length} of {d.total.toLocaleString()} calls.</Sub> : null}
            </>
          );
        }}</Load>
      </div>
      {playlist ? <div><Confirm label="Delete playlist" title={`Delete ${playlist.name}?`} text="The calls in it stay in Call History." run={() => remove.mutateAsync()} onDone={() => { toast('Playlist deleted'); onClose(); }} /></div> : null}
    </Modal>
  );
}

export function PlaylistsPage() {
  const q = useAdminQuery<Playlist[]>('/playlists');
  const [isNew, setNew] = useParam('new');
  const [editing, setEditing] = useState<Playlist | null>(null);
  const toast = useToast();
  const drop = useAdminMutation(({ p, id }: { p: Playlist; id: string }) => adminApi.patch(`/playlists/${p.id}`, { call_ids: p.calls.filter((c) => c.id !== id).map((c) => c.id) }), () => toast('Call removed'));
  const create = () => setNew('1');
  return (
    <Page title="Playlists" meta="Collections of simulated and real calls worth revisiting. Other admins see the calls they have access to."
      actions={<button type="button" className={PRIMARY_BTN} onClick={create}>New playlist</button>}>
      {drop.error ? <InlineError message={drop.error.message} onDismiss={drop.reset} /> : null}
      {!q.data ? <Card><Load q={q} rows={5}>{() => null}</Load></Card>
        : !q.data.length ? <Card><Empty icon={ListVideo} title="No playlists yet" text="Group great calls or common mistakes so you can find them again." action={{ label: 'New playlist', onClick: create }} /></Card>
        : q.data.map((p) => (
          <Card key={p.id} title={p.name} hint={joined(plural(p.calls.length, 'call'), p.description)}
            action={p.editable ? <button type="button" className={QUIET_BTN} aria-label={`Edit ${p.name}`} onClick={() => setEditing(p)}>Edit</button> : null}>
            {p.calls.length ? (
              <Paged items={p.calls} size={8}>{(page) => (
                <Rows>{page.map((c) => (
                  <Row key={c.id}>
                    <div className="min-w-0 flex-1 basis-60">
                      <div className="flex flex-wrap items-center gap-2"><Strong>{title(c)}</Strong><Badge tone={c.source === 'real' ? 'blue' : 'gray'}>{kind(c)}</Badge></div>
                      <Sub>{joined(c.rep_name, callTypeLabel(c.call_type) ?? human(c.call_type), c.duration_seconds ? callLength(c.duration_seconds) : null, when(c.occurred_at))}</Sub>
                    </div>
                    <div className="flex items-center gap-2">
                      <Score v={c.overall} />
                      <Link href={activityHref(c.source, c.id, c.captured)} className={QUIET_BTN}>Review</Link>
                      {p.editable ? <button type="button" className={QUIET_BTN} disabled={drop.isPending} aria-label={`Remove ${title(c)} from ${p.name}`} onClick={() => drop.mutate({ p, id: c.id })}>Remove</button> : null}
                    </div>
                  </Row>
                ))}</Rows>
              )}</Paged>
            ) : <Empty icon={ListVideo} title="No calls in this playlist" action={p.editable ? { label: 'Add calls', onClick: () => setEditing(p) } : undefined} />}
          </Card>
        ))}
      {isNew ? <PlaylistEditor onClose={() => setNew(null)} /> : null}
      {editing ? <PlaylistEditor playlist={editing} onClose={() => setEditing(null)} /> : null}
    </Page>
  );
}
