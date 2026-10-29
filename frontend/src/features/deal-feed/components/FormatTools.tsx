'use client';

import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
  type TextareaHTMLAttributes,
} from 'react';
import { Bold, Italic, List, ListOrdered, Smile } from 'lucide-react';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import {
  continueList,
  formatStateAt,
  inlineSpans,
  insertAtSelection,
  removeListMarker,
  toggleInline,
  toggleList,
  type FormatState,
  type TextEdit,
} from '@/features/deal-feed/model';
import { flockCopy } from '@/lib/wording/flock';
import { cn } from '@/lib/utils';

const EMOJI_GROUPS: { id: keyof typeof flockCopy.emojiGroups; emojis: string[] }[] = [
  { id: 'wins', emojis: ['🔥', '🙌', '🤝', '💪', '✅', '👏', '🏆', '🎉', '🥳', '💯', '🚀', '⭐'] },
  { id: 'lot', emojis: ['🚗', '🚙', '🏎️', '🛻', '🚐', '🔑', '⛽', '🛞', '🧾', '📝', '🤑', '🏁'] },
  { id: 'faces', emojis: ['😀', '😄', '😂', '🤣', '😊', '😎', '🤩', '😅', '🙏', '🤔', '😤', '🫡'] },
  { id: 'signals', emojis: ['💬', '📈', '📉', '💰', '💵', '📞', '📅', '⏰', '🎯', '🧠', '💡', '⚡'] },
];

export type FormatAction = 'bold' | 'italic' | 'ul' | 'ol';

const NO_FORMAT: FormatState = { bold: false, italic: false, ul: false, ol: false };

/**
 * Rich-text behaviour on a plain textarea: toolbar toggles, Cmd/Ctrl+B and +I, list continuation on Enter,
 * and which buttons should look pressed. Edits go through the browser's insertText so Cmd+Z undoes them.
 */
export function useTextFormatting(
  textareaRef: RefObject<HTMLTextAreaElement>,
  text: string,
  setText: (next: string) => void,
) {
  const [active, setActive] = useState<FormatState>(NO_FORMAT);

  useEffect(() => {
    function update() {
      const node = textareaRef.current;
      if (!node || document.activeElement !== node) return;
      setActive(formatStateAt(node.value, node.selectionStart ?? 0, node.selectionEnd ?? 0));
    }
    update();
    document.addEventListener('selectionchange', update);
    return () => document.removeEventListener('selectionchange', update);
  }, [textareaRef, text]);

  function commit(edit: TextEdit) {
    const node = textareaRef.current;
    if (node) {
      const current = node.value;
      let head = 0;
      while (head < current.length && head < edit.text.length && current[head] === edit.text[head]) head += 1;
      let tail = 0;
      while (
        tail < current.length - head &&
        tail < edit.text.length - head &&
        current[current.length - 1 - tail] === edit.text[edit.text.length - 1 - tail]
      ) {
        tail += 1;
      }
      node.focus();
      node.setSelectionRange(head, current.length - tail);
      const replaced = document.execCommand('insertText', false, edit.text.slice(head, edit.text.length - tail));
      if (!replaced || node.value !== edit.text) setText(edit.text);
    } else {
      setText(edit.text);
    }
    window.requestAnimationFrame(() => {
      const target = textareaRef.current;
      if (!target) return;
      target.focus();
      target.setSelectionRange(edit.start, edit.end);
      setActive(formatStateAt(edit.text, edit.start, edit.end));
    });
  }

  function selection(): [number, number] {
    const node = textareaRef.current;
    if (!node) return [text.length, text.length];
    return [node.selectionStart ?? text.length, node.selectionEnd ?? text.length];
  }

  function apply(action: FormatAction) {
    const [start, end] = selection();
    if (action === 'bold' || action === 'italic') commit(toggleInline(text, start, end, action));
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

  /** Run after other key handlers (e.g. the mention picker) so their Enter wins when they are open. */
  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.defaultPrevented || event.nativeEvent.isComposing) return;
    if (onShortcut(event)) return;
    if (event.metaKey || event.ctrlKey || event.altKey) return;
    const [start, end] = selection();
    const edit =
      event.key === 'Enter' && !event.shiftKey
        ? continueList(text, start, end)
        : event.key === 'Backspace'
          ? removeListMarker(text, start, end)
          : null;
    if (!edit) return;
    event.preventDefault();
    commit(edit);
  }

  return { apply, insert, onShortcut, onKeyDown, active };
}

const MIRROR_LIST = /^(\s*)([-•]|\d{1,3}[.)])(\s+)/;
const MIRROR_TAG = /(^|[^\w@#])([@#][A-Za-z0-9_][A-Za-z0-9_.-]*[A-Za-z0-9_]|[@#][A-Za-z0-9_])/g;

type MirrorRun = { text: string; marker: boolean; bold: boolean; italic: boolean; tag: boolean; bullet: boolean; listMark: boolean };

function mirrorRuns(line: string): MirrorRun[] {
  const size = line.length;
  const marker = new Array<boolean>(size).fill(false);
  const bold = new Array<boolean>(size).fill(false);
  const italic = new Array<boolean>(size).fill(false);
  const tag = new Array<boolean>(size).fill(false);
  const listMark = new Array<boolean>(size).fill(false);
  let bulletAt = -1;

  const list = MIRROR_LIST.exec(line);
  if (list) {
    const from = list[1].length;
    for (let i = from; i < from + list[2].length; i += 1) listMark[i] = true;
    if (list[2] === '-' || list[2] === '•') bulletAt = from;
  }
  for (const span of inlineSpans(line)) {
    for (let i = span.start; i < span.innerStart; i += 1) marker[i] = true;
    for (let i = span.innerEnd; i < span.end; i += 1) marker[i] = true;
    for (let i = span.innerStart; i < span.innerEnd; i += 1) {
      if (span.kind === 'bold') bold[i] = true;
      else italic[i] = true;
    }
  }
  for (const match of line.matchAll(MIRROR_TAG)) {
    const from = (match.index ?? 0) + match[1].length;
    for (let i = from; i < from + match[2].length; i += 1) tag[i] = true;
  }

  const runs: MirrorRun[] = [];
  for (let i = 0; i < size; i += 1) {
    const run: MirrorRun = {
      text: line[i],
      marker: marker[i],
      bold: bold[i],
      italic: italic[i],
      tag: tag[i],
      bullet: i === bulletAt,
      listMark: listMark[i],
    };
    const last = runs[runs.length - 1];
    if (
      last &&
      !run.bullet &&
      !last.bullet &&
      last.marker === run.marker &&
      last.bold === run.bold &&
      last.italic === run.italic &&
      last.tag === run.tag &&
      last.listMark === run.listMark
    ) {
      last.text += run.text;
    } else {
      runs.push(run);
    }
  }
  return runs;
}

/** The draft drawn with its formatting. Every character keeps its width so it lines up with the textarea's caret. */
function FormatMirror({ text }: { text: string }) {
  const lines = text.split('\n');
  return (
    <>
      {lines.map((line, row) => (
        <span key={row}>
          {mirrorRuns(line).map((run, index) =>
            run.bullet ? (
              <span key={index} className="relative">
                <span className="text-transparent">{run.text}</span>
                <span className="absolute inset-0 text-center font-bold text-[color:var(--blue)]">•</span>
              </span>
            ) : (
              <span
                key={index}
                className={cn(
                  run.marker && 'text-[color:var(--t3)] opacity-40',
                  run.listMark && 'text-[color:var(--blue)]',
                  run.bold && !run.marker && '[-webkit-text-stroke:0.035em_currentColor]',
                  run.italic && !run.marker && 'italic',
                  run.tag && !run.marker && 'text-[color:var(--blue)]',
                )}
              >
                {run.text}
              </span>
            ),
          )}
          {row < lines.length - 1 ? '\n' : '\u200b'}
        </span>
      ))}
    </>
  );
}

/**
 * A textarea that shows its own formatting as you type: bold looks bold, italics lean, list markers turn into
 * bullets, @mentions and #topics go blue. The real textarea sits on top with transparent text, so typing,
 * selection, spellcheck, and the mention picker all behave natively.
 */
export const LiveTextarea = forwardRef<
  HTMLTextAreaElement,
  TextareaHTMLAttributes<HTMLTextAreaElement> & { value: string }
>(function LiveTextarea({ className, value, onScroll, ...props }, ref) {
  const mirror = useRef<HTMLDivElement>(null);
  return (
    <div className="relative">
      <div
        ref={mirror}
        aria-hidden
        className={cn(
          className,
          'pointer-events-none absolute inset-0 overflow-hidden whitespace-pre-wrap break-words [overflow-wrap:anywhere]',
        )}
      >
        <FormatMirror text={value} />
      </div>
      <textarea
        ref={ref}
        value={value}
        onScroll={(event) => {
          if (mirror.current) mirror.current.scrollTop = event.currentTarget.scrollTop;
          onScroll?.(event);
        }}
        className={cn(
          className,
          'relative block whitespace-pre-wrap break-words [overflow-wrap:anywhere] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden',
          'text-transparent caret-[color:var(--t1)] selection:bg-[color:var(--bb)] selection:text-transparent',
        )}
        {...props}
      />
    </div>
  );
});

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
  active = NO_FORMAT,
}: {
  onFormat: (action: FormatAction) => void;
  onEmoji: (emoji: string) => void;
  disabled?: boolean;
  active?: FormatState;
}) {
  const buttons: { action: FormatAction; label: string; icon: ReactNode }[] = [
    { action: 'bold', label: flockCopy.formatBold, icon: <Bold className="size-[18px]" aria-hidden /> },
    { action: 'italic', label: flockCopy.formatItalic, icon: <Italic className="size-[18px]" aria-hidden /> },
    { action: 'ul', label: flockCopy.formatBullets, icon: <List className="size-[18px]" aria-hidden /> },
    { action: 'ol', label: flockCopy.formatNumbers, icon: <ListOrdered className="size-[18px]" aria-hidden /> },
  ];
  return (
    <>
      {buttons.map((button) => (
        <ToolButton
          key={button.action}
          label={button.label}
          disabled={disabled}
          active={active[button.action]}
          aria-pressed={active[button.action]}
          onMouseDown={(event) => event.preventDefault()}
          onClick={() => onFormat(button.action)}
        >
          {button.icon}
        </ToolButton>
      ))}
      <EmojiPicker onPick={onEmoji} disabled={disabled} />
    </>
  );
}
