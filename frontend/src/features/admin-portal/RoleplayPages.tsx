'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Bot as BotIcon, Copy, Package } from 'lucide-react';
import { adminApi, useAdminContext, useAdminMutation, useAdminQuery, useSettings } from './api';
import { HatchLearnDashboardShell } from '@/components/hatch/HatchLearnDashboardShell';
import { CoachingHeader } from '@/features/call-review/ui';
import { PersonaStudio } from '@/features/practice-personas/PersonaStudio';
import { CALL_TYPES, callTypeBySlug, callTypeHref, callTypeLabel, callTypeOf } from './callTypes';
import { GuidelinesPanel } from './GuidelinesPage';
import { GuidelinesNote } from '@/features/training/components/GuidelinesNote';
import { MoreLink, useAssign } from './shared';
import type { AdminContext, Bot, BotInput, Difficulty, GroundingDoc, Persona, Privacy, Settings } from './types';
import { Area, Badge, Card, Checks, Confirm, Empty, Field, human, InlineError, Input, joined, labelOf, Load, Modal, MUTED, num, Page, Paged, plural, PRIMARY_BTN, QUIET_BTN, Row, Rows, Score, Select, SettingsForm, Strong, Sub, Table, TD, Toggle, lines, useParam, useToast } from './ui';

const PRIVACY: [string, string][] = [['private', 'Private'], ['public', 'Public']];
const LEVELS: [string, string][] = [['easy', 'Easy'], ['medium', 'Medium'], ['hard', 'Hard']];
const DISC: [string, string][] = [['D', 'D · Direct'], ['I', 'I · Outgoing'], ['S', 'S · Steady'], ['C', 'C · Analytical']];
const PRIVACY_HINT = 'Public bots appear in every rep’s practice hub. Private bots are visible only to you and the reps you assign.';
const NEW_BOT = { label: 'Create Bot', href: '/admin/roleplay?new=1' };

export const BLANK_PERSONA: Persona = { persona_name: '', job_title: '', company: '', disc_type: 'I', tone: '', situation: '', goal: '', opening_line: '', objections: [], stakeholders: [], screen_context: '' };

type Prefs = Settings['roleplay_settings'];
type Seed = { bot?: Bot; draft?: Partial<BotInput> };

const useBots = () => useAdminQuery<Bot[]>('/roleplay/bots');
const inputOf = (b: Bot): BotInput => ({ name: b.name, description: b.description, call_type: b.call_type, difficulty: b.difficulty, privacy_mode: b.privacy_mode, language: b.language, persona_config: b.persona_config, grounding_doc_ids: b.grounding_doc_ids, pack_name: b.pack_name });

export function BotEditor({ seed, onClose }: { seed: Seed; onClose: () => void }) {
  const ctx = useAdminContext();
  const settings = useSettings();
  if (!ctx.data) return <Modal title="Buyer bot" onClose={onClose}><Load q={ctx}>{() => null}</Load></Modal>;
  if (!settings.data) return <Modal title="Buyer bot" onClose={onClose}><Load q={settings}>{() => null}</Load></Modal>;
  return <BotForm seed={seed} ctx={ctx.data} prefs={settings.data.roleplay_settings} onClose={onClose} />;
}

function BotForm({ seed, ctx, prefs, onClose }: { seed: Seed; ctx: AdminContext; prefs: Prefs; onClose: () => void }) {
  const toast = useToast();
  const docs = useAdminQuery<GroundingDoc[]>('/roleplay/documents', { poll: false });
  const { bot } = seed;
  const [b, setB] = useState<BotInput>(() => bot ? inputOf(bot) : {
    name: '', description: null, difficulty: 'medium', privacy_mode: prefs.default_privacy, language: prefs.default_language,
    persona_config: BLANK_PERSONA, grounding_doc_ids: [], pack_name: null, ...seed.draft,
    call_type: callTypeOf(seed.draft?.call_type)?.id ?? seed.draft?.call_type ?? null,
  });
  const p = b.persona_config;
  const [obj, setObj] = useState(p.objections.join('\n'));
  const [stake, setStake] = useState(p.stakeholders.join('\n'));
  const set = (x: Partial<BotInput>) => setB((v) => ({ ...v, ...x }));
  const per = (x: Partial<Persona>) => setB((v) => ({ ...v, persona_config: { ...v.persona_config, ...x } }));
  const text = (k: 'persona_name' | 'job_title' | 'company' | 'tone' | 'situation' | 'goal' | 'opening_line' | 'screen_context', maxLength: number) => ({ value: p[k], maxLength, onChange: (e: { target: { value: string } }) => per({ [k]: e.target.value }) });
  const save = useAdminMutation((body: Partial<BotInput>) => bot ? adminApi.patch<Bot>(`/roleplay/bots/${bot.id}`, body) : adminApi.post<Bot>('/roleplay/bots', body), () => { toast(bot ? 'Bot updated' : 'Bot created'); onClose(); });
  const remove = useAdminMutation((id: string) => adminApi.del(`/roleplay/bots/${id}`));
  const langs = ctx.languages.filter((l) => prefs.enabled_languages.includes(l.id) || l.id === bot?.language);
  const known = docs.data;

  const submit = () => {
    const persona_config: Persona = {
      ...p, objections: lines(obj, 8),
      stakeholders: prefs.multi_party_enabled ? lines(stake, 4) : [],
      screen_context: prefs.screen_aware_enabled ? p.screen_context : '',
    };
    const body: Partial<BotInput> = { ...b, persona_config, grounding_doc_ids: known ? b.grounding_doc_ids.filter((id) => known.some((d) => d.id === id)) : b.grounding_doc_ids };
    if (bot) {
      // Send only what changed, so an older bot stays editable after workspace rules tighten.
      const before = inputOf(bot) as Record<string, unknown>;
      for (const k of Object.keys(body)) if (JSON.stringify(before[k]) === JSON.stringify((body as Record<string, unknown>)[k])) delete (body as Record<string, unknown>)[k];
      if (!Object.keys(body).length) return onClose();
    }
    save.mutate(body);
  };

  return (
    <Modal wide title={bot ? `Edit ${bot.name}` : b.parent_bot_id ? 'New variation' : 'New buyer bot'} onClose={onClose} onSubmit={submit} submit={bot ? 'Save bot' : 'Create bot'} busy={save.isPending} error={save.error}>
      <GuidelinesNote rules={(prefs.guidelines ?? []).map((g) => g.text)} />
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Bot name"><Input required maxLength={120} value={b.name} onChange={(e) => set({ name: e.target.value })} /></Field>
        <Field label="Call type"><Select value={b.call_type ?? ''} onChange={(v) => set({ call_type: v || null })} placeholder="No call type" options={[...CALL_TYPES.map((t): [string, string] => [t.id, t.one]), ...(b.call_type && !callTypeLabel(b.call_type) ? [[b.call_type, human(b.call_type)] as [string, string]] : [])]} /></Field>
        <Field label="Description" className="sm:col-span-2"><Input maxLength={1000} value={b.description ?? ''} onChange={(e) => set({ description: e.target.value })} /></Field>
        <Field label="Buyer name"><Input {...text('persona_name', 80)} /></Field>
        <Field label="Job title"><Input {...text('job_title', 120)} /></Field>
        <Field label="Company"><Input {...text('company', 120)} /></Field>
        <Field label="Personality (DISC)"><Select value={p.disc_type} onChange={(v) => per({ disc_type: v as Persona['disc_type'] })} options={DISC} /></Field>
        <Field label="Difficulty"><Select value={b.difficulty} onChange={(v) => set({ difficulty: v as Difficulty })} options={LEVELS} /></Field>
        <Field label="Language"><Select value={b.language} onChange={(language) => set({ language })} options={langs} /></Field>
        <Field label="Situation" hint="Who the buyer is and why this call is happening. At least 10 characters." className="sm:col-span-2"><Area required minLength={10} rows={4} {...text('situation', 3000)} /></Field>
        <Field label="Rep’s goal"><Input {...text('goal', 500)} /></Field>
        <Field label="Tone"><Input placeholder="Busy and skeptical" {...text('tone', 300)} /></Field>
        <Field label="Opening line" className="sm:col-span-2"><Input {...text('opening_line', 400)} /></Field>
        <Field label="Objections" hint="One per line, up to 8." className="sm:col-span-2"><Area value={obj} onChange={(e) => setObj(e.target.value)} /></Field>
        {prefs.multi_party_enabled ? <Field label="Other stakeholders" hint="One per line, up to 4. For example: CFO, focused on payback period." className="sm:col-span-2"><Area rows={2} value={stake} onChange={(e) => setStake(e.target.value)} /></Field> : null}
        {prefs.screen_aware_enabled ? <Field label="Shared screen or materials" hint="Describe what the rep will present so the buyer can question it." className="sm:col-span-2"><Area rows={2} {...text('screen_context', 1000)} /></Field> : null}
        <Field label="Privacy" hint={bot && !bot.is_mine ? 'Only the creator can change privacy.' : PRIVACY_HINT}><Select disabled={Boolean(bot && !bot.is_mine)} value={b.privacy_mode} onChange={(v) => set({ privacy_mode: v as Privacy })} options={PRIVACY} /></Field>
        <Field label="Practice pack"><Input maxLength={80} placeholder="Optional" value={b.pack_name ?? ''} onChange={(e) => set({ pack_name: e.target.value })} /></Field>
      </div>
      <div className="flex flex-col gap-1.5">
        <span className="text-[12px] font-medium">Grounding documents (up to 5)</span>
        {docs.isError ? <InlineError message={docs.error.message} onRetry={() => void docs.refetch()} />
          : !known ? <Sub>Loading documents…</Sub>
          : known.length ? <Checks max={5} options={known.map((d) => ({ id: d.id, label: d.title }))} value={b.grounding_doc_ids} onChange={(grounding_doc_ids) => set({ grounding_doc_ids })} />
          : <Sub>No documents in your knowledge base yet. <MoreLink href="/admin/knowledge/documents?new=1">Add documents</MoreLink></Sub>}
      </div>
      {bot?.is_mine ? <div><Confirm label="Delete bot" title={`Delete ${bot.name}?`} text="The bot leaves the practice hub and its open assignments are cancelled. Past sessions are kept." run={() => remove.mutateAsync(bot.id)} onDone={() => { toast('Bot deleted'); onClose(); }} /></div> : null}
    </Modal>
  );
}

function useEditor() {
  const [seed, setSeed] = useState<Seed | null>(null);
  return { edit: setSeed, editor: seed ? <BotEditor seed={seed} onClose={() => setSeed(null)} /> : null };
}

function usePatchBot() {
  const toast = useToast();
  const m = useAdminMutation(({ id, body }: { id: string; body: Partial<BotInput> }) => adminApi.patch(`/roleplay/bots/${id}`, body), () => toast('Bot updated'));
  return { patch: (id: string, body: Partial<BotInput>, done?: () => void) => m.mutate({ id, body }, { onSuccess: done }), busy: m.isPending, error: m.error ? <InlineError message={m.error.message} onDismiss={m.reset} /> : null };
}

const PrivacyBadge = ({ v }: { v: Privacy }) => <Badge tone={v === 'public' ? 'blue' : 'gray'}>{human(v)}</Badge>;
const who = (b: Bot) => joined(b.persona_config.persona_name, b.persona_config.job_title) || b.description || '';

export function BotTable({ bots, onEdit, onAssign, empty }: { bots: Bot[]; onEdit: (s: Seed) => void; onAssign: (id: string) => void; empty: { label: string; href?: string; onClick?: () => void } }) {
  const langs = useAdminContext().data?.languages;
  if (!bots.length) return <Empty icon={BotIcon} title="No buyer bots yet" text="Build a realistic buyer your reps can practice with." action={empty} />;
  return (
    <Paged items={bots}>{(page) => (
      <Table head={['Bot', 'Type', 'Difficulty', 'Language', 'Privacy', 'Sessions', 'Avg score', '']}>
        {page.map((b) => (
          <tr key={b.id}>
            <td className={`${TD} min-w-[180px]`}><Strong>{b.name}</Strong><Sub>{joined(who(b), !b.is_mine && b.created_by_name && `by ${b.created_by_name}`)}</Sub></td>
            <td className={`${TD} ${MUTED}`}>{callTypeLabel(b.call_type) ?? human(b.call_type)}</td>
            <td className={TD}>{human(b.difficulty)}</td>
            <td className={TD}>{labelOf(langs, b.language)}</td>
            <td className={TD}><PrivacyBadge v={b.privacy_mode} /></td>
            <td className={TD}>{num(b.sessions)}</td>
            <td className={TD}><Score v={b.avg_score} /></td>
            <td className={TD}><div className="flex justify-end gap-2">
              {b.scenario_id ? <Link className={QUIET_BTN} href={`${callTypeHref(callTypeOf(b.call_type))}?scenario=${b.scenario_id}`}>Try</Link> : null}
              <button type="button" className={QUIET_BTN} onClick={() => onAssign(b.id)}>Assign</button>
              <button type="button" className={QUIET_BTN} onClick={() => onEdit({ bot: b })}>Edit</button>
            </div></td>
          </tr>
        ))}
      </Table>
    )}</Paged>
  );
}

export function BotsPage() {
  const q = useBots();
  const [isNew, setNew] = useParam('new');
  const [search, setSearch] = useState('');
  const { edit, editor } = useEditor();
  const { assign, dialog } = useAssign();
  const create = { label: 'Create Bot', onClick: () => setNew('1') };
  return (
    <Page title="Buyer Bot Builder" meta="Create the buyers your reps practice with"
      actions={<><Input aria-label="Search bots" placeholder="Search bots" className="h-8 w-48" value={search} onChange={(e) => setSearch(e.target.value)} /><MoreLink href="/admin/kota/create">Draft with Kota</MoreLink><button type="button" className={PRIMARY_BTN} onClick={create.onClick}>Create Bot</button></>}>
      <Card><Load q={q} rows={6}>{(bots) => {
        const hit = bots.filter((b) => `${b.name} ${who(b)} ${b.call_type ?? ''} ${b.pack_name ?? ''}`.toLowerCase().includes(search.toLowerCase()));
        if (bots.length && !hit.length) return <Empty title="No bots match your search" action={{ label: 'Clear search', onClick: () => setSearch('') }} />;
        return <BotTable bots={hit} onEdit={edit} onAssign={(botId) => assign({ botId })} empty={create} />;
      }}</Load></Card>
      {isNew ? <BotEditor seed={{}} onClose={() => setNew(null)} /> : null}
      {editor}{dialog}
    </Page>
  );
}

/** Buyer personas for one call type, or every call type. */
export function BuyerBotsPage({ slug }: { slug: string | null }) {
  const callType = callTypeBySlug(slug);
  const { assign, dialog } = useAssign();
  return (
    <HatchLearnDashboardShell innerClassName="px-4 sm:px-7">
      <div className="sn-coaching w-full">
        <CoachingHeader title={callType?.label ?? 'Buyer personas'} meta={callType?.info ?? 'Practice with buyers by role and call type, or assign a persona to your team.'} />
        <PersonaStudio
          callType={callType?.id ?? null}
          historyHref="/admin/roleplay/history"
          isAdmin
          onAssignBot={(botId) => assign({ botId })}
        />
      </div>
      {dialog}
    </HatchLearnDashboardShell>
  );
}

export function VariationsPage() {
  const q = useBots();
  const { edit, editor } = useEditor();
  const vary = (b: Bot, n: number) => edit({ draft: { ...inputOf(b), name: `${b.name.slice(0, 100)} (variation ${n + 1})`, privacy_mode: 'private', parent_bot_id: b.id } });
  return (
    <Page title="Variation Builder" meta="Copy a bot and change its difficulty, personality, language, or objections">
      <Card><Load q={q} rows={5}>{(bots) => {
        if (!bots.length) return <Empty icon={Copy} title="Create a bot first" text="Variations start from an existing buyer bot." action={NEW_BOT} />;
        const ids = new Set(bots.map((b) => b.id));
        const roots = bots.filter((b) => !b.parent_bot_id || !ids.has(b.parent_bot_id));
        const family = (id: string): Bot[] => bots.filter((b) => b.parent_bot_id === id).flatMap((b) => [b, ...family(b.id)]);
        const line = (b: Bot, child: boolean) => (
          <Row key={b.id} className={child ? 'bg-[color:var(--admin-rail)] sm:pl-10' : ''}>
            <div className="min-w-0"><Strong>{b.name}</Strong><Sub>{joined(human(b.difficulty), `DISC ${b.persona_config.disc_type}`, b.language.toUpperCase(), plural(b.persona_config.objections.length, 'objection'), plural(b.sessions, 'session'))}</Sub></div>
            <div className="flex items-center gap-2"><Score v={b.avg_score} /><button type="button" className={QUIET_BTN} onClick={() => edit({ bot: b })}>Edit</button><button type="button" className={QUIET_BTN} onClick={() => vary(b, family(b.id).length)}><Copy className="size-3.5" aria-hidden />New variation</button></div>
          </Row>
        );
        return <Rows>{roots.flatMap((b) => [line(b, false), ...family(b.id).map((c) => line(c, true))])}</Rows>;
      }}</Load></Card>
      {editor}
    </Page>
  );
}

export function AdvancedPage() {
  return <Page title="Multi-Party & Screen-Aware" meta="Control the advanced roleplay modes available in this workspace"><Modes /></Page>;
}

export function BotSettingsPage() {
  return <Page title="Buyer Bot Settings" meta="Set the guidelines and modes for every scenario and buyer bot in this workspace"><GuidelinesPanel><Modes /></GuidelinesPanel></Page>;
}

function Modes() {
  const q = useBots();
  const { edit, editor } = useEditor();
  return (
    <>
      <SettingsForm section="roleplay_settings" title="Modes" hint="Turning a mode off removes it from live bots right away.">
        {(v, set) => <>
          <Toggle label="Multi-party roleplays" hint="One bot voices up to four extra stakeholders, each with their own priorities." checked={v.multi_party_enabled} onChange={(multi_party_enabled) => set({ multi_party_enabled })} />
          <Toggle label="Screen-aware roleplays" hint="The bot reacts to the slides or materials you describe for it. It doesn’t see the rep’s live screen." checked={v.screen_aware_enabled} onChange={(screen_aware_enabled) => set({ screen_aware_enabled })} />
        </>}
      </SettingsForm>
      <Card title="Bots using these modes">
        <Load q={q}>{(bots) => {
          const used = bots.filter((b) => b.persona_config.stakeholders.length || b.persona_config.screen_context.trim());
          if (!used.length) return <Empty title="No bots use these modes yet" text="Add stakeholders or shared materials when you edit a bot." action={bots.length ? { label: 'Open bots', href: '/admin/roleplay' } : NEW_BOT} />;
          return <Rows>{used.map((b) => (
            <Row key={b.id}><div className="min-w-0 flex-1"><Strong>{b.name}</Strong><Sub className="line-clamp-2">{joined(b.persona_config.stakeholders.join(', '), b.persona_config.screen_context)}</Sub></div><button type="button" className={QUIET_BTN} onClick={() => edit({ bot: b })}>Edit</button></Row>
          ))}</Rows>;
        }}</Load>
      </Card>
      {editor}
    </>
  );
}

export function PrivacyPage() {
  const q = useBots();
  const { patch, busy, error } = usePatchBot();
  return (
    <Page title="Bot Privacy Controls" meta={PRIVACY_HINT}>
      <SettingsForm section="roleplay_settings" title="Default for new bots">
        {(v, set) => <Field label="Privacy" className="max-w-xs"><Select value={v.default_privacy} onChange={(x) => set({ default_privacy: x as Privacy })} options={PRIVACY} /></Field>}
      </SettingsForm>
      {error}
      <Card title="Per-bot privacy">
        <Load q={q}>{(bots) => bots.length ? <Rows>{bots.map((b) => (
          <Row key={b.id}><div><Strong>{b.name}</Strong><Sub>{b.is_mine ? 'Created by you' : `Only ${b.created_by_name ?? 'the creator'} can change this`}</Sub></div>
            {b.is_mine ? <Select label={`Privacy for ${b.name}`} className="h-8 w-32" disabled={busy} value={b.privacy_mode} options={PRIVACY} onChange={(v) => patch(b.id, { privacy_mode: v as Privacy })} /> : <PrivacyBadge v={b.privacy_mode} />}</Row>
        ))}</Rows> : <Empty icon={BotIcon} title="No buyer bots yet" action={NEW_BOT} />}</Load>
      </Card>
    </Page>
  );
}

export function PacksPage() {
  const q = useBots();
  const { patch, busy, error } = usePatchBot();
  const { assign, dialog } = useAssign();
  const [moving, setMoving] = useState<Bot | null>(null);
  const [name, setName] = useState('');
  const packs = [...new Set((q.data ?? []).map((b) => b.pack_name).filter((x): x is string => Boolean(x)))].sort();
  return (
    <Page title="Practice Packs" meta="Group related bots into packs" actions={<Link href="/admin/roleplay/courses" className={QUIET_BTN}>Courses</Link>}>
      {q.data && !q.data.length ? <Card><Empty icon={Package} title="No practice packs yet" text="Create a bot and give it a pack name." action={NEW_BOT} /></Card>
        : !q.data ? <Card><Load q={q}>{() => null}</Load></Card>
        : [...packs, null].map((pack) => {
          const bots = q.data.filter((b) => b.pack_name === pack);
          if (!bots.length) return null;
          return (
            <Card key={pack ?? ''} title={pack ?? 'Not in a pack'} hint={`${plural(bots.length, 'bot')} · ${plural(bots.reduce((n, b) => n + b.sessions, 0), 'session')}`}>
              <Rows>{bots.map((b) => (
                <Row key={b.id}><div><Strong>{b.name}</Strong><Sub>{joined(human(b.difficulty), b.call_type && (callTypeLabel(b.call_type) ?? human(b.call_type)))}</Sub></div>
                  <div className="flex gap-2"><button type="button" className={QUIET_BTN} onClick={() => { setMoving(b); setName(b.pack_name ?? ''); }}>{pack ? 'Move' : 'Add to pack'}</button><button type="button" className={QUIET_BTN} onClick={() => assign({ botId: b.id })}>Assign</button></div></Row>
              ))}</Rows>
            </Card>
          );
        })}
      {moving ? (
        <Modal title={`Pack for ${moving.name}`} onClose={() => setMoving(null)} busy={busy} onSubmit={() => patch(moving.id, { pack_name: name.trim() || null }, () => setMoving(null))}>
          <Field label="Pack name" hint="Pick an existing pack or type a new one. Leave blank to remove the bot from its pack."><Input list="admin-packs" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></Field>
          <datalist id="admin-packs">{packs.map((x) => <option key={x} value={x} />)}</datalist>
          {error}
        </Modal>
      ) : null}
      {dialog}
    </Page>
  );
}

export function LanguagesPage() {
  const ctx = useAdminContext();
  const prefs = useSettings().data?.roleplay_settings;
  const q = useBots();
  const { patch, busy, error } = usePatchBot();
  const langs = ctx.data?.languages ?? [];
  const enabled = langs.filter((l) => prefs?.enabled_languages.includes(l.id));
  return (
    <Page title="Multilingual Settings" meta="Bots are instructed to hold the whole conversation in their language. Voice and transcription quality can vary outside English.">
      <SettingsForm section="roleplay_settings" title="Workspace languages" valid={(v) => v.enabled_languages.includes(v.default_language) ? null : 'Enable at least one language.'}>
        {(v, set) => <Load q={ctx} rows={2}>{() => <>
          <Checks options={langs} value={v.enabled_languages} onChange={(enabled_languages) => set({ enabled_languages, default_language: enabled_languages.includes(v.default_language) ? v.default_language : enabled_languages[0] ?? v.default_language })} />
          <Field label="Default language" className="max-w-xs"><Select value={v.default_language} onChange={(default_language) => set({ default_language })} options={langs.filter((l) => v.enabled_languages.includes(l.id))} /></Field>
        </>}</Load>}
      </SettingsForm>
      {error}
      <Card title="Language per bot">
        <Load q={q}>{(bots) => bots.length ? <Rows>{bots.map((b) => (
          <Row key={b.id}><Strong>{b.name}</Strong>
            <Select label={`Language for ${b.name}`} className="h-8 w-40" disabled={busy} value={b.language} onChange={(language) => patch(b.id, { language })}
              options={enabled.some((l) => l.id === b.language) ? enabled : [...enabled, { id: b.language, label: labelOf(langs, b.language) }]} /></Row>
        ))}</Rows> : <Empty icon={BotIcon} title="No buyer bots yet" action={NEW_BOT} />}</Load>
      </Card>
    </Page>
  );
}
