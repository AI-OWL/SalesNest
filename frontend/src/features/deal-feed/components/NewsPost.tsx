'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import Link from 'next/link';
import { useQuery } from '@tanstack/react-query';
import { BarChart3, Check, Globe2, Link2, MessageCircle, Newspaper, Quote, Repeat2, Sparkles, Store, Swords } from 'lucide-react';
import { newsExplain, type NewsCard, type NewsItem, type NewsKind } from '@/features/deal-feed/api';
import {
  newsAuthor,
  newsHandle,
  newsHost,
  newsHref,
  newsInitials,
  newsTone,
  safeNewsUrl,
  shortAge,
} from '@/features/deal-feed/model';
import { useAuthRole } from '@/lib/auth/useAuthRole';
import { flockCopy } from '@/lib/wording/flock';
import { cn } from '@/lib/utils';

export function LensIcon({ lens, className }: { lens: string; className?: string }) {
  if (lens === 'store') return <BarChart3 className={className} aria-hidden />;
  if (lens === 'local') return <Store className={className} aria-hidden />;
  if (lens === 'competitor') return <Swords className={className} aria-hidden />;
  if (lens === 'industry') return <Globe2 className={className} aria-hidden />;
  return <Newspaper className={className} aria-hidden />;
}

export function SourceAvatar({ card, size = 'md' }: { card: NewsCard; size?: 'xs' | 'md' | 'lg' }) {
  const author = newsAuthor(card);
  const box = size === 'lg' ? 'size-12 text-base' : size === 'xs' ? 'size-5 text-[9px]' : 'size-10 text-sm';
  if (card.kind === 'store') {
    return (
      <span className={cn('flex shrink-0 items-center justify-center rounded-full bg-[color:var(--s3)] text-[color:var(--t1)]', box)}>
        <BarChart3 className={size === 'xs' ? 'size-3' : 'size-5'} aria-hidden />
      </span>
    );
  }
  return (
    <span
      className={cn('flex shrink-0 items-center justify-center rounded-full font-bold text-white', box)}
      style={{ backgroundColor: newsTone(author) }}
      aria-hidden
    >
      {newsInitials(author)}
    </span>
  );
}

/** "Industry · B2B SaaS" above the name, the way X shows why a post is in your timeline. */
function ContextLine({ card }: { card: NewsCard }) {
  return (
    <p className="mb-0.5 flex min-w-0 items-center gap-1.5 text-[13px] font-medium text-[color:var(--t3)]">
      <LensIcon lens={card.lens} className="size-3.5 shrink-0" />
      <span className="truncate">
        {card.lens_label} · {card.subject}
        {card.category_label ? ` · ${card.category_label}` : ''}
      </span>
    </p>
  );
}

function Action({
  label,
  icon,
  count,
  href,
  onClick,
  text,
  tone = 'blue',
}: {
  label: string;
  icon: ReactNode;
  count?: number;
  href?: string;
  onClick?: () => void;
  text?: string;
  tone?: 'blue' | 'green';
}) {
  const className = cn(
    'group/action relative z-10 inline-flex items-center gap-1 text-[13px] text-[color:var(--t3)] transition-colors',
    tone === 'green' ? 'hover:text-[color:var(--sn-teal)]' : 'hover:text-[color:var(--blue)]',
  );
  const inner = (
    <>
      <span
        className={cn(
          'rounded-full p-2 transition-colors',
          tone === 'green' ? 'group-hover/action:bg-[color:var(--sn-teal-soft)]' : 'group-hover/action:bg-[color:var(--bt)]',
        )}
      >
        {icon}
      </span>
      {count ? <span className="tabular-nums">{count}</span> : null}
      {text ? <span className="font-medium text-[color:var(--blue)]">{text}</span> : null}
    </>
  );
  if (href) {
    return (
      <Link href={href} aria-label={label} title={label} className={className} onClick={(event) => event.stopPropagation()}>
        {inner}
      </Link>
    );
  }
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={className}
      onClick={(event) => {
        event.stopPropagation();
        onClick?.();
      }}
    >
      {inner}
    </button>
  );
}

function ActionBar({ item, onShare, className }: { item: NewsItem; onShare?: () => void; className?: string }) {
  const href = newsHref(item.kind, item.id);
  const [copied, setCopied] = useState(false);
  function copy() {
    const url = `${window.location.origin}${href}`;
    const done = () => {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    };
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(url).then(done, () => window.prompt(flockCopy.news.copyLink, url));
    } else {
      window.prompt(flockCopy.news.copyLink, url);
    }
  }
  return (
    <div className={cn('-ml-2 flex max-w-md items-center justify-between', className)}>
      <Action label={flockCopy.news.discuss} icon={<MessageCircle className="size-[18px]" />} count={item.drop_count} href={`${href}#drops`} />
      <Action
        label={flockCopy.news.shareCta}
        icon={<Repeat2 className="size-[18px]" />}
        tone="green"
        href={onShare ? undefined : `${href}#share`}
        onClick={onShare}
      />
      <Action
        label={copied ? flockCopy.shared : flockCopy.news.copyLink}
        icon={copied ? <Check className="size-[18px] text-[color:var(--blue)]" /> : <Link2 className="size-[18px]" />}
        text={copied ? flockCopy.shared : undefined}
        onClick={copy}
      />
    </div>
  );
}

/** Where the item came from. The link is the attribution; the story itself is told here. */
function SourceLine({ item }: { item: NewsCard }) {
  const url = safeNewsUrl(item.source_url);
  const name = item.source_name || (url ? newsHost(url) : flockCopy.news.storeData);
  return (
    <p className="mt-2 flex min-w-0 items-center gap-1.5 text-[13px] text-[color:var(--t3)]">
      <Globe2 className="size-3.5 shrink-0" aria-hidden />
      <span className="shrink-0">{flockCopy.news.pulledFrom}</span>
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer nofollow"
          className="relative z-10 truncate font-medium text-[color:var(--t2)] hover:text-[color:var(--blue)] hover:underline"
          onClick={(event) => event.stopPropagation()}
        >
          {name}
          {url && item.source_name ? <span className="font-normal text-[color:var(--t3)]"> · {newsHost(url)}</span> : null}
        </a>
      ) : (
        <span className="truncate font-medium text-[color:var(--t2)]">{name}</span>
      )}
    </p>
  );
}

export function useNewsExplain(kind: NewsKind, id: string, enabled: boolean) {
  const role = useAuthRole();
  return useQuery({
    queryKey: ['flock', 'news', 'explain', kind, id],
    queryFn: () => newsExplain(kind, id),
    enabled: enabled && role != null,
    staleTime: 60 * 60 * 1000,
    retry: 1,
  });
}

function StoryLoading() {
  return (
    <div className="mt-3 flex flex-col gap-2" aria-busy aria-live="polite">
      <p className="flex items-center gap-1.5 text-[13px] text-[color:var(--t3)]">
        <Sparkles className="size-3.5 animate-pulse" aria-hidden />
        {flockCopy.news.writing}
      </p>
      {[92, 100, 84, 96, 70].map((width, index) => (
        <div key={index} className="h-3.5 animate-pulse rounded-full bg-[color:var(--s4)]" style={{ width: `${width}%` }} />
      ))}
    </div>
  );
}

/** The full story, told as a long post: paragraphs, takeaways, why it matters, a line to say, and every source. */
function StoryBody({ kind, id, large }: { kind: NewsKind; id: string; large?: boolean }) {
  const story = useNewsExplain(kind, id, true);
  const text = large ? 'text-[17px] leading-7' : 'text-[15px] leading-6';
  if (story.isLoading) return <StoryLoading />;
  if (story.isError || !story.data) {
    return (
      <p className="mt-3 text-[14px] text-[color:var(--t2)]">
        {flockCopy.news.storyFailed}{' '}
        <button
          type="button"
          className="relative z-10 font-medium text-[color:var(--blue)]"
          onClick={(event) => {
            event.stopPropagation();
            void story.refetch();
          }}
        >
          {flockCopy.retry}
        </button>
      </p>
    );
  }
  const data = story.data;
  const linked = data.sources.filter((source) => safeNewsUrl(source.url));
  return (
    <div className="mt-3 flex flex-col gap-4">
      <div className={cn('flex flex-col gap-3 text-[color:var(--t1)]', text)}>
        {data.post.map((paragraph, index) => (
          <p key={index} className="whitespace-pre-line">
            {paragraph}
          </p>
        ))}
      </div>

      {data.key_points.length ? (
        <section>
          <h4 className="text-[15px] font-bold text-[color:var(--t1)]">{flockCopy.news.keyPoints}</h4>
          <ul className="mt-1.5 flex flex-col gap-1.5">
            {data.key_points.map((point) => (
              <li key={point} className={cn('flex gap-2 text-[color:var(--t1)]', text)}>
                <span className="mt-[0.6em] size-1.5 shrink-0 rounded-full bg-[color:var(--t3)]" aria-hidden />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </section>
      ) : null}

      {data.why_it_matters ? (
        <section className="rounded-2xl border border-[color:var(--line)] px-4 py-3">
          <h4 className="text-[15px] font-bold text-[color:var(--t1)]">{flockCopy.news.whyItMatters}</h4>
          <p className={cn('mt-1 text-[color:var(--t2)]', text)}>{data.why_it_matters}</p>
        </section>
      ) : null}

      {data.talking_point ? (
        <section className="flex gap-3 rounded-2xl border border-[color:var(--line)] px-4 py-3">
          <Quote className="mt-0.5 size-4 shrink-0 text-[color:var(--t3)]" aria-hidden />
          <div>
            <h4 className="text-[13px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">{flockCopy.news.sayIt}</h4>
            <p className={cn('mt-0.5 text-[color:var(--t1)]', text)}>{data.talking_point}</p>
          </div>
        </section>
      ) : null}

      <section>
        <h4 className="text-[13px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">
          {data.generated ? flockCopy.news.sourcesUsed(data.sources.length) : flockCopy.news.sourceOnly}
        </h4>
        <ul className="mt-2 flex flex-wrap gap-2">
          {(linked.length ? linked : data.sources).map((source, index) => {
            const url = safeNewsUrl(source.url);
            const label = source.name || (url ? newsHost(url) : '');
            const chip =
              'inline-flex max-w-full items-center gap-1.5 rounded-full border border-[color:var(--line)] px-3 py-1 text-[13px] text-[color:var(--t2)]';
            return (
              <li key={`${label}-${index}`} className="min-w-0">
                {url ? (
                  <a
                    href={url}
                    target="_blank"
                    rel="noopener noreferrer nofollow"
                    className={cn(chip, 'relative z-10 transition-colors hover:bg-[color:var(--s2)] hover:text-[color:var(--t1)]')}
                    onClick={(event) => event.stopPropagation()}
                  >
                    <span className="tabular-nums text-[color:var(--t3)]">{index + 1}</span>
                    <span className="truncate">{label}</span>
                  </a>
                ) : (
                  <span className={chip}>
                    <span className="truncate">{label}</span>
                  </span>
                )}
              </li>
            );
          })}
        </ul>
        {data.generated ? <p className="mt-2 text-[12px] text-[color:var(--t3)]">{flockCopy.news.aiNote}</p> : null}
      </section>
    </div>
  );
}

/** A news item as a timeline post. Show more opens the full story in place; nothing leaves the app. */
export function NewsPost({ item }: { item: NewsItem }) {
  const author = newsAuthor(item);
  const [open, setOpen] = useState(false);
  return (
    <article className="flex gap-3 px-4 pb-1 pt-3 transition-colors hover:bg-[color:var(--s2)]">
      <div className="pt-5">
        <SourceAvatar card={item} />
      </div>
      <div className="min-w-0 flex-1">
        <ContextLine card={item} />
        <p className="flex min-w-0 items-center gap-1 text-[15px] leading-5">
          <span className="truncate font-bold text-[color:var(--t1)]">{author}</span>
          <span className="shrink-0 truncate text-[color:var(--t3)]">{newsHandle(author)}</span>
          <span className="text-[color:var(--t3)]">·</span>
          <Link
            href={newsHref(item.kind, item.id)}
            className="shrink-0 text-[color:var(--t3)] hover:underline"
            title={new Date(item.at).toLocaleString()}
          >
            <time dateTime={item.at}>{shortAge(item.at)}</time>
          </Link>
        </p>
        <div
          role="button"
          tabIndex={0}
          aria-expanded={open}
          className="cursor-pointer text-left"
          onClick={() => setOpen(true)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault();
              setOpen(true);
            }
          }}
        >
          <p className="mt-0.5 text-[15px] font-semibold leading-5 text-[color:var(--t1)]">{item.headline}</p>
          {item.summary ? (
            <p className={cn('mt-1 text-[15px] leading-5 text-[color:var(--t2)]', !open && 'line-clamp-3')}>{item.summary}</p>
          ) : null}
        </div>
        {open ? <StoryBody kind={item.kind} id={item.id} /> : null}
        <button
          type="button"
          className="mt-1 text-[15px] font-medium text-[color:var(--blue)] hover:underline"
          aria-expanded={open}
          onClick={() => setOpen((value) => !value)}
        >
          {open ? flockCopy.news.showLess : flockCopy.news.showMore}
        </button>
        <SourceLine item={item} />
        <ActionBar item={item} className="mt-1" />
      </div>
    </article>
  );
}

/** The item on its own page, laid out like an opened post on X, with the full story already open. */
export function NewsPostDetail({ item, onShare }: { item: NewsItem; onShare: () => void }) {
  const author = newsAuthor(item);
  const at = new Date(item.at);
  return (
    <article className="px-4 pt-3">
      <ContextLine card={item} />
      <div className="mt-1 flex items-center gap-3">
        <SourceAvatar card={item} size="lg" />
        <div className="min-w-0">
          <p className="truncate text-[15px] font-bold text-[color:var(--t1)]">{author}</p>
          <p className="truncate text-[15px] text-[color:var(--t3)]">{newsHandle(author)}</p>
        </div>
      </div>
      <h2 className="mt-3 text-[22px] font-bold leading-7 text-[color:var(--t1)]">{item.headline}</h2>
      {item.summary ? <p className="mt-3 text-[17px] leading-7 text-[color:var(--t2)]">{item.summary}</p> : null}
      <StoryBody kind={item.kind} id={item.id} large />
      <SourceLine item={item} />
      <p className="mt-3 border-b border-[color:var(--line)] pb-3 text-[15px] text-[color:var(--t3)]">
        <time dateTime={item.at}>
          {at.toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' })} ·{' '}
          {at.toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
        </time>
      </p>
      <p className="border-b border-[color:var(--line)] py-3 text-[15px] text-[color:var(--t3)]">
        <span className="font-bold text-[color:var(--t1)]">{item.drop_count}</span> {flockCopy.news.dropsWord(item.drop_count)}
      </p>
      <ActionBar item={item} onShare={onShare} className="max-w-none px-2 py-1" />
    </article>
  );
}

/** The shared item inside a Drop or the composer: a link card with the snapshot, not the live row. */
export function NewsEmbed({ card, linked = true }: { card: NewsCard; linked?: boolean }) {
  const author = newsAuthor(card);
  const body = (
    <>
      <p className="flex min-w-0 items-center gap-2 text-[13px] text-[color:var(--t3)]">
        <SourceAvatar card={card} />
        <span className="min-w-0">
          <span className="block truncate font-bold text-[color:var(--t1)]">{author}</span>
          <span className="flex items-center gap-1 truncate">
            <LensIcon lens={card.lens} className="size-3.5 shrink-0" />
            {card.lens_label} · {card.subject}
          </span>
        </span>
      </p>
      <p className="mt-2 text-[15px] leading-5 text-[color:var(--t1)]">{card.headline}</p>
      {card.summary ? <p className="mt-1 line-clamp-2 text-sm text-[color:var(--t2)]">{card.summary}</p> : null}
    </>
  );
  const frame = 'relative z-10 block rounded-2xl border border-[color:var(--line)] px-3 py-3 transition-colors';
  return linked ? (
    <Link href={newsHref(card.kind, card.id)} className={cn(frame, 'hover:bg-[color:var(--s2)]')} onClick={(event) => event.stopPropagation()}>
      {body}
    </Link>
  ) : (
    <div className={frame}>{body}</div>
  );
}

/** Calls onReach when the sentinel scrolls into view, so lists keep flowing without a button. */
export function useInfiniteSentinel(onReach: () => void, enabled: boolean) {
  const ref = useRef<HTMLDivElement>(null);
  const callback = useRef(onReach);
  callback.current = onReach;
  useEffect(() => {
    const node = ref.current;
    if (!node || !enabled || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) callback.current();
      },
      { rootMargin: '600px 0px' },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [enabled]);
  return ref;
}
