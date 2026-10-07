'use client';

import { forwardRef, useState, type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode, type RefObject } from 'react';
import { Bold, Italic, List, ListOrdered, Smile } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { insertAtSelection, toggleList, toggleWrap, type TextEdit } from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import { cn } from '@/lib/utils';

const EMOJI_GROUPS: { id: keyof typeof flockCopy.emojiGroups; emojis: string[] }[] = [
  { id: 'wins', emojis: ['🔥', '🙌', '🤝', '💪', '✅', '👏', '🏆', '🎉', '🥳', '💯', '🚀', '⭐'] },
  { id: 'lot', emojis: ['🚗', '🚙', '🏎️', '🛻', '🚐', '🔑', '⛽', '🛞', '🧾', '📝', '🤑', '🏁'] },
  { id: 'faces', emojis: ['😀', '😄', '😂', '🤣', '😊', '😎', '🤩', '😅', '🙏', '🤔', '😤', '🫡'] },
  { id: 'signals', emojis: ['💬', '📈', '📉', '💰', '💵', '📞', '📅', '⏰', '🎯', '🧠', '💡', '⚡'] },
];

export type FormatAction = 'bold' | 'italic' | 'ul' | 'ol';

/** Formatting for a plain textarea. Every edit keeps the selection where the writer expects it. */
export function useTextFormatting(
  textareaRef: RefObject<HTMLTextAreaElement>,
  text: string,
  setText: (next: string) => void,
) {
  function commit(edit: TextEdit) {
    setText(edit.text);
    window.requestAnimationFrame(() => {
      const node = textareaRef.current;
      if (!node) return;
      node.focus();
      node.setSelectionRange(edit.start, edit.end);
    });
  }

  function selection(): [number, number] {
    const node = textareaRef.current;
    if (!node) return [text.length, text.length];
    return [node.selectionStart ?? text.length, node.selectionEnd ?? text.length];
  }

  function apply(action: FormatAction) {
    const [start, end] = selection();
    if (action === 'bold') commit(toggleWrap(text, start, end, '**', flockCopy.formatPlaceholder));
    else if (action === 'italic') commit(toggleWrap(text, start, end, '*', flockCopy.formatPlaceholder));
    else commit(toggleList(text, start, end, action));
  }

  function insert(value: string) {
    const [start, end] = selection();
    commit(insertAtSelection(text, start, end, value));
  }

  /** Cmd/Ctrl+B and Cmd/Ctrl+I. Returns true when the key was handled. */
  function onShortcut(event: KeyboardEvent<HTMLTextAreaElement>): boolean {
    if (!(event.metaKey || event.ctrlKey) || event.altKey) return false;
    const key = event.key.toLowerCase();
    if (key !== 'b' && key !== 'i') return false;
    event.preventDefault();
    apply(key === 'b' ? 'bold' : 'italic');
    return true;
  }

  return { apply, insert, onShortcut };
}

export const ToolButton = forwardRef<
  HTMLButtonElement,
  ButtonHTMLAttributes<HTMLButtonElement> & { label: string; active?: boolean; children: ReactNode }
>(function ToolButton({ label, active, className, children, ...props }, ref) {
  return (
    <button
      ref={ref}
      type="button"
      aria-label={label}
      title={label}
      className={cn(
        'inline-flex size-9 items-center justify-center rounded-full text-[color:var(--blue)] transition-colors hover:bg-[color:var(--bt)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[color:var(--bb)] disabled:pointer-events-none disabled:opacity-40',
        active && 'bg-[color:var(--bt)]',
        className,
      )}
      {...props}
    >
      {children}
    </button>
  );
});

export function EmojiPicker({ onPick, disabled }: { onPick: (emoji: string) => void; disabled?: boolean }) {
  const [open, setOpen] = useState(false);
  return (
    <Popover open={open} onOpenChange={setOpen}>
      <PopoverTrigger asChild>
        <ToolButton label={flockCopy.emoji} disabled={disabled} active={open}>
          <Smile className="size-[18px]" aria-hidden />
        </ToolButton>
      </PopoverTrigger>
      <PopoverContent
        align="start"
        className="w-[19rem] gap-3 rounded-2xl border border-[color:var(--line)] bg-[color:var(--s1)] p-3 shadow-xl ring-0"
        onOpenAutoFocus={(event) => event.preventDefault()}
      >
        {EMOJI_GROUPS.map((group) => (
          <div key={group.id}>
            <p className="px-1 pb-1 text-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
              {flockCopy.emojiGroups[group.id]}
            </p>
            <div className="grid grid-cols-6 gap-0.5">
              {group.emojis.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  aria-label={emoji}
                  className="rounded-lg py-1 text-xl transition-colors hover:bg-[color:var(--s3)]"
                  onClick={() => onPick(emoji)}
                >
                  {emoji}
                </button>
              ))}
            </div>
          </div>
        ))}
      </PopoverContent>
    </Popover>
  );
}

/** Bold, italic, lists, emoji. Drop and Reply boxes share it so both write the same way. */
export function FormatButtons({
  onFormat,
  onEmoji,
  disabled,
}: {
  onFormat: (action: FormatAction) => void;
  onEmoji: (emoji: string) => void;
  disabled?: boolean;
}) {
  return (
    <>
      <ToolButton label={flockCopy.formatBold} disabled={disabled} onClick={() => onFormat('bold')}>
        <Bold className="size-[18px]" aria-hidden />
      </ToolButton>
      <ToolButton label={flockCopy.formatItalic} disabled={disabled} onClick={() => onFormat('italic')}>
        <Italic className="size-[18px]" aria-hidden />
      </ToolButton>
      <ToolButton label={flockCopy.formatBullets} disabled={disabled} onClick={() => onFormat('ul')}>
        <List className="size-[18px]" aria-hidden />
      </ToolButton>
      <ToolButton label={flockCopy.formatNumbers} disabled={disabled} onClick={() => onFormat('ol')}>
        <ListOrdered className="size-[18px]" aria-hidden />
      </ToolButton>
      <EmojiPicker onPick={onEmoji} disabled={disabled} />
    </>
  );
}
