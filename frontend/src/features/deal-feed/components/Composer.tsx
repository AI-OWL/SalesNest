'use client';

import { useEffect, useRef, useState } from 'react';
import { ChevronDown, Globe, Image as ImageIcon, Loader2, Sparkles, Trophy, Video, X } from 'lucide-react';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createDrop, shapeDrop, uploadFloorMedia, type Dealer, type EntityTag, type NewsCard } from '@/features/deal-feed/api';
import { DraftChip, EntityTagPicker } from '@/features/deal-feed/components/EntityTagPicker';
import { FloorText } from '@/features/deal-feed/components/FloorText';
import { FormatButtons, ToolButton, useTextFormatting } from '@/features/deal-feed/components/FormatTools';
import { useMentionAutocomplete } from '@/features/deal-feed/components/MentionAutocomplete';
import { NewsEmbed } from '@/features/deal-feed/components/NewsPost';
import {
  MAX_CAPTION_CHARS,
  MAX_DROP_CHARS,
  MAX_DROP_MEDIA,
  MAX_SHAPE_CHARS,
  MAX_VIDEO_SECONDS,
  capAttachments,
  floorInitials,
  overallProgress,
  parseFloorBlocks,
  parseFloorInline,
  pickDefaultDealer,
} from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

const WIN_TAGS = ['none', 'closed_deal', 'tough_save', 'big_save', 'milestone'] as const;
const AUDIENCES = ['floor', 'tracked', 'managers'] as const;
const LAST_DEALER_KEY = 'flock:last-dealer';

type Attachment = {
  id: string;
  file: File;
  kind: 'image' | 'video';
  preview: string;
  /** Whole seconds, read from the file. null while reading, NaN when unreadable. */
  duration: number | null;
  caption: string;
};

function readLastDealer(): string | null {
  try {
    return window.localStorage.getItem(LAST_DEALER_KEY);
  } catch {
    return null;
  }
}

function rememberDealer(id: string) {
  try {
    window.localStorage.setItem(LAST_DEALER_KEY, id);
  } catch {
    // Private mode or storage full: the picker just starts empty next time.
  }
}

function readVideoSeconds(src: string): Promise<number> {
  return new Promise((resolve) => {
    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => resolve(Number.isFinite(probe.duration) ? Math.ceil(probe.duration) : Number.NaN);
    probe.onerror = () => resolve(Number.NaN);
    probe.src = src;
  });
}

export function Composer({
  canWrite,
  dealers,
  needsAssignment,
  onPosted,
  news,
  placeholder,
}: {
  canWrite: boolean;
  dealers: Dealer[];
  needsAssignment: boolean;
  onPosted?: (id: string) => void;
  /** The news item this Drop shares. The server checks it is on the chosen dealer's floor. */
  news?: NewsCard;
  placeholder?: string;
}) {
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const userId = user?.id as string | undefined;
  const profileName =
    (typeof profile?.full_name === 'string' && profile.full_name.trim()) ||
    (typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
    (typeof user?.user_metadata?.name === 'string' && user.user_metadata.name.trim()) ||
    '';
  const avatarSrc = typeof user?.user_metadata?.avatar_url === 'string' ? user.user_metadata.avatar_url : '';
  const photoRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLInputElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const submitting = useRef(false);
  const filesRef = useRef<Attachment[]>([]);
  const [text, setText] = useState('');
  const [winTag, setWinTag] = useState<(typeof WIN_TAGS)[number]>('none');
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number]>('floor');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [progress, setProgress] = useState<Record<string, number>>({});
  const [flagged, setFlagged] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [dealerId, setDealerId] = useState('');
  const [entityTags, setEntityTags] = useState<EntityTag[]>([]);

  const dealerKey = dealers.map((dealer) => dealer.id).join(',');
  useEffect(() => {
    setDealerId((current) =>
      current && dealers.some((dealer) => dealer.id === current) ? current : pickDefaultDealer(dealers, readLastDealer()),
    );
    // dealerKey captures the dealer set; the array identity changes on every feed refetch.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [dealerKey]);

  useEffect(() => {
    filesRef.current = files;
  }, [files]);
  useEffect(() => () => filesRef.current.forEach((item) => URL.revokeObjectURL(item.preview)), []);

  const multiDealer = dealers.length > 1;
  const blocked = needsAssignment || !canWrite || !userId;
  const mention = useMentionAutocomplete({
    text,
    setText: (next) => {
      setText(next);
      setFlagged(null);
    },
    textareaRef: textRef,
    disabled: blocked,
  });
  const format = useTextFormatting(textRef, text, (next) => {
    setText(next);
    setFlagged(null);
  });

  const shape = useMutation({
    mutationFn: () => shapeDrop(text.trim()),
    onSuccess: (result) => {
      setText(result.text);
      setFlagged(result.flagged ? result.reason || flockCopy.flaggedDraft : null);
      setError(null);
    },
    onError: (err: Error) => setError(err.message),
  });

  const mutation = useMutation({
    mutationFn: async () => {
      const target = multiDealer ? dealerId : dealers[0]?.id;
      const media = [];
      for (const item of files) {
        media.push(
          await uploadFloorMedia(item.file, {
            dealershipId: target,
            durationSec: item.kind === 'video' && item.duration != null ? item.duration : undefined,
            caption: item.caption,
            onProgress: (fraction) => setProgress((current) => ({ ...current, [item.id]: fraction })),
          }),
        );
      }
      return createDrop({
        raw_text: text.trim(),
        drop_type: news ? 'lesson' : 'win',
        dealership_id: target,
        win_tag: winTag,
        media,
        tagged_user_ids: [],
        entity_tags: entityTags,
        reply_audience: audience,
        ...(news ? { news_ref: { kind: news.kind, id: news.id } } : {}),
      });
    },
    onSuccess: (drop) => {
      if (multiDealer && dealerId) rememberDealer(dealerId);
      setText('');
      setEntityTags([]);
      setFiles((current) => {
        current.forEach((item) => URL.revokeObjectURL(item.preview));
        return [];
      });
      setFlagged(null);
      setError(null);
      setNotice(null);
      void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] });
      if (news) void queryClient.invalidateQueries({ queryKey: ['flock', 'news'] });
      onPosted?.(drop.id);
    },
    // The draft, attachments, and captions stay put so a dropped connection never costs the writing.
    onError: (err: Error) => setError(err.message),
    onSettled: () => {
      submitting.current = false;
      setProgress({});
    },
  });

  function addFiles(list: FileList | null, kind: 'image' | 'video') {
    const incoming: Attachment[] = Array.from(list ?? []).map((file) => ({
      id: `${file.name}-${file.size}-${file.lastModified}-${Math.random().toString(36).slice(2, 8)}`,
      file,
      kind,
      preview: URL.createObjectURL(file),
      duration: null,
      caption: '',
    }));
    if (!incoming.length) return;
    const { kept, dropped } = capAttachments(files, incoming);
    const keptIds = new Set(kept.map((item) => item.id));
    incoming.filter((item) => !keptIds.has(item.id)).forEach((item) => URL.revokeObjectURL(item.preview));
    setFiles(kept);
    setNotice(dropped ? flockCopy.mediaDropped(dropped) : null);
    setError(null);
    for (const item of incoming) {
      if (item.kind !== 'video' || !keptIds.has(item.id)) continue;
      void readVideoSeconds(item.preview).then((seconds) =>
        setFiles((current) => current.map((entry) => (entry.id === item.id ? { ...entry, duration: seconds } : entry))),
      );
    }
  }

  function removeFile(id: string) {
    setFiles((current) => {
      const gone = current.find((item) => item.id === id);
      if (gone) URL.revokeObjectURL(gone.preview);
      return current.filter((item) => item.id !== id);
    });
    setNotice(null);
  }

  const videoProblem = files.some(
    (item) => item.kind === 'video' && item.duration != null && (Number.isNaN(item.duration) || item.duration > MAX_VIDEO_SECONDS),
  );
  const videoReading = files.some((item) => item.kind === 'video' && item.duration == null);
  const needsDealerPick = multiDealer && !dealerId;
  const trimmed = text.trim();
  const ready = Boolean(
    !blocked &&
      trimmed &&
      text.length <= MAX_DROP_CHARS &&
      !needsDealerPick &&
      !videoProblem &&
      !videoReading &&
      !mutation.isPending,
  );
  const uploadPercent = overallProgress(files.map((item) => progress[item.id] ?? 0));
  const charsLeft = MAX_DROP_CHARS - text.length;

  if (needsAssignment) {
    return (
      <div className="border-b border-[color:var(--line)] px-4 py-4">
        <p className="rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-3 text-sm text-[color:var(--t2)]">
          {flockCopy.notAssigned}
        </p>
      </div>
    );
  }

  return (
    <form
      className="border-b border-[color:var(--line)] px-4 pb-2 pt-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready || submitting.current) return;
        submitting.current = true;
        setError(null);
        mutation.mutate();
      }}
    >
      <div className="flex gap-3">
        <AccountMark name={profileName} src={avatarSrc} />
        <div className="min-w-0 flex-1">
          {multiDealer ? (
            <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <button
                  type="button"
                  disabled={mutation.isPending}
                  className="mb-1 inline-flex max-w-full items-center gap-1 rounded-full border border-[color:var(--bb)] px-3 py-0.5 text-sm font-semibold text-[color:var(--blue)] hover:bg-[color:var(--bt)] disabled:opacity-60"
                >
                  <span className="truncate">{dealers.find((dealer) => dealer.id === dealerId)?.name ?? flockCopy.dealerPick}</span>
                  <ChevronDown className="size-4 shrink-0" aria-hidden />
                </button>
              </DropdownMenuTrigger>
              <DropdownMenuContent className={MENU_CLASS}>
                <DropdownMenuLabel className="px-3 py-2 text-base font-bold text-[color:var(--t1)]">{flockCopy.dealerMenu}</DropdownMenuLabel>
                <DropdownMenuRadioGroup value={dealerId} onValueChange={setDealerId}>
                  {dealers.map((dealer) => (
                    <DropdownMenuRadioItem key={dealer.id} value={dealer.id} className={MENU_ITEM_CLASS}>
                      {dealer.name}
                    </DropdownMenuRadioItem>
                  ))}
                </DropdownMenuRadioGroup>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : dealers[0] ? (
            <p className="mb-1 inline-flex rounded-full border border-[color:var(--sn-teal-border)] bg-[color:var(--sn-teal-soft)] px-3 py-0.5 text-xs font-semibold text-[color:var(--sn-teal)]">
              {dealers[0].name}
            </p>
          ) : null}
          <div className="relative">
            <textarea
              ref={textRef}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                setFlagged(null);
                mention.syncCaret();
              }}
              onSelect={mention.syncCaret}
              onKeyDown={(event) => {
                if (format.onShortcut(event)) return;
                mention.onKeyDown(event);
              }}
              placeholder={placeholder ?? flockCopy.placeholder}
              maxLength={MAX_DROP_CHARS}
              rows={draftRows(text)}
              disabled={blocked}
              className="w-full resize-none bg-transparent py-2 text-xl leading-snug text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] disabled:opacity-60"
            />
            {mention.panel}
          </div>
          {news ? (
            <div className="mb-2">
              <NewsEmbed card={news} linked={false} />
              {news.kind === 'store' && multiDealer ? (
                <p className="mt-1 text-xs text-[color:var(--t3)]">{flockCopy.news.shareStoreHint}</p>
              ) : null}
            </div>
          ) : null}
          {hasFormatting(text) ? (
            <div className="mb-2 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] px-4 py-3">
              <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">{flockCopy.formatPreview}</p>
              <div className="text-[15px] leading-relaxed text-[color:var(--t2)]">
                <FloorText text={text} />
              </div>
            </div>
          ) : null}
          {files.length > 0 ? (
            <ul className="mt-1 flex snap-x gap-3 overflow-x-auto pb-2">
              {files.map((item) => (
                <li key={item.id} className="flex w-48 shrink-0 snap-start flex-col gap-1.5">
                  <div className="relative">
                    {item.kind === 'video' ? (
                      <video src={item.preview} className="h-32 w-full rounded-2xl bg-black object-cover" muted />
                    ) : (
                      // eslint-disable-next-line @next/next/no-img-element -- local blob preview
                      <img src={item.preview} alt="" className="h-32 w-full rounded-2xl object-cover" />
                    )}
                    <button
                      type="button"
                      aria-label={flockCopy.removeAttachment}
                      disabled={mutation.isPending}
                      onClick={() => removeFile(item.id)}
                      className="absolute right-1.5 top-1.5 rounded-full bg-black/60 p-1 text-white disabled:opacity-40"
                    >
                      <X className="size-4" aria-hidden />
                    </button>
                    {mutation.isPending ? (
                      <div
                        className="absolute inset-x-2 bottom-2 h-1 overflow-hidden rounded-full bg-black/40"
                        role="progressbar"
                        aria-valuemin={0}
                        aria-valuemax={100}
                        aria-valuenow={Math.round((progress[item.id] ?? 0) * 100)}
                      >
                        <div
                          className="h-full bg-[color:var(--sn-teal)] transition-[width]"
                          style={{ width: `${Math.round((progress[item.id] ?? 0) * 100)}%` }}
                        />
                      </div>
                    ) : null}
                  </div>
                  {item.kind === 'video' && item.duration != null && Number.isNaN(item.duration) ? (
                    <p className="text-xs text-[color:var(--sn-warning)]">{flockCopy.videoLengthUnknown}</p>
                  ) : null}
                  {item.kind === 'video' && item.duration != null && item.duration > MAX_VIDEO_SECONDS ? (
                    <p className="text-xs text-[color:var(--sn-warning)]">{flockCopy.videoTooLong}</p>
                  ) : null}
                  <input
                    type="text"
                    aria-label={flockCopy.caption}
                    placeholder={flockCopy.captionPlaceholder}
                    maxLength={MAX_CAPTION_CHARS}
                    value={item.caption}
                    disabled={mutation.isPending}
                    onChange={(event) =>
                      setFiles((current) =>
                        current.map((entry) => (entry.id === item.id ? { ...entry, caption: event.target.value } : entry)),
                      )
                    }
                    className="w-full rounded-lg border border-[color:var(--line)] bg-transparent px-2 py-1 text-sm text-[color:var(--t1)] placeholder:text-[color:var(--t3)]"
                  />
                </li>
              ))}
            </ul>
          ) : null}
          {winTag !== 'none' || entityTags.length ? (
            <ul className="mb-2 flex flex-wrap gap-1.5">
              {winTag !== 'none' ? (
                <DraftChip label={flockCopy.winTags[winTag]} tone="blue" disabled={mutation.isPending} onRemove={() => setWinTag('none')} />
              ) : null}
              {entityTags.map((tag) => (
                <DraftChip
                  key={`${tag.entity_type}:${tag.entity_id}`}
                  label={`${flockCopy.entityTypes[tag.entity_type]}: ${tag.entity_id}`}
                  disabled={mutation.isPending}
                  onRemove={() => setEntityTags((current) => current.filter((other) => other !== tag))}
                />
              ))}
            </ul>
          ) : null}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button
                type="button"
                className="-ml-2 inline-flex items-center gap-1.5 rounded-full px-2 py-1 text-sm font-semibold text-[color:var(--blue)] hover:bg-[color:var(--bt)]"
              >
                <Globe className="size-4" aria-hidden />
                {flockCopy.replyAudiencePill[audience]}
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent className={cn(MENU_CLASS, 'w-80')}>
              <DropdownMenuLabel className="px-3 py-2 text-base font-bold text-[color:var(--t1)]">
                {flockCopy.replyAudienceMenu}
              </DropdownMenuLabel>
              <DropdownMenuRadioGroup value={audience} onValueChange={(value) => setAudience(value as (typeof AUDIENCES)[number])}>
                {AUDIENCES.map((id) => (
                  <DropdownMenuRadioItem key={id} value={id} className={cn(MENU_ITEM_CLASS, 'flex-col items-start gap-0.5')}>
                    <span className="text-sm font-semibold text-[color:var(--t1)]">{flockCopy.replyAudiences[id]}</span>
                    <span className="text-xs text-[color:var(--t3)]">{flockCopy.replyAudienceHelp[id]}</span>
                  </DropdownMenuRadioItem>
                ))}
              </DropdownMenuRadioGroup>
            </DropdownMenuContent>
          </DropdownMenu>
          {notice ? <p className="mt-2 text-sm text-[color:var(--t2)]">{notice}</p> : null}
          {needsDealerPick && trimmed ? <p className="mt-2 text-sm text-[color:var(--t2)]">{flockCopy.dealerPickFirst}</p> : null}
          {flagged ? <p className="mt-2 text-sm text-[color:var(--a)]">{flagged}</p> : null}
          {error ? (
            <p role="alert" className="mt-2 text-sm text-[color:var(--r)]">
              {error}
            </p>
          ) : null}
          {blocked ? <p className="mt-2 text-sm text-[color:var(--t2)]">{flockCopy.cannotDrop}</p> : null}
          <div className="mt-2 flex items-center justify-between gap-3 border-t border-[color:var(--line)] pt-2">
            <div className="-ml-2 flex min-w-0 flex-wrap items-center">
              <input
                ref={photoRef}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                multiple
                className="hidden"
                onChange={(event) => {
                  addFiles(event.target.files, 'image');
                  event.target.value = '';
                }}
              />
              <input
                ref={videoRef}
                type="file"
                accept="video/mp4,video/webm,video/quicktime"
                multiple
                className="hidden"
                onChange={(event) => {
                  addFiles(event.target.files, 'video');
                  event.target.value = '';
                }}
              />
              <ToolButton
                label={`${flockCopy.photoButton}. ${flockCopy.mediaLimit(MAX_DROP_MEDIA)}`}
                disabled={blocked || mutation.isPending || files.length >= MAX_DROP_MEDIA}
                onClick={() => photoRef.current?.click()}
              >
                <ImageIcon className="size-[18px]" aria-hidden />
              </ToolButton>
              <ToolButton
                label={`${flockCopy.videoButton}. ${flockCopy.mediaLimit(MAX_DROP_MEDIA)}`}
                disabled={blocked || mutation.isPending || files.length >= MAX_DROP_MEDIA}
                onClick={() => videoRef.current?.click()}
              >
                <Video className="size-[18px]" aria-hidden />
              </ToolButton>
              <ToolDivider />
              <FormatButtons onFormat={format.apply} onEmoji={format.insert} disabled={blocked || mutation.isPending} />
              <ToolDivider />
              <EntityTagPicker tags={entityTags} onChange={setEntityTags} disabled={blocked || mutation.isPending} />
              <DropdownMenu>
                <DropdownMenuTrigger asChild>
                  <ToolButton label={flockCopy.winTagButton} disabled={blocked || mutation.isPending} active={winTag !== 'none'}>
                    <Trophy className="size-[18px]" aria-hidden />
                  </ToolButton>
                </DropdownMenuTrigger>
                <DropdownMenuContent className={MENU_CLASS}>
                  <DropdownMenuLabel className="px-3 py-2 text-base font-bold text-[color:var(--t1)]">{flockCopy.winTagMenu}</DropdownMenuLabel>
                  <DropdownMenuRadioGroup value={winTag} onValueChange={(value) => setWinTag(value as (typeof WIN_TAGS)[number])}>
                    {WIN_TAGS.map((tag) => (
                      <DropdownMenuRadioItem key={tag} value={tag} className={MENU_ITEM_CLASS}>
                        {flockCopy.winTags[tag]}
                      </DropdownMenuRadioItem>
                    ))}
                  </DropdownMenuRadioGroup>
                </DropdownMenuContent>
              </DropdownMenu>
              <ToolButton
                label={text.length > MAX_SHAPE_CHARS ? flockCopy.shapeTooLong : flockCopy.shape}
                disabled={!trimmed || text.length > MAX_SHAPE_CHARS || shape.isPending || mutation.isPending}
                onClick={() => shape.mutate()}
              >
                {shape.isPending ? <Loader2 className="size-[18px] animate-spin" aria-hidden /> : <Sparkles className="size-[18px]" aria-hidden />}
              </ToolButton>
            </div>
            <div className="flex shrink-0 items-center gap-3">
              {text.length > 0 ? <CharRing used={text.length} max={MAX_DROP_CHARS} left={charsLeft} /> : null}
              <button
                type="submit"
                disabled={!ready}
                aria-busy={mutation.isPending}
                className="rounded-full bg-[color:var(--blue)] px-5 py-2 text-[15px] font-bold text-white transition-opacity hover:bg-[color:var(--blue-h)] disabled:opacity-50"
              >
                {mutation.isPending
                  ? files.length
                    ? flockCopy.uploading(uploadPercent)
                    : flockCopy.loading
                  : flockCopy.sendDrop}
              </button>
            </div>
          </div>
          {trimmed ? <p className="mt-1 text-xs text-[color:var(--t3)]">{flockCopy.composeReminder}</p> : null}
        </div>
      </div>
    </form>
  );
}

const MENU_CLASS =
  'w-72 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] p-0 py-1 text-[color:var(--t1)] shadow-xl';
const MENU_ITEM_CLASS =
  'cursor-pointer rounded-none px-3 py-2.5 pl-8 text-[15px] focus:bg-[color:var(--s3)] data-[state=checked]:font-semibold';

function draftRows(text: string): number {
  const lines = text.split('\n').reduce((sum, line) => sum + Math.max(1, Math.ceil(line.length / 60)), 0);
  return Math.min(14, Math.max(2, lines));
}

function hasFormatting(text: string): boolean {
  return (
    parseFloorBlocks(text).some((block) => block.kind === 'ul' || block.kind === 'ol') ||
    parseFloorInline(text).some((piece) => piece.bold || piece.italic)
  );
}

function ToolDivider() {
  return <span className="mx-1 hidden h-5 w-px bg-[color:var(--line)] sm:inline-block" aria-hidden />;
}

/** X-style progress ring; shows the number only near the limit. */
function CharRing({ used, max, left }: { used: number; max: number; left: number }) {
  const size = 22;
  const radius = 9;
  const circumference = 2 * Math.PI * radius;
  const fraction = Math.min(1, used / max);
  const near = left <= 500;
  const color = left <= 0 ? 'var(--r)' : near ? 'var(--a)' : 'var(--blue)';
  return (
    <span className="flex items-center gap-1.5" title={flockCopy.charactersLeft(left)}>
      {near ? <span className="text-xs tabular-nums text-[color:var(--t3)]">{left}</span> : null}
      <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} aria-hidden>
        <circle cx={size / 2} cy={size / 2} r={radius} fill="none" stroke="var(--line2)" strokeWidth={2} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={color}
          strokeWidth={2}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - fraction)}
          transform={`rotate(-90 ${size / 2} ${size / 2})`}
        />
      </svg>
      <span className="sr-only">{flockCopy.charactersLeft(left)}</span>
    </span>
  );
}

function AccountMark({ name, src }: { name: string; src: string }) {
  const [broken, setBroken] = useState(false);
  const letters = floorInitials(name);
  if (src && !broken) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- avatar from the auth provider
      <img
        src={src}
        alt=""
        className="h-11 w-11 shrink-0 rounded-full object-cover"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-sm font-semibold text-[color:var(--t1)]">
      {letters || 'SN'}
    </span>
  );
}
