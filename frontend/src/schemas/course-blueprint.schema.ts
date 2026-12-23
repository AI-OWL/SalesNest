import { z } from 'zod'

const rubricWeightsSchema = z
  .object({
    factAccuracy: z.number(),
    benefitMapping: z.number(),
    suitability: z.number(),
    clarity: z.number(),
    objectionHandling: z.number(),
  })
  .refine(
    (w) =>
      w.factAccuracy + w.benefitMapping + w.suitability + w.clarity + w.objectionHandling === 100,
    { message: 'rubricWeights must sum to 100' },
  )

const flashcardSchema = z.object({
  id: z.string(),
  front: z.string(),
  back: z.string(),
  category: z.enum(['spec', 'trap', 'policy', 'competitor']),
  policyRef: z.string().nullable().optional(),
  srs: z.object({
    reps: z.number(),
    intervalDays: z.number(),
    easeFactor: z.number(),
    dueAt: z.string(),
  }),
})

const lessonSchema = z.object({
  id: z.string(),
  title: z.string(),
  durationMinutes: z.number(),
  repModes: z.array(z.enum(['new_hire', 'existing_rep'])),
  learn: z.object({
    headline: z.string(),
    body: z.string(),
    keyPoints: z.array(z.string()),
    guidedHints: z.array(z.string()),
    citations: z.array(z.string()),
  }),
  visualExplorer: z
    .object({
      exteriorUrl: z.string().nullable().optional(),
      interiorUrl: z.string().nullable().optional(),
      detailUrl: z.string().nullable().optional(),
      engineUrl: z.string().nullable().optional(),
      caption: z.string().nullable().optional(),
      sourceUrl: z.string().nullable().optional(),
      verifiedAt: z.string().nullable().optional(),
      hotspots: z.array(
        z.object({
          id: z.string(),
          xPct: z.number(),
          yPct: z.number(),
          label: z.string(),
          benefit: z.string(),
          policyRef: z.string().nullable().optional(),
          angle: z.enum(['exterior', 'interior', 'detail', 'engine']).nullable().optional(),
        }),
      ),
      vinFallback: z.string(),
    })
    .nullable()
    .optional(),
  podcastBrief: z.object({
    title: z.string(),
    audioUrl: z.string().nullable().optional(),
    scriptSegments: z.array(z.string()),
  }),
  flashcards: z.array(flashcardSchema),
  test: z.object({
    passScore: z.number(),
    questions: z.array(
      z.object({
        id: z.string(),
        prompt: z.string(),
        choices: z.array(z.string()).min(2),
        correctIndex: z.number(),
        explanation: z.string(),
        policyRef: z.string().nullable().optional(),
      }),
    ),
  }),
  practice: z.object({
    channel: z.enum(['walk_in', 'phone', 'sms', 'voice_roleplay']),
    persona: z.string(),
    openingLine: z.string(),
    guardrails: z.array(z.string()),
    criticalFailRules: z.array(z.string()),
    rubricWeights: rubricWeightsSchema,
    policyRefs: z.array(z.string()),
  }),
  explainers: z
    .array(
      z.object({
        topic: z.string(),
        title: z.string(),
        techTerm: z.string(),
        plainTalk: z.string(),
        customerLine: z.string(),
      }),
    )
    .optional(),
  watchLinks: z
    .array(
      z.object({
        title: z.string(),
        url: z.string(),
        videoId: z.string(),
        source: z.string(),
        why: z.string(),
        topics: z.array(z.string()).optional(),
      }),
    )
    .optional(),
  faqs: z
    .array(
      z.object({
        kind: z.enum(['faq', 'objection']),
        question: z.string(),
        answer: z.string(),
        sayThis: z.string().nullable().optional(),
      }),
    )
    .optional(),
})

export const courseBlueprintSchema = z.object({
  id: z.string(),
  tenantId: z.string(),
  vehicleQuery: z.string(),
  modelYear: z.number().nullable().optional(),
  make: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  status: z.enum(['draft', 'verified', 'upcoming_unverified']),
  policyVaultVersion: z.string(),
  groundingSources: z.array(z.any()),
  modules: z
    .array(
      z.object({
        id: z.string(),
        code: z.string(),
        title: z.string(),
        objective: z.string(),
        skillTags: z.array(z.string()),
        lessons: z.array(lessonSchema).min(2),
      }),
    )
    .min(1),
  spacedReinforcement: z.array(z.any()),
  disclosure: z.string().nullable().optional(),
  trims: z
    .array(
      z.object({
        id: z.string().optional(),
        name: z.string(),
        msrp: z.number().nullable().optional(),
        priorMsrp: z.number().nullable().optional(),
        powertrain: z.string().nullable().optional(),
        mpg: z.string().nullable().optional(),
        priorMpg: z.string().nullable().optional(),
        seating: z.string().nullable().optional(),
        wheels: z.string().nullable().optional(),
        priorWheels: z.string().nullable().optional(),
        screen: z.string().nullable().optional(),
        priorScreen: z.string().nullable().optional(),
        notes: z.string().nullable().optional(),
        features: z.array(z.string()).optional(),
        notIncluded: z.array(z.string()).optional(),
        sayThis: z.string().nullable().optional(),
        yearChanges: z.array(z.string()).optional(),
      }),
    )
    .optional(),
  yearCompare: z
    .object({
      currentYear: z.number(),
      priorYear: z.number(),
      verifiedAt: z.string().nullable().optional(),
      sourceUrls: z.array(z.string()).optional(),
      lineupChanges: z.array(
        z.object({
          title: z.string(),
          detail: z.string(),
          appliesTo: z.string().nullable().optional(),
        }),
      ),
    })
    .nullable()
    .optional(),
  watchLinks: z
    .array(
      z.object({
        title: z.string(),
        url: z.string(),
        videoId: z.string(),
        source: z.string(),
        why: z.string(),
        topics: z.array(z.string()).optional(),
      }),
    )
    .optional(),
})

export type CourseBlueprintInput = z.infer<typeof courseBlueprintSchema>
