import { cn } from '@/lib/utils';

/** Taller cards on learn hub + rep home (hero + body scale together). */
export const COURSE_BROWSE_CARD_MIN_H = 'min-h-[12.5rem] sm:min-h-[13rem]';

export const courseBrowseCardHeroClassName = cn(
  'relative h-[7.25rem] w-full shrink-0 overflow-hidden bg-[color:var(--s3)] ring-1 ring-inset ring-[color:var(--line2)] sm:h-[7.75rem]',
);

export const courseBrowseCardBodyClassName = 'relative flex flex-1 flex-col gap-2 p-3.5 pt-2.5';

export const courseBrowseCardTitleClassName = cn(
  'line-clamp-2 text-[13.5px] font-semibold leading-snug tracking-[-0.015em] text-[color:var(--t1)] sm:text-[14px]',
);

export const courseBrowseCardDescSlotClassName = 'min-h-0';

export const courseBrowseCardDescTextClassName =
  'line-clamp-2 text-[11.5px] leading-snug text-[color:var(--t2)] sm:text-[12px]';

export const courseBrowseCardProgressTrackClassName = cn(
  'h-[3px] min-w-0 flex-1 overflow-hidden rounded-full bg-[color:var(--s3)] ring-1 ring-inset ring-[color:var(--line2)]',
);

export const courseBrowseCardProgressMetaClassName =
  'shrink-0 font-mono text-[10px] tabular-nums text-[color:var(--t2)]';
