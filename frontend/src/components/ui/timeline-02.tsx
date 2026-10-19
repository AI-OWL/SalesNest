'use client';

import type { LucideIcon } from 'lucide-react';
import { Calendar } from 'lucide-react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { cn } from '@/lib/utils';

export type Timeline02Item = {
  id: string;
  /** Primary headline (win label, role title, etc.). */
  title: string;
  /** Org / author display name beside the profile avatar. */
  company: string;
  period: string;
  description: string;
  technologies?: string[];
  icon: LucideIcon;
  /** Profile / subject image. */
  avatarSrc?: string | null;
  avatarFallback?: string;
  href?: string;
  /** Optional media thumbnail under the body. */
  mediaSrc?: string | null;
  mediaAlt?: string;
};

type Timeline02Props = {
  items: Timeline02Item[];
  className?: string;
  /** Compact padding for dashboard cards. */
  embedded?: boolean;
};

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0]!.slice(0, 2).toUpperCase();
  return `${parts[0]![0] ?? ''}${parts[1]![0] ?? ''}`.toUpperCase();
}

function TimelineRow({
  item,
  embedded,
}: {
  item: Timeline02Item;
  embedded?: boolean;
}) {
  const Icon = item.icon;
  const fallback = item.avatarFallback || initials(item.company);

  const body = (
    <div className={cn('space-y-3', embedded && 'space-y-2.5')}>
      <div className="flex items-center gap-2.5">
        <Avatar size="default" className="size-9">
          {item.avatarSrc ? (
            <AvatarImage src={item.avatarSrc} alt={item.company} />
          ) : null}
          <AvatarFallback className="bg-accent text-xs font-semibold text-muted-foreground">
            {fallback}
          </AvatarFallback>
        </Avatar>
        <span className="truncate text-base font-medium text-foreground">{item.company}</span>
      </div>

      <div>
        <h3
          className={cn(
            'font-medium tracking-[-0.01em] text-foreground',
            embedded ? 'text-base' : 'text-xl',
          )}
        >
          {item.title}
        </h3>
        <div className="mt-2 flex items-center gap-2 text-sm text-muted-foreground">
          <Calendar className="size-4 shrink-0" aria-hidden />
          <span>{item.period}</span>
        </div>
      </div>

      {item.description ? (
        <p
          className={cn(
            'text-pretty text-muted-foreground',
            embedded
              ? 'line-clamp-3 text-sm'
              : 'text-sm sm:text-base',
          )}
        >
          {item.description}
        </p>
      ) : null}

      {item.mediaSrc ? (
        // eslint-disable-next-line @next/next/no-img-element -- remote drop media URLs vary by host
        <img
          src={item.mediaSrc}
          alt={item.mediaAlt || item.title}
          className="mt-1 max-h-36 w-full rounded-xl object-cover ring-1 ring-border/60"
        />
      ) : null}

      {item.technologies && item.technologies.length > 0 ? (
        <div className="flex flex-wrap gap-2">
          {item.technologies.map((tech) => (
            <Badge className="rounded-full" key={tech} variant="secondary">
              {tech}
            </Badge>
          ))}
        </div>
      ) : null}
    </div>
  );

  const linkClass =
    'block rounded-xl outline-none transition-colors hover:bg-muted/40 focus-visible:ring-2 focus-visible:ring-ring';

  return (
    <div className={cn('relative pl-10 last:pb-0', embedded ? 'pb-8' : 'pb-12')}>
      <div className="absolute left-px flex size-9 -translate-x-1/2 items-center justify-center rounded-full bg-background ring-1 ring-border">
        <Icon className="size-5 text-foreground" aria-hidden />
      </div>
      {item.href ? (
        item.href.startsWith('http://') || item.href.startsWith('https://') ? (
          <a href={item.href} target="_blank" rel="noopener noreferrer" className={linkClass}>
            {body}
          </a>
        ) : (
          <Link href={item.href} className={linkClass}>
            {body}
          </Link>
        )
      ) : (
        body
      )}
    </div>
  );
}

/**
 * Vertical experience / activity timeline (shadcn timeline-02 pattern).
 * Pass `items` from the host — Flock, careers, etc.
 */
export function Timeline02({ items, className, embedded = false }: Timeline02Props) {
  if (items.length === 0) return null;

  return (
    <div
      className={cn(
        embedded ? 'w-full' : 'mx-auto max-w-(--breakpoint-sm) px-6 py-12 md:py-20',
        className,
      )}
    >
      <div className="relative ml-3">
        <div className="absolute inset-y-0 left-0 border-l-2 border-border" />
        {items.map((item) => (
          <TimelineRow key={item.id} item={item} embedded={embedded} />
        ))}
      </div>
    </div>
  );
}

export default Timeline02;
