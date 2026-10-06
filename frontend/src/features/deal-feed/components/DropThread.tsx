'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { addReaction, createReply, getThread, removeDrop, removeReaction, removeReply } from '@/features/deal-feed/api';
import { DropCard } from '@/features/deal-feed/components/DropCard';
import { FlockShell, flockButtonClass } from '@/features/deal-feed/components/FlockFrame';
import { FloorFace } from '@/features/deal-feed/components/FloorFace';
import { dropStatusLine, floorHandle, floorProfileLine, formatFloorTime, groupReplies } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import { useAuthRole } from '@/lib/auth/useAuthRole';

export function DropThread({ dropId }: { dropId: string }) {
  const role = useAuthRole();
  const router = useRouter();
  const queryClient = useQueryClient();
  const thread = useQuery({
    queryKey: ['flock', 'thread', dropId],
    queryFn: () => getThread(dropId),
    enabled: role != null,
  });
  const [text, setText] = useState('');
  const [parentId, setParentId] = useState<string | null>(null);
  const [parentName, setParentName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const reply = useMutation({
    mutationFn: () => createReply(dropId, text.trim(), parentId ?? undefined),
    onSuccess: () => {
      setText('');
      setParentId(null);
      setParentName(null);
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['flock', 'thread', dropId] });
      void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] });
    },
    onError: (err: Error) => setError(err.message),
  });
  const react = useMutation({
    mutationFn: ({ kind, remove }: { kind: string; remove: boolean }) =>
      remove ? removeReaction(dropId, kind) : addReaction(dropId, kind),
    onSuccess: () => void queryClient.invalidateQueries({ queryKey: ['flock', 'thread', dropId] }),
  });
  const remove = useMutation({
    mutationFn: () => removeDrop(dropId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] });
      router.push('/flock');
    },
  });
  const removeOne = useMutation({
    mutationFn: (replyId: string) => removeReply(dropId, replyId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['flock', 'thread', dropId] });
      void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] });
    },
  });

  const data = thread.data;
  const grouped = groupReplies(data?.replies ?? []);

  return (
    <FlockShell>
      <Link href="/flock" className="text-sm text-[color:var(--t2)]">
        {flockCopy.back}
      </Link>
      <h1 className="text-sn-xl font-bold text-[color:var(--t1)]">{flockCopy.thread}</h1>
      {thread.isLoading ? <p className="text-sm text-[color:var(--t2)]">{flockCopy.loading}</p> : null}
      {thread.isError ? <p className="text-sm text-[color:var(--t1)]">{flockCopy.loadError}</p> : null}
      {data ? (
        <DropCard
          drop={data.drop}
          onToggle={(kind) => react.mutate({ kind, remove: data.drop.my_reactions.includes(kind) })}
          onRemove={() => remove.mutate()}
          onReply={() => {
            setParentId(null);
            setParentName(null);
            document.getElementById('flock-reply')?.focus();
          }}
        />
      ) : null}
      {data && grouped.roots.length === 0 ? <p className="text-sm text-[color:var(--t2)]">{flockCopy.emptyThread}</p> : null}
      <div className="flex flex-col">
        {grouped.roots.map((root) => (
          <div key={root.id} className="border-l border-[color:var(--line)] pl-4">
            <ReplyBlock
              reply={root}
              onAnswer={() => {
                setParentId(root.id);
                setParentName(root.author_name);
                document.getElementById('flock-reply')?.focus();
              }}
              onRemove={() => removeOne.mutate(root.id)}
            />
            {(grouped.children.get(root.id) ?? []).map((child) => (
              <div key={child.id} className="ml-6 border-l border-[color:var(--line)] pl-4">
                <ReplyBlock reply={child} onRemove={() => removeOne.mutate(child.id)} />
              </div>
            ))}
          </div>
        ))}
      </div>
      {data?.can_write ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (!text.trim()) return;
            reply.mutate();
          }}
        >
          {parentName ? (
            <p className="text-sm text-[color:var(--t2)]">
              {flockCopy.replyingTo(floorHandle(parentName))}
              <button
                type="button"
                className="ml-2 text-[color:var(--blue)]"
                onClick={() => {
                  setParentId(null);
                  setParentName(null);
                }}
              >
                {flockCopy.replyToDrop}
              </button>
            </p>
          ) : null}
          <textarea
            id="flock-reply"
            value={text}
            onChange={(event) => setText(event.target.value)}
            placeholder={flockCopy.replyPlaceholder}
            rows={3}
            maxLength={1000}
            className="w-full rounded-lg border border-[color:var(--line)] bg-[color:var(--bg)] px-3 py-2 text-base"
          />
          <p className="text-sm text-[color:var(--t2)]">{flockCopy.composeReminder}</p>
          {error ? <p className="text-sm">{error}</p> : null}
          <button type="submit" className={flockButtonClass()} disabled={reply.isPending}>
            {flockCopy.replyCta}
          </button>
        </form>
      ) : null}
    </FlockShell>
  );
}

function ReplyBlock({
  reply,
  onAnswer,
  onRemove,
}: {
  reply: {
    id: string;
    author_id: string;
    author_name: string;
    author_role?: string;
    author_xp?: number;
    text: string;
    safety_status: string;
    can_delete: boolean;
    created_at: string;
  };
  onAnswer?: () => void;
  onRemove?: () => void;
}) {
  const notice = dropStatusLine(reply.safety_status, flockCopy.pending, flockCopy.rejected);
  return (
    <div className="py-3">
      <FloorFace
        name={reply.author_name}
        userId={reply.author_id}
        time={formatFloorTime(reply.created_at)}
        meta={floorProfileLine(reply.author_role, reply.author_xp)}
      />
      <p className="mt-2 whitespace-pre-wrap pl-14 text-base leading-relaxed text-[color:var(--t1)]">{reply.text}</p>
      {notice ? <p className="mt-1 pl-14 text-sm text-[color:var(--t2)]">{notice}</p> : null}
      <div className="mt-2 flex gap-4 pl-14">
        {onAnswer ? (
          <button type="button" className="text-sm text-[color:var(--blue)]" onClick={onAnswer}>
            {flockCopy.replyCta}
          </button>
        ) : null}
        {reply.can_delete && onRemove ? (
          <button
            type="button"
            className="text-sm text-[color:var(--t2)] hover:text-[color:var(--t1)]"
            onClick={() => {
              if (window.confirm(flockCopy.removeReplyConfirm)) onRemove();
            }}
          >
            {flockCopy.removeReply}
          </button>
        ) : null}
      </div>
    </div>
  );
}
