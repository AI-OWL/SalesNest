import type { CSSProperties, ReactNode } from 'react'
import { cn } from '@/lib/utils'

/**
 * Renders inline markers inserted by EditorStyleNotepad:
 * - `**bold**`
 * - `_italic_`
 * - `<u>underline</u>`
 *
 * Nested marks are supported (e.g. `**_bold italic_**`).
 * Escapes all other text so HTML outside `<u>` is never interpreted.
 */
export function renderInlineMarkup(text: string): ReactNode {
  if (!text) return null

  // Longest / most specific first so `**` wins over stray `*`, and `<u>` is captured whole.
  const pattern = /(\*\*[\s\S]+?\*\*|_[^_\n]+_|<u>[\s\S]*?<\/u>)/g
  const nodes: ReactNode[] = []
  let lastIndex = 0
  let match: RegExpExecArray | null
  let key = 0

  while ((match = pattern.exec(text)) !== null) {
    if (match.index > lastIndex) {
      nodes.push(text.slice(lastIndex, match.index))
    }

    const token = match[0]
    if (token.startsWith('**') && token.endsWith('**') && token.length >= 4) {
      nodes.push(
        <strong key={`b-${key++}`} className="font-semibold text-[color:var(--t1)]">
          {renderInlineMarkup(token.slice(2, -2))}
        </strong>,
      )
    } else if (token.startsWith('<u>') && token.endsWith('</u>')) {
      nodes.push(
        <u key={`u-${key++}`} className="underline underline-offset-2">
          {renderInlineMarkup(token.slice(3, -4))}
        </u>,
      )
    } else if (token.startsWith('_') && token.endsWith('_') && token.length >= 3) {
      nodes.push(
        <em key={`i-${key++}`} className="italic">
          {renderInlineMarkup(token.slice(1, -1))}
        </em>,
      )
    } else {
      nodes.push(token)
    }

    lastIndex = match.index + token.length
  }

  if (lastIndex < text.length) {
    nodes.push(text.slice(lastIndex))
  }

  return nodes.length === 1 ? nodes[0] : nodes
}

type StyledLine =
  | { kind: 'heading'; text: string }
  | { kind: 'bullet'; text: string }
  | { kind: 'number'; text: string; n: string }
  | { kind: 'empty' }
  | { kind: 'text'; text: string }

function splitRunOnBullets(text: string): string {
  if (!text.includes('·')) return text
  const parts = text
    .split(/\s*·\s*/)
    .map((p) => p.trim())
    .filter(Boolean)
  if (parts.length < 2) return text
  const looksLikeList = parts.every(
    (p) => p.length >= 20 || /[.!?]$/.test(p) || /^[A-Z]/.test(p),
  )
  if (!looksLikeList) return text
  return parts.map((p) => `• ${p.replace(/^\s*[•*-]\s+/, '')}`).join('\n')
}

function classifyLine(line: string): StyledLine {
  const heading = line.match(/^#{1,2}\s+(.*)$/)
  if (heading) return { kind: 'heading', text: heading[1] }

  const bullet = line.match(/^[•*-]\s+(.*)$/)
  if (bullet) return { kind: 'bullet', text: bullet[1] }

  const numbered = line.match(/^(\d+)\.\s+(.*)$/)
  if (numbered) return { kind: 'number', text: numbered[2], n: numbered[1] }

  if (!line.trim()) return { kind: 'empty' }
  return { kind: 'text', text: line }
}

/**
 * Block + inline rendering for notepad markers: H2 (`## `), bullets, numbers,
 * plus bold / italic / underline inside each line.
 */
export function renderStyledBlock(
  text: string,
  opts?: { className?: string; style?: CSSProperties },
): ReactNode {
  if (!text) return null

  const lines = splitRunOnBullets(text).split('\n')
  const nodes: ReactNode[] = []
  let paraBuf: string[] = []
  let listBuf: StyledLine[] = []
  let key = 0

  const flushPara = () => {
    if (!paraBuf.length) return
    const para = paraBuf.join('\n').trim()
    paraBuf = []
    if (!para) return
    nodes.push(
      <p
        key={`p-${key++}`}
        className={cn('text-sn-base leading-[1.75] text-[color:var(--t1)]', opts?.className)}
        style={opts?.style}
      >
        {renderInlineMarkup(para)}
      </p>,
    )
  }

  const flushList = () => {
    if (!listBuf.length) return
    const items = listBuf
    listBuf = []
    const ordered = items[0]?.kind === 'number'
    const Tag = ordered ? 'ol' : 'ul'
    nodes.push(
      <Tag
        key={`l-${key++}`}
        className={cn(
          ordered ? 'list-decimal' : 'list-disc',
          'my-1 space-y-2 pl-5 text-sn-base leading-[1.75] text-[color:var(--t1)] marker:text-[color:var(--t3)]',
          opts?.className,
        )}
        style={opts?.style}
      >
        {items.map((item, i) =>
          item.kind === 'bullet' || item.kind === 'number' ? (
            <li key={i} className="pl-0.5">
              {renderInlineMarkup(item.text)}
            </li>
          ) : null,
        )}
      </Tag>,
    )
  }

  for (const line of lines) {
    const classified = classifyLine(line)

    if (classified.kind === 'heading') {
      flushPara()
      flushList()
      nodes.push(
        <h2
          key={`h-${key++}`}
          className="text-[1.05rem] font-semibold tracking-tight text-[color:var(--t1)] sm:text-[1.15rem]"
          style={opts?.style}
        >
          {renderInlineMarkup(classified.text)}
        </h2>,
      )
      continue
    }

    if (classified.kind === 'bullet' || classified.kind === 'number') {
      flushPara()
      if (listBuf.length && listBuf[0].kind !== classified.kind) flushList()
      listBuf.push(classified)
      continue
    }

    if (classified.kind === 'empty') {
      flushPara()
      flushList()
      continue
    }

    flushList()
    paraBuf.push(classified.text)
  }

  flushPara()
  flushList()
  if (nodes.length === 0) return null
  if (nodes.length === 1) return nodes[0]
  return <div className="space-y-4">{nodes}</div>
}
