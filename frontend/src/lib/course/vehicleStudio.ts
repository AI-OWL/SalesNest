import {
  ACCORD_2026_TRIMS,
  ACCORD_2026_YEAR_COMPARE,
  isAccord2026Blueprint,
} from '@/fixtures/accord-2026.blueprint'
import { ACCORD_2026_WATCH, attachAccordStudioLesson } from '@/lib/course/accordStudio'
import type { CourseBlueprint, CourseLesson, VehicleTrim } from '@/types/course-blueprint'

const OUTDATED_SPORT_COPY: Array<[RegExp, string]> = [
  [/Sport Hybrid has cloth seats without heated seats\.?/gi, 'Sport Hybrid has heated cloth seats. Leather starts at EX-L.'],
  [/cloth seats without heated seats/gi, 'heated cloth seats'],
  [/cloth, no heated seats/gi, 'heated cloth seats; leather starts at EX-L'],
  [/Sport Hybrid does not include heated seats\.?/gi, 'Sport Hybrid includes heated front seats. Leather starts at EX-L.'],
  [/Claiming Sport Hybrid includes heated seats/gi, 'Claiming Sport Hybrid includes leather seats'],
]

function rewriteCopy(value: string, accord2026: boolean): string {
  if (!accord2026) return value
  return OUTDATED_SPORT_COPY.reduce((text, [pattern, replacement]) => text.replace(pattern, replacement), value)
}

function rewriteLesson(lesson: CourseLesson, accord2026: boolean): CourseLesson {
  if (!accord2026) return lesson
  const rewritten = {
    ...lesson,
    learn: {
      ...lesson.learn,
      headline: rewriteCopy(lesson.learn.headline, true),
      body: rewriteCopy(lesson.learn.body, true),
      keyPoints: lesson.learn.keyPoints.map((point) => rewriteCopy(point, true)),
      guidedHints: lesson.learn.guidedHints.map((hint) => rewriteCopy(hint, true)),
    },
    podcastBrief: {
      ...lesson.podcastBrief,
      scriptSegments: lesson.podcastBrief.scriptSegments.map((segment) => rewriteCopy(segment, true)),
    },
    flashcards: lesson.flashcards.map((card) => ({
      ...card,
      front: rewriteCopy(card.front, true),
      back: rewriteCopy(card.back, true),
    })),
    test: {
      ...lesson.test,
      questions: lesson.test.questions.map((question) => {
        const prompt = rewriteCopy(question.prompt, true)
        if (/sport hybrid heated seats/i.test(question.prompt)) {
          return {
            ...question,
            prompt: 'Sport Hybrid heated seats:',
            choices: ['Standard heated front seats, cloth upholstery', 'Leather seats with ventilation', 'Not included'],
            correctIndex: 0,
            explanation:
              'Honda’s 2026 spec sheet lists heated front seats on Sport Hybrid. Leather starts at EX-L; ventilated seats are Touring.',
          }
        }
        return {
          ...question,
          prompt,
          choices: question.choices.map((choice) => rewriteCopy(choice, true)),
          explanation: rewriteCopy(question.explanation, true),
        }
      }),
    },
    practice: {
      ...lesson.practice,
      openingLine: rewriteCopy(lesson.practice.openingLine, true),
      criticalFailRules: lesson.practice.criticalFailRules.map((rule) => rewriteCopy(rule, true)),
    },
  }
  return attachAccordStudioLesson(rewritten, true)
}

export function attachVehicleStudio(blueprint: CourseBlueprint): CourseBlueprint {
  const accord2026 = isAccord2026Blueprint(blueprint) && blueprint.status !== 'upcoming_unverified'
  const trims = blueprint.trims?.length ? blueprint.trims : accord2026 ? ACCORD_2026_TRIMS : []
  const yearCompare = blueprint.yearCompare || (accord2026 ? ACCORD_2026_YEAR_COMPARE : null)
  return {
    ...blueprint,
    trims,
    yearCompare,
    watchLinks:
      accord2026 && (blueprint.watchLinks?.length || 0) < ACCORD_2026_WATCH.length
        ? ACCORD_2026_WATCH
        : blueprint.watchLinks?.length
          ? blueprint.watchLinks
          : [],
    modules: blueprint.modules.map((mod) => ({
      ...mod,
      lessons: mod.lessons.map((lesson) => rewriteLesson(lesson, accord2026)),
    })),
  }
}

export function trimKey(trim: VehicleTrim, index: number): string {
  return trim.id || trim.name || `trim-${index}`
}

export function formatMsrp(value?: number | null): string {
  return typeof value === 'number' ? `$${value.toLocaleString('en-US')}` : 'Unconfirmed'
}

export function msrpDelta(current?: number | null, prior?: number | null): string | null {
  if (typeof current !== 'number' || typeof prior !== 'number') return null
  const delta = current - prior
  if (delta === 0) return 'Same MSRP as last year'
  const sign = delta > 0 ? '+' : '−'
  return `${sign}$${Math.abs(delta).toLocaleString('en-US')} vs last year`
}

const SHORT_MODULE_TITLES: Record<string, string> = {
  'pricing, incentives, and policy vault': 'Pricing and policy',
  'objections, demo, and next step': 'Objections and close',
  'buyer fit and competitors': 'Buyer fit',
}

export function shortModuleTitle(title: string, vehicleQuery: string): string {
  const query = vehicleQuery.trim()
  let next = title.trim()
  if (query && next.toLowerCase().startsWith(query.toLowerCase())) {
    next = next.slice(query.length).trim()
  }
  next = next.replace(/^[\s·:-]+/, '')
  if (!next) return title
  const mapped = SHORT_MODULE_TITLES[next.toLowerCase()]
  if (mapped) return mapped
  return next.charAt(0).toUpperCase() + next.slice(1)
}

export function displayLearnBody(body: string, disclosure?: string | null, hasStudio?: boolean): string {
  let text = body.trim()
  if (disclosure) {
    text = text.split(disclosure).join('').trim()
  }
  if (hasStudio) {
    const msrpHits = text.match(/\$\d{2,3},\d{3}/g) || []
    if (msrpHits.length >= 3) {
      return 'Pick a trim to see price, MPG, equipment, and what changed from last year. Confirm every claim on the VIN and window sticker.'
    }
  }
  return text.replace(/\n{3,}/g, '\n\n').trim()
}
