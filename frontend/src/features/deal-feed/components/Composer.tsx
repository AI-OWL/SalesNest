'use client';

import { useRef, useState } from 'react';
import { Globe, Image as ImageIcon, Smile, Sparkles, Video } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createDrop, shapeDrop, uploadFloorMedia } from '@/features/deal-feed/api';
import { floorInitials } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import { useAuthStore } from '@/store/authStore';
import { cn } from '@/lib/utils';

const EMOJIS = ['🔥', '🙌', '🤝', '💪', '🚗', '✅', '👏', '💬'];
const WIN_TAGS = ['none', 'closed_deal', 'tough_save', 'big_save', 'milestone'] as const;
const AUDIENCES = ['floor', 'tracked', 'managers'] as const;

type Attachment = {
  file: File;
  kind: 'image' | 'video';
  preview: string;
  duration: string;
};

export function Composer({
  canWrite,
  writingOn,
  onPosted,
}: {
  canWrite: boolean;
  writingOn?: string | null;
  onPosted?: (id: string) => void;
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
  const [text, setText] = useState('');
  const [winTag, setWinTag] = useState<(typeof WIN_TAGS)[number]>('none');
  const [audience, setAudience] = useState<(typeof AUDIENCES)[number]>('floor');
  const [audienceOpen, setAudienceOpen] = useState(false);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [emojisOpen, setEmojisOpen] = useState(false);
  const [flagged, setFlagged] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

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
      const media = [];
      for (const item of files) {
        const seconds = item.kind === 'video' ? Number(item.duration) : undefined;
        media.push(await uploadFloorMedia(item.file, seconds));
      }
      return createDrop({
        raw_text: text.trim(),
        drop_type: 'win',
        win_tag: winTag,
        media,
        tagged_user_ids: [],
        reply_audience: audience,
      });
    },
    onSuccess: (drop) => {
      setText('');
      setFiles((current) => {
        current.forEach((item) => URL.revokeObjectURL(item.preview));
        return [];
      });
      setFlagged(null);
      setError(null);
      setEmojisOpen(false);
      void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] });
      onPosted?.(drop.id);
    },
    onError: (err: Error) => setError(err.message),
  });

  function addFiles(list: FileList | null, kind: 'image' | 'video') {
    const next = Array.from(list ?? []);
    if (!next.length) return;
    setFiles((current) => {
      current.forEach((item) => URL.revokeObjectURL(item.preview));
      if (kind === 'video') {
        const file = next[0];
        return [{ file, kind, preview: URL.createObjectURL(file), duration: '' }];
      }
      return next.slice(0, 4).map((file) => ({
        file,
        kind,
        preview: URL.createObjectURL(file),
        duration: '',
      }));
    });
    setError(null);
  }

  const video = files.find((item) => item.kind === 'video');
  const ready = Boolean(canWrite && userId && text.trim() && !mutation.isPending && !(video && !video.duration));

  return (
    <form
      className="border-b border-[color:var(--line)] py-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!ready) return;
        mutation.mutate();
      }}
    >
      <div className="flex gap-3">
        <AccountMark name={profileName} src={avatarSrc} />
        <div className="min-w-0 flex-1">
        {writingOn ? <p className="mb-1 text-sm text-[color:var(--t2)]">{flockCopy.onFloor(writingOn)}</p> : null}
        <textarea
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setFlagged(null);
          }}
          placeholder={flockCopy.placeholder}
          maxLength={2000}
          rows={2}
          disabled={!canWrite || !userId}
          className="w-full resize-none bg-transparent text-xl leading-snug text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)] disabled:opacity-60"
        />
        {files.length > 0 ? (
          <div className="mt-2 flex gap-2 overflow-x-auto">
            {files.map((item) =>
              item.kind === 'video' ? (
                <video key={item.preview} src={item.preview} className="h-36 rounded-2xl bg-black" muted />
              ) : (
                <img key={item.preview} src={item.preview} alt="" className="h-36 rounded-2xl object-cover" />
              ),
            )}
          </div>
        ) : null}
        {video ? (
          <label className="mt-2 block text-sm text-[color:var(--t2)]">
            {flockCopy.duration}
            <input
              type="number"
              min={1}
              max={90}
              required
              value={video.duration}
              onChange={(event) =>
                setFiles((current) =>
                  current.map((item) => (item.kind === 'video' ? { ...item, duration: event.target.value } : item)),
                )
              }
              className="ml-2 w-24 rounded-lg border border-[color:var(--line)] bg-transparent px-2 py-1"
            />
          </label>
        ) : null}
        {flagged ? <p className="mt-2 text-sm text-[color:var(--a,#d97706)]">{flagged}</p> : null}
        {error ? <p className="mt-2 text-sm text-[color:var(--t1)]">{error}</p> : null}
        <div className="relative mt-2">
          <button
            type="button"
            className="inline-flex items-center gap-1.5 text-sm font-semibold text-[color:var(--blue)]"
            aria-expanded={audienceOpen}
            aria-haspopup="menu"
            onClick={() => setAudienceOpen((open) => !open)}
          >
            <Globe className="size-4" aria-hidden />
            {flockCopy.replyAudiences[audience]}
          </button>
          {audienceOpen ? (
            <div
              role="menu"
              className="absolute left-0 z-20 mt-2 w-[min(100%,20rem)] overflow-hidden rounded-2xl border border-[color:var(--line)] bg-[color:var(--s2)] shadow-lg"
            >
              {AUDIENCES.map((id) => (
                <button
                  key={id}
                  type="button"
                  role="menuitemradio"
                  aria-checked={audience === id}
                  className="flex w-full flex-col items-start gap-0.5 px-4 py-3 text-left hover:bg-[color:var(--s3)]"
                  onClick={() => {
                    setAudience(id);
                    setAudienceOpen(false);
                  }}
                >
                  <span className="text-sm font-semibold text-[color:var(--t1)]">{flockCopy.replyAudiences[id]}</span>
                  <span className="text-sm text-[color:var(--t2)]">{flockCopy.replyAudienceHelp[id]}</span>
                </button>
              ))}
            </div>
          ) : null}
        </div>
        {!canWrite || !userId ? <p className="mt-2 text-sm text-[color:var(--t2)]">{flockCopy.cannotDrop}</p> : null}
        <div className="mt-3 flex items-center justify-between gap-3 border-t border-[color:var(--line)] pt-2">
          <div className="flex items-center gap-1">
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
              className="hidden"
              onChange={(event) => {
                addFiles(event.target.files, 'video');
                event.target.value = '';
              }}
            />
            <button type="button" className="rounded-full p-2 text-[color:var(--blue)]" aria-label={flockCopy.photoButton} onClick={() => photoRef.current?.click()}>
              <ImageIcon className="size-5" />
            </button>
            <button type="button" className="rounded-full p-2 text-[color:var(--blue)]" aria-label={flockCopy.videoButton} onClick={() => videoRef.current?.click()}>
              <Video className="size-5" />
            </button>
            <button
              type="button"
              className="rounded-full p-2 text-[color:var(--blue)]"
              aria-label={flockCopy.emoji}
              onClick={() => setEmojisOpen((open) => !open)}
            >
              <Smile className="size-5" />
            </button>
            <button
              type="button"
              className="inline-flex items-center gap-1 rounded-full px-2 py-2 text-sm text-[color:var(--blue)] disabled:opacity-40"
              disabled={!text.trim() || shape.isPending}
              onClick={() => shape.mutate()}
            >
              <Sparkles className="size-4" aria-hidden />
              {shape.isPending ? flockCopy.shaping : flockCopy.shape}
            </button>
            <select
              aria-label={flockCopy.auditColumns.reason}
              value={winTag}
              onChange={(event) => setWinTag(event.target.value as (typeof WIN_TAGS)[number])}
              className="rounded-full bg-transparent px-2 py-1 text-sm text-[color:var(--t2)]"
            >
              {WIN_TAGS.map((tag) => (
                <option key={tag} value={tag}>
                  {flockCopy.winTags[tag]}
                </option>
              ))}
            </select>
          </div>
          <button
            type="submit"
            disabled={!ready}
            className="rounded-full bg-[color:var(--blue)] px-5 py-2 text-sm font-bold text-white disabled:opacity-40"
          >
            {mutation.isPending ? flockCopy.loading : flockCopy.sendDrop}
          </button>
        </div>
        {emojisOpen ? (
          <div className="mt-2 flex flex-wrap gap-1">
            {EMOJIS.map((emoji) => (
              <button
                key={emoji}
                type="button"
                className={cn('rounded-lg px-2 py-1 text-lg hover:bg-[color:var(--s3)]')}
                onClick={() => setText((current) => `${current}${emoji}`)}
              >
                {emoji}
              </button>
            ))}
          </div>
        ) : null}
        <p className="mt-2 text-sm text-[color:var(--t2)]">{flockCopy.composeReminder}</p>
        </div>
      </div>
    </form>
  );
}

function AccountMark({ name, src }: { name: string; src: string }) {
  const [broken, setBroken] = useState(false);
  const letters = floorInitials(name);
  if (src && !broken) {
    return (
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
