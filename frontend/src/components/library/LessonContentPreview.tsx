'use client'

import { extractLessonSections } from '@/lib/library/libraryCurriculumContent'
import { cn } from '@/lib/utils'

type LessonContentPreviewProps = {
  content: unknown
  blockType: string
  className?: string
}

export function LessonContentPreview({ content, blockType, className }: LessonContentPreviewProps) {
  const sections = extractLessonSections(content, blockType)

  return (
    <div className={cn('space-y-4', className)}>
      {sections.map((section, i) => {
        if (section.type === 'heading' && section.text && !section.title) {
          return (
            <h4 key={i} className="text-sn-base font-semibold leading-snug text-[color:var(--t1)]">
              {section.text}
            </h4>
          )
        }
        if (section.type === 'heading' && section.title) {
          return (
            <div key={i} className="space-y-2">
              <h4 className="text-sn-sm font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                {section.title}
              </h4>
              {section.text ? (
                <p className="text-sn-base leading-relaxed text-[color:var(--t2)]">{section.text}</p>
              ) : null}
            </div>
          )
        }
        if (section.type === 'paragraph') {
          return (
            <p key={i} className="text-sn-base leading-[1.7] text-[color:var(--t2)] whitespace-pre-wrap">
              {section.text}
            </p>
          )
        }
        if (section.type === 'bullets' && section.items?.length) {
          return (
            <div key={i}>
              {section.title ? (
                <p className="mb-2 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">
                  {section.title}
                </p>
              ) : null}
              <ul className="list-disc space-y-1.5 pl-5 text-sn-base leading-relaxed text-[color:var(--t2)]">
                {section.items.map((item, j) => (
                  <li key={j}>{item}</li>
                ))}
              </ul>
            </div>
          )
        }
        if (section.type === 'quiz' && section.items?.length) {
          return (
            <div key={i} className="rounded-xl bg-[color:var(--bg)] p-4">
              <p className="mb-2 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--a)]">
                Answer choices
              </p>
              <ul className="space-y-2 text-sn-base text-[color:var(--t2)]">
                {section.items.map((item, j) => (
                  <li key={j} className={item.startsWith('✓') ? 'font-medium text-[color:var(--g)]' : ''}>
                    {item}
                  </li>
                ))}
              </ul>
            </div>
          )
        }
        if (section.type === 'example_card') {
          return (
            <div
              key={i}
              className="rounded-xl bg-[color:var(--bg)] p-4 ring-1 ring-[color:var(--line)]/40"
            >
              {section.title ? (
                <p className="mb-2 text-sn-sm font-semibold text-[color:var(--t1)]">{section.title}</p>
              ) : null}
              {section.text ? (
                <p className="whitespace-pre-wrap text-sn-base leading-relaxed text-[color:var(--t2)]">
                  {section.text}
                </p>
              ) : null}
            </div>
          )
        }
        if (section.type === 'callout') {
          return (
            <p key={i} className="rounded-lg bg-[color:var(--bt)]/30 px-4 py-3 text-sn-base leading-relaxed text-[color:var(--t2)]">
              {section.text}
            </p>
          )
        }
        return null
      })}
    </div>
  )
}
