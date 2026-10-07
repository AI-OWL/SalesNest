'use client';

import { Fragment, type ReactNode } from 'react';
import { InlineNavLink } from '@/components/ui/inline-nav-link';
import type { Mention } from '@/features/deal-feed/api';
import { hubHref, parseFloorBlocks, parseFloorInline, splitFloorText } from '@/features/deal-feed/model';

/**
 * Drop or Reply text: **bold**, *italic*, lists, and blank-line spacing, with #topics linking to
 * their hub and real @mentions linking to the person. Built from React nodes only, never raw HTML.
 */
export function FloorText({ text, mentions }: { text: string; mentions?: Mention[] }) {
  const line = (value: string) =>
    parseFloorInline(value).map((piece, index) => {
      let node: ReactNode = <Linked text={piece.text} mentions={mentions} />;
      if (piece.italic) node = <em>{node}</em>;
      if (piece.bold) node = <strong className="font-semibold text-[color:var(--t1)]">{node}</strong>;
      return <Fragment key={index}>{node}</Fragment>;
    });

  return (
    <div className="whitespace-normal">
      {parseFloorBlocks(text).map((block, index) => {
        if (block.kind === 'gap') return <div key={index} className="h-3" aria-hidden />;
        if (block.kind === 'para') {
          return (
            <p key={index} className="whitespace-pre-wrap">
              {block.lines.map((value, row) => (
                <Fragment key={row}>
                  {row > 0 ? <br /> : null}
                  {line(value)}
                </Fragment>
              ))}
            </p>
          );
        }
        const items = block.items.map((value, row) => (
          <li key={row} className="pl-1">
            {line(value)}
          </li>
        ));
        return block.kind === 'ul' ? (
          <ul key={index} className="my-1 list-disc space-y-0.5 pl-5">
            {items}
          </ul>
        ) : (
          <ol key={index} start={block.start} className="my-1 list-decimal space-y-0.5 pl-5">
            {items}
          </ol>
        );
      })}
    </div>
  );
}

function Linked({ text, mentions }: { text: string; mentions?: Mention[] }) {
  return (
    <>
      {splitFloorText(text, mentions).map((part, index) =>
        part.kind === 'text' ? (
          <Fragment key={index}>{part.value}</Fragment>
        ) : (
          <InlineNavLink
            key={index}
            href={part.kind === 'mention' ? `/flock/profile/${part.userId}` : hubHref('hashtag', part.tag)}
          >
            {part.value}
          </InlineNavLink>
        ),
      )}
    </>
  );
}
