'use client';

import * as React from 'react';
import { motion, useReducedMotion, type HTMLMotionProps } from 'framer-motion';
import { cn } from '@/lib/utils';
import { TABLE_BODY_TEXT_CLASS } from '@/components/hatch/hatchUiTokens';

const Table = React.forwardRef<
  HTMLTableElement,
  React.HTMLAttributes<HTMLTableElement> & { containerClassName?: string }
>(({ className, containerClassName, ...props }, ref) => (
  <div className={cn('relative w-full overflow-auto', containerClassName)}>
    <table
      ref={ref}
      className={cn(
        'sn-data-table sn-table-05 w-full caption-bottom border-collapse text-sm',
        TABLE_BODY_TEXT_CLASS,
        className,
      )}
      {...props}
    />
  </div>
));
Table.displayName = 'Table';

const TableHeader = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <thead
    ref={ref}
    className={cn(
      '[&_tr]:border-b [&_tr]:border-[color:var(--line2)]',
      'bg-[color:color-mix(in_oklab,var(--bg)_18%,var(--s1))]',
      className,
    )}
    {...props}
  />
));
TableHeader.displayName = 'TableHeader';

const TableBody = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tbody
    ref={ref}
    className={cn('[&_tr:last-child]:border-0', className)}
    {...props}
  />
));
TableBody.displayName = 'TableBody';

const TableFooter = React.forwardRef<
  HTMLTableSectionElement,
  React.HTMLAttributes<HTMLTableSectionElement>
>(({ className, ...props }, ref) => (
  <tfoot
    ref={ref}
    className={cn(
      'border-t border-[color:var(--line2)] bg-muted/50 font-medium [&>tr]:last:border-b-0',
      className,
    )}
    {...props}
  />
));
TableFooter.displayName = 'TableFooter';

const TableRow = React.forwardRef<
  HTMLTableRowElement,
  React.HTMLAttributes<HTMLTableRowElement>
>(({ className, ...props }, ref) => (
  <tr
    ref={ref}
    className={cn(
      'border-b border-[color:var(--line2)] bg-[color:var(--s1)] transition-colors',
      'hover:bg-[color:color-mix(in_oklab,var(--bg)_28%,var(--s1))] data-[state=selected]:bg-muted',
      className,
    )}
    {...props}
  />
));
TableRow.displayName = 'TableRow';

type AnimatedTableRowProps = React.HTMLAttributes<HTMLTableRowElement> & {
  /** Stagger index for entrance animation (capped so long lists stay snappy). */
  index?: number;
};

function AnimatedTableRow({
  className,
  index = 0,
  children,
  ...props
}: AnimatedTableRowProps) {
  const reduceMotion = useReducedMotion();
  const delay = Math.min(index * 0.05, 0.35);
  const rowClass = cn(
    'border-b border-[color:var(--line2)] bg-[color:var(--s1)] transition-colors',
    'hover:bg-[color:color-mix(in_oklab,var(--bg)_28%,var(--s1))] data-[state=selected]:bg-muted',
    className,
  );

  if (reduceMotion) {
    return (
      <tr className={rowClass} {...props}>
        {children}
      </tr>
    );
  }

  return (
    <motion.tr
      initial={{ opacity: 0, x: -16 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.35, delay, ease: [0.25, 0.1, 0.25, 1] }}
      className={rowClass}
      {...(props as HTMLMotionProps<'tr'>)}
    >
      {children}
    </motion.tr>
  );
}
AnimatedTableRow.displayName = 'AnimatedTableRow';


const TableHead = React.forwardRef<
  HTMLTableCellElement,
  React.ThHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <th
    ref={ref}
      className={cn(
      'h-11 px-4 text-left align-middle text-sn-xs font-semibold uppercase tracking-[0.04em] text-[color:var(--t2)]',
      '[&:has([role=checkbox])]:pr-0',
      className,
    )}
    {...props}
  />
));
TableHead.displayName = 'TableHead';

const TableCell = React.forwardRef<
  HTMLTableCellElement,
  React.TdHTMLAttributes<HTMLTableCellElement>
>(({ className, ...props }, ref) => (
  <td
    ref={ref}
    className={cn(
      'p-4 align-middle text-sm tracking-[-0.01em] [&:has([role=checkbox])]:pr-0',
      className,
      TABLE_BODY_TEXT_CLASS,
    )}
    {...props}
  />
));
TableCell.displayName = 'TableCell';

const TableCaption = React.forwardRef<
  HTMLTableCaptionElement,
  React.HTMLAttributes<HTMLTableCaptionElement>
>(({ className, ...props }, ref) => (
  <caption
    ref={ref}
    className={cn('mt-4 text-sm text-muted-foreground text-[color:var(--t2)]', className)}
    {...props}
  />
));
TableCaption.displayName = 'TableCaption';

/** Lightweight loading placeholder that matches animated-table chrome. */
function AnimatedTableSkeleton({
  columns = 5,
  rows = 6,
  className,
}: {
  columns?: number;
  rows?: number;
  className?: string;
}) {
  return (
    <div
      className={cn(
        'overflow-hidden rounded-[10px] border border-[color:var(--line2)] bg-[color:var(--s2)]',
        className,
      )}
      aria-busy
      aria-label="Loading table"
    >
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            {Array.from({ length: columns }).map((_, i) => (
              <TableHead key={i}>
                <div className="h-3 w-16 animate-pulse rounded bg-[color:var(--s3)]" />
              </TableHead>
            ))}
          </TableRow>
        </TableHeader>
        <TableBody>
          {Array.from({ length: rows }).map((_, r) => (
            <TableRow key={r} className="hover:bg-transparent">
              {Array.from({ length: columns }).map((_, c) => (
                <TableCell key={c}>
                  <div
                    className="h-3.5 animate-pulse rounded bg-[color:var(--s3)]"
                    style={{ width: `${55 + ((r + c) % 4) * 10}%` }}
                  />
                </TableCell>
              ))}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

export {
  Table,
  TableHeader,
  TableBody,
  TableFooter,
  TableHead,
  TableRow,
  AnimatedTableRow,
  TableCell,
  TableCaption,
  AnimatedTableSkeleton,
};
