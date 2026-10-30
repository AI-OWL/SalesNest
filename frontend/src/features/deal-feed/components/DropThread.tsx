'use client';

import { useRef, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { createReply, getThread, removeDrop, removeReply, type Reply } from '@/features/deal-feed/api';
import { DropCard } from '@/features/deal-feed/components/DropCard';
import { AccountMark } from '@/features/deal-feed/components/Composer';
import { DROP_COLUMN_FRAME, DropSkeletons } from '@/features/deal-feed/components/DropColumn';
import { FlockShell, FlockTopBar } from '@/features/deal-feed/components/FlockFrame';
import { FloorFace } from '@/features/deal-feed/components/FloorFace';
import { LikeButton } from '@/features/deal-feed/components/LikeButton';
import { FloorText } from '@/features/deal-feed/components/FloorText';
import { useMentionAutocomplete } from '@/features/deal-feed/components/MentionAutocomplete';
import { FormatButtons, LiveTextarea, useTextFormatting } from '@/features/deal-feed/components/FormatTools';
import { ReportDialog } from '@/features/deal-feed/components/ReportDialog';
import {
  MAX_REPLY_CHARS,
  MAX_VISUAL_DEPTH,
  buildReplyTree,
  countReplies,
  dropStatusLine,
  flattenReplies,
  floorHandle,
  floorProfileLine,
  formatFloorTime,
  type ReplyTreeNode,
} from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { useAuthStore } from '@/store/authStore';

export function DropThread({ dropId }: { dropId: string }) {
  const role = useAuthRole();
  const router = useRouter();
  const queryClient = useQueryClient();
  const user = useAuthStore((state) => state.user);
  const profile = useAuthStore((state) => state.profile);
  const viewerName =
    (typeof profile?.full_name === 'string' && profile.full_name.trim()) ||
    (typeof user?.user_metadata?.full_name === 'string' && user.user_metadata.full_name.trim()) ||
    '';
  const viewerAvatar = typeof user?.user_metadata?.avatar_url === 'string' ? user.user_metadata.avatar_url : '';
  const thread = useQuery({
    queryKey: ['flock', 'thread', dropId],
    queryFn: () => getThread(dropId),
    enabled: role != null,
  });
  const [text, setText] = useState('');
  const [parentId, setParentId] = useState<string | null>(null);
  const [parentName, setParentName] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const replyRef = useRef<HTMLTextAreaElement>(null);
  const mention = useMentionAutocomplete({ text, setText, textareaRef: replyRef });
  const format = useTextFormatting(replyRef, text, setText);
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
      setError(null);
      void queryClient.invalidateQueries({ queryKey: ['flock', 'thread', dropId] });
      void queryClient.invalidateQueries({ queryKey: ['flock', 'drops'] });
    },
    onError: (err: Error) => setError(err.message),
  });

  const data = thread.data;
  const tree = buildReplyTree(data?.replies ?? []);
  const names = new Map((data?.replies ?? []).map((row) => [row.id, row.author_name]));
  const actions: ReplyActions = {
    canWrite: Boolean(data?.can_write),
    nameOf: (id) => (id ? names.get(id) || null : null),
    onAnswer: (row) => {
      setParentId(row.id);
      setParentName(row.author_name);
      document.getElementById('flock-reply')?.focus();
    },
    onRemove: (row) => removeOne.mutate(row.id),
    onLiked: () => void queryClient.invalidateQueries({ queryKey: ['flock', 'thread', dropId] }),
  };

  return (
    <FlockShell>
      <div className={DROP_COLUMN_FRAME}>
        <FlockTopBar title={flockCopy.thread} />
        {thread.isLoading ? <DropSkeletons count={2} /> : null}
        {thread.isError ? <p className="px-4 py-6 text-[15px] text-[color:var(--t2)]">{flockCopy.loadError}</p> : null}
        {data ? (
          <div className="border-b border-[color:var(--line)]">
            <DropCard
              drop={data.drop}
              variant="row"
              showRooftop={data.cross_dealership}
              onRemove={() => remove.mutate()}
              onReply={() => {
                setParentId(null);
                setParentName(null);
                document.getElementById('flock-reply')?.focus();
              }}
            />
          </div>
        ) : null}
        {data?.can_write ? (
          <form
            className="border-b border-[color:var(--line)] px-4 py-3"
            onSubmit={(event) => {
              event.preventDefault();
              if (!text.trim()) return;
              reply.mutate();
            }}
          >
            {parentName ? (
              <p className="mb-1 pl-[52px] text-[13px] text-[color:var(--t3)]">
                {flockCopy.replyingTo('')}
                <span className="text-[color:var(--blue)]">{floorHandle(parentName)}</span>
                <button
                  type="button"
                  className="ml-2 font-medium text-[color:var(--blue)] hover:underline"
                  onClick={() => {
                    setParentId(null);
                    setParentName(null);
                  }}
                >
                  {flockCopy.replyToDrop}
                </button>
              </p>
            ) : null}
            <div className="flex gap-3">
              <AccountMark name={viewerName} src={viewerAvatar} />
              <div className="min-w-0 flex-1">
                <div className="relative">
                  <LiveTextarea
                    id="flock-reply"
                    ref={replyRef}
                    value={text}
                    onChange={(event) => {
                      setText(event.target.value);
                      mention.syncCaret();
                    }}
                    onSelect={mention.syncCaret}
                    onKeyDown={(event) => {
                      mention.onKeyDown(event);
                      format.onKeyDown(event);
                    }}
                    placeholder={flockCopy.replyPlaceholder}
                    rows={text ? 3 : 1}
                    maxLength={MAX_REPLY_CHARS}
                    className="w-full resize-none bg-transparent py-2 text-[17px] leading-6 text-[color:var(--t1)] outline-none placeholder:text-[color:var(--t3)]"
                  />
                  {mention.panel}
                </div>
                {error ? (
                  <p role="alert" className="mt-1 text-sm text-[color:var(--r)]">
                    {error}
                  </p>
                ) : null}
                <div className="mt-1 flex items-center justify-between gap-3">
                  <div className="-ml-2 flex flex-wrap items-center">
                    <FormatButtons
                      onFormat={format.apply}
                      onEmoji={format.insert}
                      active={format.active}
                      disabled={reply.isPending}
                    />
                  </div>
                  <button
                    type="submit"
                    className="rounded-full bg-[color:var(--blue)] px-5 py-2 text-sm font-semibold text-white shadow-sm transition-colors hover:bg-[color:var(--blue-h)] disabled:opacity-50 disabled:shadow-none"
                    disabled={reply.isPending || !text.trim()}
                  >
                    {reply.isPending ? flockCopy.loading : flockCopy.replyCta}
                  </button>
                </div>
                {text.trim() ? <p className="mt-1 text-xs text-[color:var(--t3)]">{flockCopy.composeReminder}</p> : null}
              </div>
            </div>
          </form>
        ) : null}
        {data && tree.length === 0 ? (
          <p className="px-8 py-12 text-center text-[15px] text-[color:var(--t3)]">{flockCopy.emptyThread}</p>
        ) : null}
        <div className="flex flex-col">
          {tree.map((node) => (
            <ReplyBranch key={node.reply.id} node={node} depth={0} actions={actions} />
          ))}
        </div>
      </div>
    </FlockShell>
  );
}

type ReplyActions = {
  canWrite: boolean;
  nameOf: (id: string | null) => string | null;
  onAnswer: (reply: Reply) => void;
  onRemove: (reply: Reply) => void;
  onLiked: () => void;
};

/** Depth 0 and 1 are drawn as nested levels. Anything deeper is folded behind one link, then listed flat. */
function ReplyBranch({ node, depth, actions }: { node: ReplyTreeNode<Reply>; depth: number; actions: ReplyActions }) {
  const [expanded, setExpanded] = useState(false);
  const nestChildren = depth + 1 < MAX_VISUAL_DEPTH;
  const folded = countReplies(node.children);
  return (
    <div
      className={
        depth === 0
          ? 'border-b border-[color:var(--line)] px-4'
          : 'ml-5 border-l-2 border-[color:var(--line)] pl-4'
      }
    >
      <ReplyBlock reply={node.reply} actions={actions} />
      {nestChildren
        ? node.children.map((child) => <ReplyBranch key={child.reply.id} node={child} depth={depth + 1} actions={actions} />)
        : null}
      {!nestChildren && folded > 0 && !expanded ? (
        <button
          type="button"
          className="mb-3 ml-[52px] text-sm font-medium text-[color:var(--blue)] hover:underline"
          onClick={() => setExpanded(true)}
        >
          {flockCopy.moreReplies(folded)}
        </button>
      ) : null}
      {!nestChildren && expanded
        ? flattenReplies(node.children).map((row) => (
            <ReplyBlock key={row.id} reply={row} actions={actions} answeringName={actions.nameOf(row.parent_comment_id)} />
          ))
        : null}
    </div>
  );
}

function ReplyBlock({
  reply,
  actions,
  answeringName,
}: {
  reply: Reply;
  actions: ReplyActions;
  answeringName?: string | null;
}) {
  const viewerId = useAuthStore((state) => state.user?.id);
  const [reportOpen, setReportOpen] = useState(false);
  if (reply.is_deleted) {
    return <p className="py-3 pl-[52px] text-sm italic text-[color:var(--t3)]">{flockCopy.removedReply}</p>;
  }
  const notice = dropStatusLine(reply.safety_status, flockCopy.pending, flockCopy.rejected);
  const live = reply.safety_status === 'approved';
  const canReport = live && Boolean(viewerId) && viewerId !== reply.author_id;
  return (
    <div className="py-3">
      <FloorFace
        name={reply.author_name}
        userId={reply.author_id ?? ''}
        time={formatFloorTime(reply.created_at)}
        meta={floorProfileLine(reply.author_role, reply.author_xp)}
      />
      {answeringName ? (
        <p className="mt-0.5 pl-[52px] text-[13px] text-[color:var(--t3)]">{flockCopy.replyingInline(floorHandle(answeringName))}</p>
      ) : null}
      <div className="mt-1 pl-[52px] text-[15px] leading-5 text-[color:var(--t1)]">
        <FloorText text={reply.text} mentions={reply.mentions} />
      </div>
      {notice ? <p className="mt-1 pl-[52px] text-sm text-[color:var(--t2)]">{notice}</p> : null}
      <div className="mt-1.5 flex items-center gap-4 pl-[52px] text-[13px]">
        <LikeButton
          likeableType="comment"
          likeableId={reply.id}
          initiallyLiked={reply.liked_by_me}
          initialCount={reply.like_count}
          disabled={!live}
          onSaved={actions.onLiked}
        />
        {actions.canWrite && live ? (
          <button type="button" className="text-sm text-[color:var(--blue)]" onClick={() => actions.onAnswer(reply)}>
            {flockCopy.replyCta}
          </button>
        ) : null}
        {reply.can_delete ? (
          <button
            type="button"
            className="text-sm text-[color:var(--t2)] hover:text-[color:var(--t1)]"
            onClick={() => {
              if (window.confirm(flockCopy.removeReplyConfirm)) actions.onRemove(reply);
            }}
          >
            {flockCopy.removeReply}
          </button>
        ) : null}
        {canReport ? (
          <button type="button" className="text-sm text-[color:var(--t2)] hover:text-[color:var(--t1)]" onClick={() => setReportOpen(true)}>
            {flockCopy.reportAction}
          </button>
        ) : null}
      </div>
      {canReport ? (
        <ReportDialog open={reportOpen} onOpenChange={setReportOpen} targetType="comment" targetId={reply.id} />
      ) : null}
    </div>
  );
}
