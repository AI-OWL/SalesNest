'use client'

import { useEffect, useMemo, useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'
import {
  Armchair,
  Car,
  Gauge,
  Images,
  LayoutGrid,
  Monitor,
  Palette,
  Shield,
  Sparkles,
} from 'lucide-react'
import type { CourseBlueprint, VehicleTrim } from '@/types/course-blueprint'
import {
  STUDIO_TAB_LABEL,
  STUDIO_TABS,
  type ModelStudio,
  type StudioFeature,
  type StudioTab,
  colorsForTrim,
  studioTabForModule,
} from '@/lib/course/modelStudio'
import { formatMsrp } from '@/lib/course/vehicleStudio'
import { cn } from '@/lib/utils'

const STUDIO_TAB_ICON: Record<StudioTab, typeof Sparkles> = {
  intro: Sparkles,
  colors: Palette,
  gallery: Images,
  performance: Gauge,
  exterior: Car,
  interior: Armchair,
  technology: Monitor,
  sensing: Shield,
  trims: LayoutGrid,
}

function FeatureGrid({ items }: { items: StudioFeature[] }) {
  if (!items.length) {
    return <p className="text-sn-sm text-[color:var(--text-secondary)]">Confirm these details on this VIN and the window sticker.</p>
  }
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {items.map((item) => (
        <article key={item.title} className="overflow-hidden rounded-[14px] bg-[color:var(--s3)]">
          {item.image ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={item.image} alt="" className="h-36 w-full object-cover" />
          ) : null}
          <div className="p-3">
            <div className="flex flex-wrap items-center gap-1.5">
              <h3 className="text-sn-sm font-semibold text-[color:var(--t1)]">{item.title}</h3>
              {item.appliesTo ? (
                <span className="rounded-md bg-[color:var(--s3)] px-1.5 py-0.5 text-[11px] font-semibold text-[color:var(--t2)]">{item.appliesTo}</span>
              ) : null}
            </div>
            <p className="mt-1 text-sn-xs leading-relaxed text-[color:var(--text-secondary)]">{item.body}</p>
          </div>
        </article>
      ))}
    </div>
  )
}

function VideoGrid({ studio }: { studio: ModelStudio }) {
  if (!studio.videos.length) return null
  return (
    <div className="grid gap-3 md:grid-cols-2">
      {studio.videos.slice(0, 4).map((video) => (
        <article key={video.videoId} className="overflow-hidden rounded-[12px] border border-[color:var(--line2)] bg-[color:var(--s1)]">
          <div className="aspect-video bg-[color:var(--s3)]">
            <iframe
              title={video.title}
              src={`https://www.youtube.com/embed/${video.videoId}`}
              className="h-full w-full"
              allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture"
              allowFullScreen
            />
          </div>
          <div className="p-3">
            <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{video.title}</p>
            <p className="mt-1 text-sn-xs text-[color:var(--text-secondary)]">{video.why}</p>
          </div>
        </article>
      ))}
    </div>
  )
}

export function ModelStudioPanel({
  studio,
  blueprint,
  moduleIndex,
  selectedTrim,
  scoped = false,
}: {
  studio: ModelStudio
  blueprint: CourseBlueprint
  moduleIndex: number
  selectedTrim: VehicleTrim | null
  scoped?: boolean
}) {
  const reduceMotion = useReducedMotion()
  const [tab, setTab] = useState<StudioTab>(scoped ? studioTabForModule(moduleIndex) : 'intro')
  useEffect(() => {
    setTab(scoped ? studioTabForModule(moduleIndex) : 'intro')
  }, [moduleIndex, scoped])
  const colors = colorsForTrim(studio, selectedTrim?.id || null)
  const videos = useMemo(() => {
    const topic =
      tab === 'exterior' || tab === 'colors' || tab === 'gallery'
        ? 'exterior'
        : tab === 'interior'
          ? 'interior'
          : tab === 'performance'
            ? 'engine'
            : 'plain'
    const matched = studio.videos.filter((video) => !video.topics?.length || video.topics.includes(topic))
    return matched.length ? matched : studio.videos
  }, [studio.videos, tab])

  return (
    <section className="space-y-3">
      {scoped ? null : (
        <div className="space-y-2">
          <div>
            <p className="text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">Vehicle details</p>
            <p className="mt-1 text-sn-sm text-[color:var(--t2)]">
              Open a topic to see the verified facts for this vehicle. Confirm every claim on this VIN.
            </p>
          </div>
          <div className="flex gap-1 overflow-x-auto pb-1">
            {STUDIO_TABS.map((item) => {
              const Icon = STUDIO_TAB_ICON[item]
              return (
                <button
                  key={item}
                  type="button"
                  onClick={() => setTab(item)}
                  className={cn(
                    'inline-flex shrink-0 items-center gap-1.5 rounded-full px-3 py-1.5 text-sn-xs font-semibold transition-colors',
                    tab === item
                      ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                      : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
                  )}
                >
                  <Icon className="size-3.5" />
                  {STUDIO_TAB_LABEL[item]}
                </button>
              )
            })}
          </div>
        </div>
      )}

      <AnimatePresence mode="wait">
        <motion.div
          key={tab}
          initial={reduceMotion ? false : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? undefined : { opacity: 0, y: -6 }}
          transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
          className="space-y-3"
        >
      {tab === 'intro' ? (
        <div className="space-y-4">
          <div className="grid gap-2 sm:grid-cols-3">
            <div className="rounded-[12px] bg-[color:var(--s3)] px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--blue)]">Starting MSRP</p>
              <p className="mt-1 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">{studio.startingMsrp || 'Confirm on sticker'}</p>
            </div>
            <div className="rounded-[12px] bg-[color:var(--s3)] px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--g)]">City/Hwy MPG</p>
              <p className="mt-1 text-sn-sm font-semibold tabular-nums text-[color:var(--t1)]">{studio.cityHwyMpg || 'Confirm EPA on sticker'}</p>
            </div>
            <div className="rounded-[12px] bg-[color:var(--s3)] px-3 py-2.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--pu)]">This trim</p>
              <p className="mt-1 text-sn-sm font-semibold text-[color:var(--t1)]">{selectedTrim?.name || 'Select a trim'}</p>
            </div>
          </div>
          <p className="text-sn-sm leading-relaxed text-[color:var(--text-secondary)]">{studio.tagline}</p>
          {studio.awards.length ? (
            <div className="grid gap-3 md:grid-cols-2">
              {studio.awards.map((award) => (
                <article key={award.title} className="overflow-hidden rounded-[12px] border border-[color:var(--line2)]">
                  {award.image ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={award.image} alt="" className="h-40 w-full object-cover" />
                  ) : null}
                  <div className="p-3">
                    <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{award.title}</p>
                    <p className="mt-1 text-sn-xs text-[color:var(--text-secondary)]">{award.detail}</p>
                  </div>
                </article>
              ))}
            </div>
          ) : null}
          <VideoGrid studio={{ ...studio, videos }} />
        </div>
      ) : null}

      {tab === 'colors' ? (
        <div className="grid gap-2 sm:grid-cols-2">
          {colors.map((color) => (
            <div key={color.id} className="flex items-start gap-3 rounded-[12px] border border-[color:var(--line2)] px-3 py-2.5">
              <span className="mt-0.5 size-7 shrink-0 rounded-full border border-[color:var(--line2)]" style={{ background: color.hex }} />
              <div>
                <p className="text-sn-sm font-semibold text-[color:var(--t1)]">{color.name}</p>
                <p className="text-sn-xs text-[color:var(--text-secondary)]">
                  {color.premium ? 'Premium color, typically +$455. ' : 'Standard color. '}
                  Interior: {color.interior}. Confirm availability on this trim and VIN.
                </p>
              </div>
            </div>
          ))}
          {!colors.length ? <p className="text-sn-sm text-[color:var(--text-secondary)]">Published colors are not in this course yet. Confirm paint on the lot.</p> : null}
        </div>
      ) : null}

      {tab === 'gallery' ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {studio.gallery.map((item) => (
            <figure key={item.id} className="overflow-hidden rounded-[12px] border border-[color:var(--line2)]">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={item.src} alt={item.label} className="h-36 w-full object-cover" />
              <figcaption className="px-3 py-2 text-sn-xs text-[color:var(--text-secondary)]">{item.caption}</figcaption>
            </figure>
          ))}
        </div>
      ) : null}

      {tab === 'performance' ? <FeatureGrid items={studio.performance} /> : null}
      {tab === 'exterior' ? <FeatureGrid items={studio.exterior} /> : null}
      {tab === 'interior' ? <FeatureGrid items={studio.interior} /> : null}
      {tab === 'technology' ? <FeatureGrid items={studio.technology} /> : null}
      {tab === 'sensing' ? (
        <div className="space-y-3">
          {/accord/i.test(studio.vehicleLabel) ? (
            <p className="text-sn-sm text-[color:var(--text-secondary)]">
              Honda Sensing is standard. Blind Spot and Cross Traffic Monitor start at SE. Low Speed Braking Control is Touring.
            </p>
          ) : null}
          <FeatureGrid items={studio.sensing} />
        </div>
      ) : null}

      {tab === 'trims' ? (
        <div className="space-y-3">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-left text-sn-xs">
              <thead>
                <tr className="text-[color:var(--text-muted)]">
                  <th className="py-2 pr-3 font-semibold">Trim</th>
                  <th className="py-2 pr-3 font-semibold">MSRP</th>
                  <th className="py-2 pr-3 font-semibold">Powertrain</th>
                  <th className="py-2 pr-3 font-semibold">EPA MPG</th>
                  <th className="py-2 font-semibold">Screen</th>
                </tr>
              </thead>
              <tbody>
                {(blueprint.trims || []).map((trim) => (
                  <tr key={trim.id || trim.name} className="border-t border-[color:var(--line2)]">
                    <td className="py-2 pr-3 font-semibold text-[color:var(--t1)]">{trim.name}</td>
                    <td className="py-2 pr-3 tabular-nums text-[color:var(--blue)]">{formatMsrp(trim.msrp)}</td>
                    <td className="py-2 pr-3 text-[color:var(--text-secondary)]">{trim.powertrain || 'Confirm'}</td>
                    <td className="py-2 tabular-nums text-[color:var(--text-secondary)]">{trim.mpg || 'Confirm'}</td>
                    <td className="py-2 text-[color:var(--text-secondary)]">{trim.screen || 'Confirm'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="grid gap-2 sm:grid-cols-2">
            {studio.specs.map((row) => (
              <div key={row.label} className="rounded-[12px] bg-[color:var(--s3)] px-3 py-2">
                <dt className="text-[11px] font-semibold uppercase tracking-wide text-[color:var(--t3)]">{row.label}</dt>
                <dd className="text-sn-sm font-semibold text-[color:var(--t1)]">{row.value}</dd>
              </div>
            ))}
          </dl>
        </div>
      ) : null}

      {tab !== 'intro' && videos.length ? (
        <div className="pt-2">
          <p className="mb-2 text-sn-xs font-semibold uppercase tracking-wide text-[color:var(--t3)]">Watch</p>
          <VideoGrid studio={{ ...studio, videos }} />
        </div>
      ) : null}
        </motion.div>
      </AnimatePresence>
    </section>
  )
}
