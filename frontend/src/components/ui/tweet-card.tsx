"use client";

import { cn } from "@/lib/utils";
import * as React from "react";
import Image from "next/image";
import Link from "next/link";
import { motion } from "framer-motion";
import { InlineNavLink } from "@/components/ui/inline-nav-link";

const TAG_PILL =
  "inline-flex items-center rounded-md border border-[color:var(--line2)] bg-[color:var(--s3)] px-2 py-0.5 text-[12px] font-medium text-[color:var(--t2)]";

export const ACTION_TONES = {
  blue: { hover: "hover:text-[color:var(--blue)]", circle: "group-hover/action:bg-[color:var(--bt)]", active: "text-[color:var(--blue)]" },
  green: { hover: "hover:text-emerald-500", circle: "group-hover/action:bg-emerald-500/10", active: "text-emerald-500" },
  pink: { hover: "hover:text-pink-500", circle: "group-hover/action:bg-pink-500/10", active: "text-pink-500" },
  orange: { hover: "hover:text-orange-500", circle: "group-hover/action:bg-orange-500/10", active: "text-orange-500" },
  amber: { hover: "hover:text-amber-500", circle: "group-hover/action:bg-amber-500/10", active: "text-amber-500" },
} as const;

export type ActionTone = keyof typeof ACTION_TONES;

const NEXT_IMAGE_HOSTS = new Set([
  "avatars.slack-edge.com",
  "lh3.googleusercontent.com",
  "images.unsplash.com",
  "plus.unsplash.com",
]);

const Icons = {
  Reply: (p: React.SVGProps<SVGSVGElement>) => (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" {...p}>
      <g>
        <path d="M1.751 10c0-4.42 3.584-8 8.005-8h4.366c4.49 0 8.129 3.64 8.129 8.13 0 2.96-1.607 5.68-4.196 7.11l-8.054 4.46v-3.69h-.067c-4.49.1-8.183-3.51-8.183-8.01zm8.005-6c-3.317 0-6.005 2.69-6.005 6 0 3.37 2.77 6.08 6.138 6.01l.351-.01h1.761v2.3l5.087-2.81c1.951-1.08 3.163-3.13 3.163-5.36 0-3.39-2.744-6.13-6.129-6.13H9.756z"></path>
      </g>
    </svg>
  ),
  Retweet: (p: React.SVGProps<SVGSVGElement>) => (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" {...p}>
      <g>
        <path d="M4.5 3.88l4.432 4.14-1.364 1.46L5.5 7.55V16c0 1.1.896 2 2 2H13v2H7.5c-2.209 0-4-1.79-4-4V7.55L1.432 9.48.068 8.02 4.5 3.88zM16.5 6H11V4h5.5c2.209 0 4 1.79 4 4v8.45l2.068-1.93 1.364 1.46-4.432 4.14-4.432-4.14 1.364-1.46 2.068 1.93V8c0-1.1-.896-2-2-2z"></path>
      </g>
    </svg>
  ),
  Like: ({
    filled,
    ...p
  }: React.SVGProps<SVGSVGElement> & { filled?: boolean }) => (
    <svg
      viewBox="0 0 24 24"
      aria-hidden="true"
      fill="currentColor"
      {...p}
    >
      <g>
        {filled ? (
          <path d="M20.884 13.19c-1.351 2.48-4.001 5.12-8.379 7.67l-.503.3-.504-.3c-4.379-2.55-7.029-5.19-8.382-7.67-1.36-2.5-1.41-4.86-.514-6.67.887-1.79 2.647-2.91 4.601-3.01 1.651-.09 3.368.5 4.798 2.01 1.429-1.51 3.147-2.1 4.796-2.01 1.954.1 3.714 1.22 4.601 3.01.896 1.81.846 4.17-.514 6.67z"></path>
        ) : (
          <path
            d="M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09-.806-1.09C9.984 6.01 8.526 5.44 7.304 5.5c-1.243.07-2.349.78-2.91 1.91-.928 1.88-.872 4.01.46 6.47 1.256 2.3 3.746 4.7 7.946 7.11 4.199-2.41 6.69-4.81 7.946-7.11 1.332-2.46 1.388-4.59.46-6.47-.56-1.13-1.667-1.84-2.908-1.91zM2.529 6.55c.986-1.98 2.89-3.3 5.088-3.41 2.046-.11 3.992.83 5.432 2.45 1.44-1.62 3.385-2.56 5.431-2.45 2.199.11 4.103 1.43 5.089 3.41 1.526 3.07 1.289 6.29-.462 9.5-1.66 3.04-4.66 5.92-9.456 8.58l-1.002.56-1.002-.56c-4.796-2.66-7.796-5.54-9.457-8.58-1.75-3.21-1.987-6.43-.46-9.5z"
          ></path>
        )}
      </g>
    </svg>
  ),
  Share: (p: React.SVGProps<SVGSVGElement>) => (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" {...p}>
      <g>
        <path d="M12 2.59l5.7 5.7-1.41 1.42L13 6.41V16h-2V6.41l-3.3 3.3-1.41-1.42L12 2.59zM21 15l-.02 3.51c0 1.38-1.12 2.49-2.5 2.49H5.5C4.11 21 3 19.88 3 18.5V15h2v3.5c0 .28.22.5.5.5h12.98c.28 0 .5-.22.5-.5L19 15h2z"></path>
      </g>
    </svg>
  ),
  Verified: (p: React.SVGProps<SVGSVGElement>) => (
    <svg
      viewBox="0 0 24 24"
      aria-label="Verified account"
      fill="currentColor"
      {...p}
    >
      <g>
        <path d="M22.5 12.5c0-1.58-.875-2.95-2.148-3.6.154-.435.238-.905.238-1.4 0-2.21-1.71-3.998-3.818-3.998-.47 0-.92.084-1.336.25C14.818 2.415 13.51 1.5 12 1.5s-2.816.917-3.437 2.25c-.415-.165-.866-.25-1.336-.25-2.11 0-3.818 1.79-3.818 4 0 .495.083.965.238 1.4-1.272.65-2.147 2.02-2.147 3.6 0 1.435.716 2.69 1.77 3.46-.146.445-.224.915-.224 1.39 0 2.21 1.71 4 3.818 4 .47 0 .92-.086 1.336-.252.62 1.335 1.926 2.25 3.437 2.25 1.512 0 2.818-.915 3.437-2.25.415.166.865.252 1.336.252 2.108 0 3.818-1.79 3.818-4 0-.475-.078-.944-.224-1.39 1.054-.77 1.77-2.025 1.77-3.46zM11.248 16.7l-3.5-3.5 1.414-1.416 2.066 2.067 4.908-5.397 1.465 1.33-6.353 6.917z"></path>
      </g>
    </svg>
  ),
  Dots: (p: React.SVGProps<SVGSVGElement>) => (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" {...p}>
      <g>
        <path d="M3 12c0-1.1.9-2 2-2s2 .9 2 2-.9 2-2 2-2-.9-2-2zm9 2c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2zm7 0c1.1 0 2-.9 2-2s-.9-2-2-2-2 .9-2 2 .9 2 2 2z"></path>
      </g>
    </svg>
  ),
  Chart: (p: React.SVGProps<SVGSVGElement>) => (
    <svg viewBox="0 0 24 24" aria-hidden="true" fill="currentColor" {...p}>
      <g>
        <path d="M8.75 21V3h2v18h-2zM18 21V8.5h2V21h-2zM4 21l.004-10h2L6 21H4zm9.248 0v-7h2v7h-2z"></path>
      </g>
    </svg>
  ),
};

export interface TweetAuthor {
  name: string;
  handle: string;
  avatarSrc?: string;
  isVerified?: boolean;
  userId?: string;
  role?: string;
  exp?: number;
}

export interface TweetStats {
  replies: number;
  retweets: number;
  likes: number;
  views: string;
}

export type TweetTag = string | { label: string; href: string };

export interface TweetProps {
  author: TweetAuthor;
  content: React.ReactNode;
  timestamp: string;
  stats: TweetStats;
  mediaUrl?: string;
  media?: React.ReactNode;
  tags?: TweetTag[];
  className?: string;
  contentHref?: string;
  liked?: boolean;
  retweeted?: boolean;
  actionsDisabled?: boolean;
  shareLabel?: string;
  onReply?: (e: React.MouseEvent) => void;
  onLike?: (e: React.MouseEvent) => void;
  onRetweet?: (e: React.MouseEvent) => void;
  onShare?: (e: React.MouseEvent) => void;
  onMore?: (e: React.MouseEvent) => void;
  /** Rendered in place of the "more" button, e.g. a dropdown menu with its own trigger. */
  moreMenu?: React.ReactNode;
  footer?: React.ReactNode;
  headerBadge?: React.ReactNode;
  /** Extra action buttons placed after Like in the action row. */
  extraActions?: React.ReactNode;
  /** Buttons grouped with Share at the end of the action row, e.g. a bookmark. */
  trailingActions?: React.ReactNode;
}

export default function TweetCard({
  author,
  content,
  timestamp,
  stats,
  mediaUrl,
  media,
  tags,
  className,
  contentHref,
  liked,
  retweeted,
  actionsDisabled,
  shareLabel,
  onReply,
  onLike,
  onRetweet,
  onShare,
  onMore,
  moreMenu,
  footer,
  headerBadge,
  extraActions,
  trailingActions,
}: TweetProps) {
  const likeControlled = typeof onLike === "function";
  const retweetControlled = typeof onRetweet === "function";
  const [localLiked, setLocalLiked] = React.useState(false);
  const [localRetweeted, setLocalRetweeted] = React.useState(false);
  const [likeCount, setLikeCount] = React.useState(stats.likes);
  const [retweetCount, setRetweetCount] = React.useState(stats.retweets);
  const isLiked = likeControlled ? Boolean(liked) : localLiked;
  const isRetweeted = retweetControlled ? Boolean(retweeted) : localRetweeted;
  const shownLikes = likeControlled ? stats.likes : likeCount;
  const shownRetweets = retweetControlled ? stats.retweets : retweetCount;

  const handleLike = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (actionsDisabled) return;
    if (onLike) {
      onLike(e);
      return;
    }
    setLocalLiked(!isLiked);
    setLikeCount((prev) => (isLiked ? prev - 1 : prev + 1));
  };

  const handleRetweet = (e: React.MouseEvent) => {
    e.stopPropagation();
    e.preventDefault();
    if (actionsDisabled) return;
    if (onRetweet) {
      onRetweet(e);
      return;
    }
    setLocalRetweeted(!isRetweeted);
    setRetweetCount((prev) => (isRetweeted ? prev - 1 : prev + 1));
  };

  const body = (
    <>
      {content}
      {tags?.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {tags.map((tag) =>
            typeof tag === "string" ? (
              <span key={tag} className={TAG_PILL}>
                {/^[a-z0-9_]+$/i.test(tag) ? `#${tag}` : tag}
              </span>
            ) : (
              <InlineNavLink key={tag.href} href={tag.href} className={cn(TAG_PILL, "hover:border-[color:var(--bb)] hover:text-[color:var(--blue)] hover:no-underline")}>
                {tag.label}
              </InlineNavLink>
            ),
          )}
        </div>
      ) : null}
    </>
  );

  return (
    <article
      className={cn(
        "group relative w-full rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] px-4 py-3 text-[color:var(--t1)]",
        className
      )}
    >
      <div className="flex gap-3">
        <div className="flex-shrink-0">
          <AuthorAvatar author={author} />
        </div>

        <div className="min-w-0 flex-1">
          <Header author={author} timestamp={timestamp} onMore={onMore} moreMenu={moreMenu} badge={headerBadge} />

          <div className="mt-1 whitespace-pre-wrap break-words text-[15px] leading-5 text-[color:var(--t1)]">
            {contentHref ? (
              <Link href={contentHref} className="block">
                {body}
              </Link>
            ) : (
              body
            )}
          </div>

          {media ? <div className="mt-3 flex flex-col gap-3">{media}</div> : null}

          {mediaUrl ? (
            <div className="relative mt-3 overflow-hidden rounded-2xl border border-[color:var(--line)]">
              {/* eslint-disable-next-line @next/next/no-img-element -- signed media URL */}
              <img src={mediaUrl} alt="" className="h-auto w-full object-cover" />
            </div>
          ) : null}

          <div className="-ml-2 mt-1.5 flex items-center justify-between gap-1 text-[color:var(--t3)]">
            <div className="flex min-w-0 max-w-[460px] flex-1 items-center justify-between gap-1 pr-2">
              <ActionButton
                icon={<Icons.Reply className="w-[18px]" />}
                count={stats.replies}
                tone="blue"
                label="Reply"
                onClick={onReply ? (e) => { e.stopPropagation(); onReply(e); } : undefined}
                disabled={actionsDisabled && !onReply}
              />
              {onRetweet || !likeControlled ? (
                <ActionButton
                  icon={<Icons.Retweet className="w-[18px]" />}
                  count={shownRetweets}
                  active={isRetweeted}
                  tone="green"
                  label="Repost"
                  onClick={handleRetweet}
                  disabled={actionsDisabled}
                />
              ) : null}
              <ActionButton
                icon={
                  <motion.span
                    className="flex"
                    animate={{ scale: isLiked ? [1, 1.25, 1] : 1 }}
                    transition={{ duration: 0.3 }}
                  >
                    <Icons.Like filled={isLiked} className="w-[18px]" />
                  </motion.span>
                }
                count={shownLikes}
                active={isLiked}
                tone="pink"
                label="Like"
                onClick={handleLike}
                disabled={actionsDisabled}
              />
              {extraActions}
              {stats.views ? (
                <ActionButton icon={<Icons.Chart className="w-[18px]" />} text={stats.views} tone="blue" label="Views" />
              ) : null}
            </div>
            <div className="flex shrink-0 items-center">
              {trailingActions}
              <ActionButton
                icon={<Icons.Share className="w-[18px]" />}
                text={shareLabel}
                tone="blue"
                label="Share"
                onClick={(e) => {
                  e.stopPropagation();
                  onShare?.(e);
                }}
              />
            </div>
          </div>
          {footer}
        </div>
      </div>
    </article>
  );
}

function AuthorAvatar({ author }: { author: TweetAuthor }) {
  const face = (
    <div className="relative aspect-square h-10 w-10 overflow-hidden rounded-full transition-opacity hover:opacity-90">
      <AvatarImage src={author.avatarSrc} name={author.name} />
    </div>
  );
  if (!author.userId) return face;
  return (
    <Link href={`/flock/profile/${author.userId}`} aria-label={author.name}>
      {face}
    </Link>
  );
}

function AvatarImage({ src, name }: { src?: string; name: string }) {
  const [broken, setBroken] = React.useState(false);
  if (!src || broken) {
    return (
      <span className={cn("flex h-full w-full items-center justify-center text-[13px] font-semibold tracking-wide", avatarTone(name))}>
        {initials(name)}
      </span>
    );
  }
  if (canUseNextImage(src)) {
    return (
      <Image
        src={src}
        alt={name}
        fill
        sizes="40px"
        className="object-cover"
        onError={() => setBroken(true)}
      />
    );
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element -- avatar from the auth provider or storage
    <img
      src={src}
      alt={name}
      className="h-full w-full object-cover"
      onError={() => setBroken(true)}
    />
  );
}

function canUseNextImage(src: string): boolean {
  if (src.startsWith("/")) return true;
  try {
    return NEXT_IMAGE_HOSTS.has(new URL(src).hostname);
  } catch {
    return false;
  }
}

const Header = ({
  author,
  timestamp,
  onMore,
  moreMenu,
  badge,
}: {
  author: TweetAuthor;
  timestamp: string;
  onMore?: (e: React.MouseEvent) => void;
  moreMenu?: React.ReactNode;
  badge?: React.ReactNode;
}) => {
  const name = <span className="truncate font-semibold text-[color:var(--t1)] hover:underline">{author.name}</span>;
  return (
    <div className="flex items-start justify-between gap-2">
      <div className="min-w-0 flex-1">
        <div className="flex min-w-0 items-center gap-1 text-[15px] leading-5">
          {author.userId ? (
            <Link href={`/flock/profile/${author.userId}`} className="flex min-w-0 shrink">
              {name}
            </Link>
          ) : (
            name
          )}
          {author.isVerified ? (
            <span className="shrink-0 text-[color:var(--blue)]">
              <Icons.Verified className="w-[18px]" />
            </span>
          ) : null}
          <span className="min-w-0 shrink truncate text-[color:var(--t3)]">@{author.handle}</span>
          {timestamp ? (
            <>
              <span className="shrink-0 text-[color:var(--t3)]" aria-hidden>
                ·
              </span>
              <span className="shrink-0 whitespace-nowrap text-[color:var(--t3)] hover:underline">{timestamp}</span>
            </>
          ) : null}
          {badge ? <span className="ml-1 hidden shrink-0 sm:inline-flex">{badge}</span> : null}
        </div>
        <p className="text-[13px] leading-4 text-[color:var(--t3)]">{profileLine(author.role, author.exp)}</p>
      </div>
      {moreMenu ? (
        moreMenu
      ) : onMore ? (
        <button
          type="button"
          className="text-[color:var(--t3)] hover:text-[color:var(--blue)]"
          onClick={(e) => {
            e.stopPropagation();
            onMore(e);
          }}
          aria-label="More"
        >
          <Icons.Dots className="h-5 w-5" />
        </button>
      ) : null}
    </div>
  );
};

interface ActionButtonProps {
  icon: React.ReactNode;
  count?: number;
  /** Shown instead of the count, e.g. "Link copied". */
  text?: string;
  /** Accessible name; the row is icon-only. */
  label: string;
  active?: boolean;
  tone: ActionTone;
  onClick?: (e: React.MouseEvent) => void;
  disabled?: boolean;
  /** Not clickable for this viewer, but still shown at full strength (e.g. marks on your own post). */
  locked?: boolean;
  title?: string;
}

/** X-style action: icon in a circle that tints on hover, with the count beside it. */
export function ActionButton({ icon, count, text, label, active, tone, onClick, disabled, locked, title }: ActionButtonProps) {
  const colors = ACTION_TONES[tone];
  const shown = text ?? (count && count > 0 ? formatCount(count) : "");
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled || locked}
      aria-label={label}
      aria-pressed={active}
      title={title ?? label}
      className={cn(
        "group/action relative z-10 flex min-w-0 items-center text-[13px] transition-colors",
        locked ? "cursor-default" : cn("disabled:cursor-not-allowed disabled:opacity-40", colors.hover),
        active && colors.active
      )}
    >
      <span
        className={cn(
          "flex size-[34px] shrink-0 items-center justify-center rounded-full transition-colors group-active/action:scale-90",
          !locked && colors.circle
        )}
      >
        {icon}
      </span>
      {shown ? <span className="-ml-0.5 pr-1 tabular-nums">{shown}</span> : null}
    </button>
  );
}

function profileLine(role?: string, exp?: number): string {
  const title = (role || "").trim() || "Sales rep";
  const xp = typeof exp === "number" && Number.isFinite(exp) ? Math.max(0, Math.floor(exp)) : 0;
  return `${title} · ${xp.toLocaleString("en-US")} XP`;
}

const AVATAR_TONES = [
  "bg-sky-100 text-sky-800 dark:bg-sky-400/15 dark:text-sky-200",
  "bg-indigo-100 text-indigo-800 dark:bg-indigo-400/15 dark:text-indigo-200",
  "bg-emerald-100 text-emerald-800 dark:bg-emerald-400/15 dark:text-emerald-200",
  "bg-amber-100 text-amber-800 dark:bg-amber-400/15 dark:text-amber-200",
  "bg-rose-100 text-rose-800 dark:bg-rose-400/15 dark:text-rose-200",
  "bg-teal-100 text-teal-800 dark:bg-teal-400/15 dark:text-teal-200",
  "bg-violet-100 text-violet-800 dark:bg-violet-400/15 dark:text-violet-200",
  "bg-slate-200 text-slate-800 dark:bg-slate-400/15 dark:text-slate-200",
];

/** A stable, muted tint per person, so initials-only avatars are easy to tell apart. Sets background and text color. */
export function avatarTone(name: string): string {
  let hash = 0;
  for (const char of name.trim().toLowerCase()) hash = (hash * 31 + char.charCodeAt(0)) >>> 0;
  return AVATAR_TONES[hash % AVATAR_TONES.length];
}

function initials(full: string): string {
  const parts = full.trim().split(/\s+/).filter(Boolean).slice(0, 2);
  const letters = parts.map((part) => part[0]?.toUpperCase() ?? "").join("");
  return letters || "F";
}

function formatCount(count: number): string {
  return new Intl.NumberFormat("en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(count);
}
