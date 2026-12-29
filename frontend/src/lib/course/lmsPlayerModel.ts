import type { CourseBlueprint, CourseLesson, YearCompare, YearCompareChange } from '@/types/course-blueprint'
import {
  LAB_IDS,
  STEP_LABELS,
  type HighlightCard,
  type LabId,
  type PlayerCourse,
  type PlayerModule,
  type QuizQuestion,
} from '@/lib/course-schema'
import {
  blanksForModule,
  highlightsForModule,
  matchesForModule,
  objectionsForModule,
  questionsForModule,
  roleplayForModule,
} from '@/lib/course/lmsModuleContent'
import { isAccord2026Blueprint } from '@/fixtures/accord-2026.blueprint'
import { ACCORD_2026_PHOTOS } from '@/lib/course/accordStudio'

const MODULE_META: { title: string; objective: string; labId: LabId }[] = [
  { title: 'Product Overview & Positioning', objective: 'Place this vehicle in the lineup and name only verified year-over-year changes.', labId: 'yoy_compare' },
  { title: 'Exterior Design & Walkaround', objective: 'Walk the exterior with official views and confirm equipment on the VIN.', labId: 'exterior_3d_viewer' },
  { title: 'Powertrains & Performance', objective: 'Quote powertrain and MPG from verified trim facts.', labId: 'powertrain_mpg' },
  { title: 'Interior, Comfort & Space', objective: 'Describe cabin equipment without promising features this sticker does not list.', labId: 'interior_gallery' },
  { title: 'Technology & Connectivity', objective: 'Show screens and connectivity as they apply to the selected trim.', labId: 'infotainment_toggle' },
  { title: 'Safety & Honda Sensing', objective: 'Explain standard safety tech and flag trim-only assists.', labId: 'safety_explorer' },
  { title: 'Trim Walk-Up & Pricing', objective: 'Move the buyer through the published trim ladder with verified step-ups.', labId: 'trim_matrix' },
  { title: 'Competitive Landscape', objective: 'Match the vehicle to the buyer without inventing competitor numbers.', labId: 'competitor_matrix' },
  { title: 'Handling Customer Objections', objective: 'Handle price, payment, and equipment pushback with verified facts.', labId: 'objection_accordion' },
  { title: 'Demo Flow, Numbers, EMI & Closing', objective: 'Estimate a payment, keep tax and VIN disclaimers, and lock the next step.', labId: 'emi_calculator' },
]

function allLessons(blueprint: CourseBlueprint): CourseLesson[] {
  return blueprint.modules.flatMap((mod) => mod.lessons)
}

function pickLessons(blueprint: CourseBlueprint, index: number): CourseLesson[] {
  const lessons = allLessons(blueprint)
  if (!lessons.length) return []
  const buckets: CourseLesson[][] = Array.from({ length: 10 }, () => [])
  lessons.forEach((lesson, i) => {
    buckets[Math.min(9, Math.floor((i * 10) / lessons.length))].push(lesson)
  })
  const preferred = buckets[index]
  if (preferred.length) return preferred
  return [lessons[Math.min(lessons.length - 1, index % lessons.length)]]
}

function unique(values: string[]): string[] {
  const seen = new Set<string>()
  const out: string[] = []
  for (const value of values) {
    const text = value.trim()
    if (!text || seen.has(text)) continue
    seen.add(text)
    out.push(text)
  }
  return out
}

function domainFromUrl(url?: string | null): string | null {
  if (!url) return null
  try {
    return new URL(url).hostname.replace(/^www\./, '')
  } catch {
    return null
  }
}

function verifyLabel(blueprint: CourseBlueprint): boolean {
  return blueprint.status !== 'upcoming_unverified'
}

function money(value?: number | null): string | null {
  return typeof value === 'number' ? `$${value.toLocaleString('en-US')}` : null
}

function firstSentence(value: string): string {
  const text = value.replace(/\s+/g, ' ').trim()
  const match = text.match(/^[^.!?]+[.!?]?/)
  return (match?.[0] || text).trim()
}

function sentences(value: string): string[] {
  return value
    .replace(/\s+/g, ' ')
    .trim()
    .split(/(?<=[.!?])\s+/)
    .map((item) => item.replace(/[.!?]$/, '').trim())
    .filter(Boolean)
}

function stripProvenance(value: string): string {
  return value
    .replace(/https?:\/\/\S+/gi, '')
    .replace(/\b(?:www\.)?(?:automobiles\.)?honda\.com\b/gi, '')
    .replace(/\bHonda News(?: pricing)?\b/gi, 'last year')
    .replace(/\bversus last year last year\b/gi, 'versus last year')
    .replace(/\s{2,}/g, ' ')
    .trim()
}

function readableSpec(value: string): string {
  return value.replace(/(\d+(?:\.\d+)?)\s*-?\s*in(?:ch(?:es)?)?\.?/gi, '$1 in.').replace(/\s+/g, ' ').trim()
}

function combinedMpg(value: string): number | null {
  const nums = value
    .split(/[^\d.]+/)
    .map((part) => Number(part))
    .filter((num) => Number.isFinite(num) && num > 0)
  return nums.length ? nums[nums.length - 1] : null
}

function horsepower(value: string): number | null {
  const match = value.match(/(\d+)\s*hp/i)
  return match ? Number(match[1]) : null
}

function courseSpecs(blueprint: CourseBlueprint): PlayerCourse['specs'] {
  const trims = blueprint.trims || []
  const prices = trims.map((trim) => trim.msrp).filter((value): value is number => typeof value === 'number')
  const combined = unique(
    trims
      .map((trim) => (trim.mpg ? combinedMpg(trim.mpg) : null))
      .filter((value): value is number => typeof value === 'number')
      .map(String),
  ).map(Number)
  const hp = unique(
    trims
      .map((trim) => (trim.powertrain ? horsepower(trim.powertrain) : null))
      .filter((value): value is number => typeof value === 'number')
      .map(String),
  ).map(Number)
  const screens = unique(
    trims
      .map((trim) => {
        const raw = readableSpec(trim.screen || '')
        const size = raw.match(/(\d+(?:\.\d+)?)\s*in/)
        return size ? `${size[1]} in.` : raw
      })
      .filter(Boolean),
  )
  const specs: PlayerCourse['specs'] = []
  if (prices.length) {
    specs.push({
      label: 'Starting MSRP',
      value: money(Math.min(...prices)) || 'Confirm on sticker',
      kind: 'price',
    })
  }
  if (combined.length) {
    specs.push({
      label: 'Combined MPG',
      value: combined.length === 1 ? String(combined[0]) : `${Math.min(...combined)} to ${Math.max(...combined)}`,
      kind: 'mpg',
    })
  }
  if (hp.length) {
    specs.push({
      label: 'Power',
      value: hp.length === 1 ? `${hp[0]} hp` : `${Math.min(...hp)} or ${Math.max(...hp)} hp`,
      kind: 'power',
    })
  } else if (trims.some((trim) => trim.powertrain)) {
    specs.push({
      label: 'Powertrain',
      value: `${unique(trims.map((trim) => trim.powertrain || '').filter(Boolean)).length} options`,
      kind: 'power',
    })
  }
  if (screens.length) {
    specs.push({
      label: 'Screen',
      value: screens.length === 1 ? screens[0] : `${screens[0]} or ${screens[screens.length - 1]}`,
      kind: 'screen',
    })
  }
  return specs
}

function heroImage(blueprint: CourseBlueprint): string | null {
  const explorer = allLessons(blueprint).find((lesson) => lesson.visualExplorer)?.visualExplorer
  if (explorer?.exteriorUrl || explorer?.interiorUrl) return explorer.exteriorUrl || explorer.interiorUrl || null
  if (isAccord2026Blueprint(blueprint)) return ACCORD_2026_PHOTOS.exteriorUrl || null
  return null
}

function yearChangeCard(change: YearCompareChange, compare: YearCompare, unverified: boolean): HighlightCard {
  const parts = sentences(stripProvenance(change.detail))
  const prior = String(compare.priorYear)
  const current = String(compare.currentYear)
  const thenPart = parts.find((part) => part.includes(prior))
  const nowPart = parts.find((part) => part.includes(current))
  const then = thenPart || undefined
  const now = nowPart || undefined
  const leftover = parts.filter((part) => part !== thenPart && part !== nowPart).join('. ')
  let body = leftover
  if (/msrp/i.test(change.title)) {
    body = 'Destination and fees stay extra.'
  }
  return {
    title: readableSpec(change.title),
    body: readableSpec(body || (!then && !now ? firstSentence(stripProvenance(change.detail)) : '')),
    then: /msrp/i.test(change.title) ? undefined : then ? readableSpec(then) : undefined,
    now: /msrp/i.test(change.title) ? 'Higher on every trim' : now ? readableSpec(now) : undefined,
    appliesTo: change.appliesTo || undefined,
    unverified,
    kind: 'change',
  }
}

function talkTrackFor(
  blueprint: CourseBlueprint,
  lessons: CourseLesson[],
  moduleIndex: number,
  preferLessonFacts = false,
): string {
  const lessonBody = lessons.map((lesson) => lesson.learn?.body?.trim()).find(Boolean)
  if (preferLessonFacts && lessonBody) return firstSentence(stripProvenance(lessonBody))
  const trimLine = blueprint.trims?.find((trim) => trim.sayThis)?.sayThis
  const explainer = lessons.flatMap((lesson) => lesson.explainers || []).find((item) => item.customerLine)?.customerLine
  const faq = lessons.flatMap((lesson) => lesson.faqs || []).find((item) => item.sayThis)?.sayThis
  const hint = lessons.flatMap((lesson) => lesson.learn.guidedHints || [])[0]
  const raw =
    (moduleIndex === 6 && trimLine) ||
    explainer ||
    faq ||
    trimLine ||
    lessonBody ||
    hint ||
    `Walk the ${blueprint.vehicleQuery} with the customer, then confirm every claim on this VIN.`
  return firstSentence(stripProvenance(raw))
}

function fallbackQuestions(blueprint: CourseBlueprint, moduleTitle: string): QuizQuestion[] {
  return questionsForModule(blueprint, 1, moduleTitle, [])
}

export function mapBlueprintToPlayerCourse(blueprint: CourseBlueprint, courseId: string): PlayerCourse {
  const unverified = !verifyLabel(blueprint)
  const source = blueprint.groundingSources.find((item) => item.sourceUrl) || blueprint.groundingSources[0]
  const photoSource = allLessons(blueprint).find((lesson) => lesson.visualExplorer?.sourceUrl)?.visualExplorer
  const sourceUrl = photoSource?.sourceUrl || source?.sourceUrl || blueprint.yearCompare?.sourceUrls?.[0] || null
  const syncedAt = photoSource?.verifiedAt || source?.verifiedAt || blueprint.yearCompare?.verifiedAt || null
  const lessons = allLessons(blueprint)

  const sourceModules = blueprint.modules.length
    ? blueprint.modules
    : MODULE_META.map((meta, idx) => ({
        id: `lms-m${idx + 1}`,
        title: meta.title,
        objective: meta.objective,
        skillTags: [] as string[],
        lessons: pickLessons(blueprint, idx),
      }))
  const modules: PlayerModule[] = sourceModules.map((source, idx) => {
    const meta = MODULE_META[idx] || MODULE_META[idx % MODULE_META.length]
    const moduleLessons = source.lessons?.length ? source.lessons : pickLessons(blueprint, idx)
    const heading = source.title || meta.title
    const objective = source.objective || meta.objective
    const preferLessonFacts = (source.skillTags || []).some((tag) => tag === 'admin' || tag === 'admin-edited')
    const yearCards =
      idx === 0 && blueprint.yearCompare?.lineupChanges?.length
        ? blueprint.yearCompare.lineupChanges.map((change) => yearChangeCard(change, blueprint.yearCompare!, unverified))
        : []
    const highlights = highlightsForModule(blueprint, idx + 1, moduleLessons, yearCards)
    const talk = talkTrackFor(blueprint, moduleLessons, idx, preferLessonFacts)
    const talkObjectionLevels = objectionsForModule(blueprint, idx + 1, moduleLessons, heading, preferLessonFacts)
    const questionBank = questionsForModule(blueprint, idx + 1, heading, highlights, preferLessonFacts)
    const matches = matchesForModule(blueprint, idx + 1, highlights, preferLessonFacts)
    const blanks = blanksForModule(blueprint, idx + 1, highlights, preferLessonFacts)
    const roleplay = roleplayForModule(blueprint, idx + 1, heading, talkObjectionLevels)

    return {
      id: source.id || `lms-m${idx + 1}`,
      index: idx + 1,
      title: heading,
      objective,
      durationMinutes: Math.max(8, moduleLessons.reduce((sum, lesson) => sum + (lesson.durationMinutes || 4), 0) || 12),
      labId: meta.labId,
      sourceLessonIds: moduleLessons.map((lesson) => lesson.id),
      steps: [
        {
          index: 0,
          label: STEP_LABELS[0],
          heading: idx === 0 && !preferLessonFacts ? `Know the ${blueprint.vehicleQuery}` : heading,
          summary: objective,
          highlights: highlights.length ? highlights : [{ title: heading, body: objective, unverified, kind: 'rule' }],
        },
        {
          index: 1,
          label: STEP_LABELS[1],
          heading: 'Say this on the lot',
          summary: 'Pick a difficulty. Practice the 10 objections shoppers ask most.',
          highlights: [],
          talkTrack: talk,
          talkObjections: talkObjectionLevels.easy,
          talkObjectionLevels,
        },
        {
          index: 2,
          label: STEP_LABELS[2],
          heading,
          summary: objective,
          highlights: [],
          labId: meta.labId,
        },
        {
          index: 3,
          label: STEP_LABELS[3],
          heading: 'Check what you can quote',
          summary: 'Quiz first, then matches and blanks. Score 80% to unlock role play.',
          highlights: highlights,
          questions: questionBank.slice(0, 5),
          questionBank,
          matches,
          blanks,
        },
        {
          index: 4,
          label: STEP_LABELS[4],
          heading: 'Handle the objections you just learned',
          summary: 'Role play this module, then review the score and analysis.',
          highlights: [],
          roleplay,
        },
      ],
    }
  })

  return {
    id: courseId,
    title: blueprint.vehicleQuery,
    brand: blueprint.make || blueprint.vehicleQuery.split(' ')[1] || 'OEM',
    model: blueprint.model || blueprint.vehicleQuery,
    year: blueprint.modelYear ?? null,
    status: blueprint.status,
    disclosure: blueprint.disclosure || null,
    sourceDomain: domainFromUrl(sourceUrl),
    sourceUrl,
    syncedAt,
    verifiedSpecs: !unverified,
    glbUrl: null,
    heroImageUrl: heroImage(blueprint),
    specs: courseSpecs(blueprint),
    modules,
    capstone: {
      questions: modules.map((mod, index) => {
        const question = mod.steps[3].questionBank?.[0] || mod.steps[3].questions?.[0] || fallbackQuestions(blueprint, mod.title)[0]
        return { ...question, id: `final-${index + 1}-${question.id}` }
      }),
      roleplay: {
        title: `${blueprint.vehicleQuery} lot conversation`,
        persona: 'A shopper comparing this vehicle with a competitor quote',
        openingLine: `I’m looking at the ${blueprint.vehicleQuery}. Another store said they can beat your numbers.`,
        goal: 'Discover the buyer’s use, quote only verified trim facts, handle the objection, and lock a next step.',
      },
    },
  }
}

export function labIdForModule(index: number): LabId {
  return LAB_IDS[Math.max(0, Math.min(LAB_IDS.length - 1, index))]
}
