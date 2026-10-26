/** Helpers for library + Hatch curriculum: titles, Hatch notes, structured lesson body. */

import {
  lessonOutlineKindShort,
  lessonOutlineTitle,
  type OutlineLessonBlock,
} from '@/lib/curriculum/visibleLessons'

export type LessonContentSection = {
  type: 'heading' | 'paragraph' | 'bullets' | 'quiz' | 'example_card' | 'callout'
  title?: string
  text?: string
  items?: string[]
  meta?: string
}

function lessonKindName(blockType: string): string {
  const short = lessonOutlineKindShort(blockType)
  if (short === 'Intro') return 'Introduction'
  if (short === 'Learn') return 'Reading'
  if (short === 'Quiz') return 'Quiz'
  if (short === 'Practice') return 'Practice'
  if (short === 'Cert') return 'Certification'
  if (short === 'Done') return 'Completion'
  return short
}

export function lessonListPrimary(
  block: OutlineLessonBlock,
  index: number,
): string {
  return lessonOutlineTitle(block, index)
}

export function lessonListHint(
  block: { block_type: string; title?: string | null; content?: unknown },
): string | null {
  const raw = lessonDisplayTitle(block)
  const generic = raw === block.block_type.replace(/_/g, ' ')
  if (generic || raw.length < 16) return null
  return raw.length > 80 ? `${raw.slice(0, 77)}…` : raw
}

export function lessonDisplayTitle(block: {
  block_type: string
  title?: string | null
  content?: unknown
}): string {
  const titled = typeof block.title === 'string' ? block.title.trim() : ''
  if (titled) return titled
  const c = asRecord(block.content)
  const fromContent =
    pickString(c, ['title', 'question', 'scenarioTitle', 'promptText']) ??
    pickString(c?.profile as Record<string, unknown>, ['headline'])
  if (fromContent) return fromContent
  return block.block_type.replace(/_/g, ' ')
}

/** Stored on block JSON — used when regenerating with Hatch + Company Information. */
export function lessonHatchNotes(content: unknown): string {
  const c = asRecord(content)
  const note = c?.library_admin_context ?? c?.library_hatch_notes
  return typeof note === 'string' ? note.trim() : ''
}

/** @deprecated use lessonHatchNotes */
export const lessonAdminContext = lessonHatchNotes

/** Flat text fallback for search / simple displays. */
export function lessonPreviewText(content: unknown, blockType: string): string {
  const sections = extractLessonSections(content, blockType)
  return sections
    .map((s) => {
      const parts: string[] = []
      if (s.title) parts.push(s.title)
      if (s.text) parts.push(s.text)
      if (s.items?.length) parts.push(s.items.join('\n'))
      if (s.meta) parts.push(s.meta)
      return parts.join('\n')
    })
    .filter(Boolean)
    .join('\n\n')
}

/** Structured sections for read blocks, quizzes, DNA columns, cards, activities, etc. */
export function extractLessonSections(content: unknown, blockType: string): LessonContentSection[] {
  const c = asRecord(content)
  const t = blockType.toLowerCase()

  if (!c || Object.keys(c).length === 0) {
    return [
      {
        type: 'callout',
        text: 'No lesson body stored yet. Regenerate this lesson with Hatch to pull reading, quiz, and practice content from your Company Information.',
      },
    ]
  }

  const sections: LessonContentSection[] = []

  // Intro / overview screens
  if (t === 'intro') {
    const accent = pickString(c, ['titleAccent'])
    const mainTitle = pickString(c, ['title'])
    if (mainTitle) {
      const full = accent ? `${mainTitle} ${accent}` : mainTitle
      sections.push({ type: 'heading', text: full })
    }
    const subtitle = pickString(c, ['subtitle'])
    if (subtitle) sections.push({ type: 'paragraph', text: subtitle })
    const floor = pickString(c, ['floorLabel'])
    if (floor) sections.push({ type: 'paragraph', text: floor })
    const mission = pickString(c, ['missionTitle'])
    if (mission) sections.push({ type: 'heading', title: mission })

    const body = pickString(c, ['body'])
    if (body) sections.push({ type: 'paragraph', text: body })

    const whatYoullDo = stringArray(c.whatYoullDo)
    if (whatYoullDo.length) {
      sections.push({ type: 'bullets', title: "What you'll do", items: whatYoullDo })
    }

    const overview = asRecord(c.companyOverview)
    if (overview) {
      const learnHeading = pickString(overview, ['learnHeading'])
      const learnItems = stringArray(overview.learnItems)
      if (learnItems.length) {
        sections.push({
          type: 'bullets',
          title: learnHeading ?? "In this module, you'll learn",
          items: learnItems,
        })
      }
      const outcomesHeading = pickString(overview, ['outcomesHeading'])
      const outcomes = stringArray(overview.outcomes)
      if (outcomes.length) {
        sections.push({
          type: 'bullets',
          title: outcomesHeading ?? 'By the end of this module you should be able to',
          items: outcomes,
        })
      }
      const certIntro = pickString(overview, ['certificationIntro'])
      if (certIntro) {
        sections.push({
          type: 'heading',
          title: pickString(overview, ['certificationHeading']) ?? 'Certification preview',
          text: certIntro,
        })
      }
      const certCriteria = stringArray(overview.certificationCriteria)
      if (certCriteria.length) {
        sections.push({
          type: 'bullets',
          title:
            pickString(overview, ['certificationCriteriaHeading']) ?? 'Hatch will evaluate',
          items: certCriteria,
        })
      }
    }

    const objectives = c.objectives
    if (Array.isArray(objectives) && objectives.length) {
      const items = objectives
        .map((o) => {
          const row = asRecord(o)
          const text = pickString(row, ['text'])
          const num = pickString(row, ['num'])
          if (text && num) return `${num} ${text}`
          return text
        })
        .filter((x): x is string => Boolean(x))
      if (items.length) {
        sections.push({ type: 'bullets', title: 'Objectives', items })
      }
    }

    const reward = asRecord(c.reward)
    if (reward) {
      const rewardText = pickString(reward, ['text'])
      const rewardLabel = pickString(reward, ['label'])
      if (rewardText) {
        sections.push({
          type: 'callout',
          text: rewardLabel ? `${rewardLabel}: ${rewardText}` : rewardText,
        })
      }
    }
  }

  const contentTitle = pickString(c, ['title'])
  if (contentTitle && t !== 'intro' && !t.startsWith('read_company')) {
    const lessonLabel = pickString(c, ['lessonLabel'])
    sections.push({
      type: 'heading',
      title: lessonLabel ?? 'Lesson',
      text: contentTitle,
    })
  }

  // sections_lesson format (modules 5–13 reads)
  if (Array.isArray(c.sections)) {
    for (const sec of c.sections) {
      const row = asRecord(sec)
      if (!row) continue
      const heading = pickString(row, ['heading'])
      if (heading) sections.push({ type: 'heading', text: heading })
      const secBody = pickString(row, ['body'])
      if (secBody) sections.push({ type: 'paragraph', text: secBody })
      if (Array.isArray(row.items) && row.items.length) {
        const labeled = row.items
          .map((x) => (typeof x === 'string' ? x.trim() : ''))
          .filter(Boolean)
        if (labeled.length) {
          sections.push({ type: 'bullets', items: labeled })
        }
      }
    }
  }

  // Company Information / generator multi-column reads ({ body } or { text })
  if (Array.isArray(c.columns)) {
    for (const col of c.columns) {
      const row = asRecord(col)
      if (!row) continue
      const heading = pickString(row, ['heading', 'title', 'label', 'name'])
      if (heading) sections.push({ type: 'heading', title: heading })
      const body = pickString(row, ['body', 'text', 'copy', 'content'])
      if (body) sections.push({ type: 'paragraph', text: body })
      pushLabeledItems(sections, row, 'introduceLabel', 'introduceItems')
      pushLabeledItems(sections, row, 'explainLabel', 'explainItems')
      pushLabeledItems(sections, row, 'focusLabel', 'focusItems')
    }
  }

  // Example / KPI cards (DNA examples + generator {title,text} / {title,body})
  if (Array.isArray(c.cards) && c.cards.length) {
    for (const card of c.cards) {
      const row = asRecord(card)
      if (!row) continue

      const topic = pickString(row, ['topic', 'title', 'heading', 'label', 'name'])
      const q = pickString(row, ['prospectQuestion', 'question'])
      const good =
        pickString(row, ['goodResponse', 'good', 'good_response', 'say_this', 'sayThis']) ??
        ''
      const bad =
        pickString(row, ['badResponse', 'bad', 'bad_response', 'not_this', 'notThis']) ?? ''
      const body = pickString(row, ['body', 'text', 'copy', 'content'])

      if (q || good || bad) {
        const lines: string[] = []
        if (q) lines.push(`Prospect: ${q}`)
        if (good) lines.push(`Strong response: ${good}`)
        if (bad) lines.push(`Weak response: ${bad}`)
        const goodWhy = stringArray(row.goodWhyItems)
        const badWhy = stringArray(row.badWhyItems)
        if (goodWhy.length) lines.push(`Why it works: ${goodWhy.join(' · ')}`)
        if (badWhy.length) lines.push(`Why it fails: ${badWhy.join(' · ')}`)
        sections.push({
          type: 'example_card',
          title: topic ?? 'Example',
          text: lines.join('\n\n'),
        })
        continue
      }

      if (body) {
        sections.push({
          type: 'heading',
          title: topic ?? undefined,
          text: body,
        })
      } else if (topic) {
        sections.push({ type: 'paragraph', text: topic })
      }
    }
  }

  // Mission / values read
  const learningItems = stringArray(c.learningContentItems)
  if (learningItems.length) {
    sections.push({ type: 'bullets', title: 'You will learn', items: learningItems })
  }

  const body = pickString(c, ['body', 'text', 'message', 'instruction', 'scenarioBrief', 'copy'])
  if (body) sections.push({ type: 'paragraph', text: body })

  const whatYoullDo = stringArray(c.whatYoullDo)
  if (whatYoullDo.length) {
    sections.push({ type: 'bullets', title: "What you'll do", items: whatYoullDo })
  }

  // Read paragraphs / blocks / concepts
  const paragraphs = c.paragraphs
  if (Array.isArray(paragraphs)) {
    for (const p of paragraphs) {
      if (typeof p === 'string' && p.trim()) {
        sections.push({ type: 'paragraph', text: p.trim() })
      }
    }
  }

  const blocks = c.blocks
  if (Array.isArray(blocks)) {
    for (const b of blocks) {
      const row = asRecord(b)
      if (!row) continue
      const bType = typeof row.type === 'string' ? row.type : 'paragraph'
      const text = pickString(row, ['content', 'text', 'body'])
      if (!text) continue
      if (bType === 'heading' || bType === 'h2') {
        sections.push({ type: 'heading', text })
      } else {
        sections.push({ type: 'paragraph', text })
      }
    }
  }

  const concepts = c.concepts
  if (Array.isArray(concepts)) {
    for (const item of concepts) {
      const row = asRecord(item)
      if (!row) continue
      const title = pickString(row, ['title', 'heading'])
      const desc = pickString(row, ['body', 'description', 'content'])
      if (title && desc) {
        sections.push({ type: 'heading', title, text: desc })
      } else if (desc) {
        sections.push({ type: 'paragraph', text: desc })
      } else if (title) {
        sections.push({ type: 'paragraph', text: title })
      }
    }
  }

  // Quiz — single or multiple questions
  if (Array.isArray(c.questions)) {
    c.questions.forEach((q, i) => {
      const row = asRecord(q)
      if (!row) return
      sections.push(...quizSectionsFromRow(row, `Question ${i + 1}`))
    })
  } else if (t.includes('quiz') || pickString(c, ['question'])) {
    sections.push(...quizSectionsFromRow(c, 'Quiz'))
  }

  // Flashcards
  if (Array.isArray(c.cards) && !t.includes('example')) {
    for (const card of c.cards) {
      const row = asRecord(card)
      if (!row) continue
      const front = pickString(row, ['front', 'question', 'prompt'])
      const back = pickString(row, ['back', 'answer', 'content'])
      if (front || back) {
        sections.push({
          type: 'example_card',
          title: front ?? 'Card',
          text: back ?? '',
        })
      }
    }
  }

  // Practice activities — rounds
  if (Array.isArray(c.rounds)) {
    c.rounds.forEach((round, i) => {
      const row = asRecord(round)
      if (!row) return
      const scenario = pickString(row, ['scenario', 'initialSurface', 'prompt'])
      if (scenario) {
        sections.push({ type: 'heading', title: `Round ${i + 1}`, text: scenario })
      }
    })
  }

  if (t.includes('assessment') && !sections.length) {
    const scenario = pickString(c, ['scenarioTitle', 'scenarioBrief'])
    const prospect = pickString(c, ['prospectName', 'prospectRole'])
    if (scenario) sections.push({ type: 'paragraph', text: scenario })
    if (prospect) sections.push({ type: 'paragraph', text: `Prospect: ${prospect}` })
    const objectives = stringArray(c.objectives)
    if (objectives.length) {
      sections.push({ type: 'bullets', title: 'Objectives', items: objectives })
    }
  }

  if (t === 'complete') {
    const msg = pickString(c, ['message', 'body', 'title'])
    if (msg) sections.push({ type: 'paragraph', text: msg })
  }

  // Checkpoint / note fields
  if (pickString(c, ['promptText'])) {
    sections.push({ type: 'paragraph', text: pickString(c, ['promptText'])! })
  }
  if (Array.isArray(c.fields)) {
    for (const f of c.fields) {
      const row = asRecord(f)
      const label = pickString(row, ['label', 'title'])
      if (label) sections.push({ type: 'bullets', title: label, items: [pickString(row, ['placeholder']) ?? ''] })
    }
  }

  if (sections.length === 0) {
    const raw = JSON.stringify(c, null, 2)
    if (raw.length > 2 && raw.length < 8000) {
      sections.push({
        type: 'callout',
        text: 'This lesson uses a custom interactive format in Hatch. Open Edit with Hatch AI to view or edit the full experience.',
      })
    } else {
      sections.push({
        type: 'callout',
        text: 'Lesson content is empty or uses a format not shown here. Regenerate with Hatch to rebuild from Company Information.',
      })
    }
  }

  return sections
}

function quizSectionsFromRow(row: Record<string, unknown>, label: string): LessonContentSection[] {
  const out: LessonContentSection[] = []
  const question = pickString(row, ['question', 'scenario'])
  if (question) out.push({ type: 'heading', title: label, text: question })
  const options = stringArray(row.options)
  if (options.length) {
    const correct = typeof row.correctIndex === 'number' ? row.correctIndex : 0
    out.push({
      type: 'quiz',
      items: options.map((o, i) => `${i === correct ? '✓ ' : ''}${o}`),
      meta: pickString(row, ['feedbackRight', 'feedbackWrong']) ?? undefined,
    })
  }
  return out
}

function pushLabeledItems(
  sections: LessonContentSection[],
  row: Record<string, unknown>,
  labelKey: string,
  itemsKey: string,
) {
  const items = stringArray(row[itemsKey])
  if (!items.length) return
  const label = pickString(row, [labelKey]) ?? itemsKey.replace('Items', '')
  sections.push({ type: 'bullets', title: label.replace(/:$/, ''), items })
}

function stringArray(v: unknown): string[] {
  if (!Array.isArray(v)) return []
  return v
    .filter((x): x is string => typeof x === 'string' && x.trim().length > 0)
    .map((x) => x.trim())
}

function asRecord(v: unknown): Record<string, unknown> | null {
  if (typeof v === 'string') {
    try {
      const parsed = JSON.parse(v) as unknown
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>
      }
    } catch {
      return null
    }
  }
  return v && typeof v === 'object' && !Array.isArray(v) ? (v as Record<string, unknown>) : null
}

function pickString(obj: Record<string, unknown> | null | undefined, keys: string[]): string | null {
  if (!obj) return null
  for (const k of keys) {
    const v = obj[k]
    if (typeof v === 'string' && v.trim()) return v.trim()
  }
  return null
}
