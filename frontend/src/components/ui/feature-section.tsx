'use client'

import { useEffect, useState, type ReactNode } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import Image from 'next/image'
import { Check } from 'lucide-react'
import { cn } from '@/lib/utils'

export interface FeatureStepItem {
  step: string
  title?: string
  content: string
  image?: string
  illustration?: ReactNode
}

interface FeatureStepsProps {
  features: FeatureStepItem[]
  className?: string
  title?: ReactNode
  autoPlayInterval?: number
  imageHeight?: string
}

export function FeatureSteps({
  features,
  className,
  title = 'How to get Started',
  autoPlayInterval = 3000,
  imageHeight,
}: FeatureStepsProps) {
  const [currentFeature, setCurrentFeature] = useState(0)
  const [progress, setProgress] = useState(0)
  const [paused, setPaused] = useState(false)

  useEffect(() => {
    if (paused || features.length === 0) return
    const tickMs = 100
    const increment = 100 / (autoPlayInterval / tickMs)
    const timer = window.setInterval(() => {
      setProgress((prev) => {
        if (prev + increment >= 100) {
          setCurrentFeature((cur) => (cur + 1) % features.length)
          return 0
        }
        return prev + increment
      })
    }, tickMs)
    return () => window.clearInterval(timer)
  }, [paused, features.length, autoPlayInterval])

  return (
    <div
      className={cn(
        'flex h-full min-h-0 flex-col overflow-y-auto px-[clamp(16px,4vw,48px)] py-[clamp(1.25rem,3vh,2.5rem)]',
        className,
      )}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
    >
      <div className="mx-auto flex h-full min-h-0 w-full max-w-6xl flex-col">
        <h2 className="mb-[clamp(0.75rem,2vh,1.5rem)] shrink-0 text-center font-[family-name:var(--font-display)] text-[clamp(1.55rem,3vw,2.6rem)] font-bold leading-[1.12] tracking-tight text-[color:var(--text)]">
          {title}
        </h2>

        <div className="grid min-h-0 flex-1 grid-cols-1 items-stretch gap-4 md:grid-cols-2 md:gap-8">
          <div className="order-2 flex min-h-0 flex-col justify-center gap-3 overflow-y-auto md:order-1 md:gap-4">
            {features.map((feature, index) => {
              const active = index === currentFeature
              return (
                <motion.button
                  key={feature.step}
                  type="button"
                  onClick={() => {
                    setCurrentFeature(index)
                    setProgress(0)
                  }}
                  className="flex w-full items-start gap-3 text-left md:gap-5"
                  initial={{ opacity: 0.3 }}
                  animate={{ opacity: active ? 1 : 0.38 }}
                  transition={{ duration: 0.45 }}
                >
                  <motion.div
                    className={cn(
                      'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border-2 md:h-10 md:w-10',
                      active
                        ? 'scale-110 border-primary bg-primary text-primary-foreground'
                        : 'border-muted-foreground/40 bg-muted text-muted-foreground',
                    )}
                  >
                    {index <= currentFeature ? (
                      <Check className="h-4 w-4" strokeWidth={2.5} aria-hidden />
                    ) : (
                      <span className="text-sm font-semibold">{index + 1}</span>
                    )}
                  </motion.div>

                  <div className="min-w-0 flex-1">
                    <h3 className="font-[family-name:var(--font-display)] text-[clamp(0.95rem,1.5vw,1.35rem)] font-semibold leading-snug tracking-tight text-[color:var(--text)]">
                      {feature.title || feature.step}
                    </h3>
                    <p className="mt-0.5 text-[clamp(0.8rem,1.2vw,0.95rem)] leading-snug text-muted-foreground">
                      {feature.content}
                    </p>
                    {active ? (
                      <span
                        className="mt-3 block h-0.5 overflow-hidden rounded-full bg-muted"
                        aria-hidden
                      >
                        <span
                          className="block h-full bg-primary transition-[width] duration-100 ease-linear"
                          style={{ width: `${paused ? progress : progress}%` }}
                        />
                      </span>
                    ) : null}
                  </div>
                </motion.button>
              )
            })}
          </div>

          <div
            className={cn(
              'relative order-1 min-h-[9rem] overflow-hidden rounded-2xl border border-[color:var(--line2)] bg-[color:var(--s2)] max-md:max-h-[28dvh] md:order-2 md:h-full md:min-h-0',
              imageHeight,
            )}
          >
            <AnimatePresence mode="wait">
              {features.map(
                (feature, index) =>
                  index === currentFeature && (
                    <motion.div
                      key={feature.step}
                      className="absolute inset-0 overflow-hidden rounded-2xl"
                      initial={{ y: 80, opacity: 0, rotateX: -12 }}
                      animate={{ y: 0, opacity: 1, rotateX: 0 }}
                      exit={{ y: -80, opacity: 0, rotateX: 12 }}
                      transition={{ duration: 0.45, ease: 'easeInOut' }}
                    >
                      {feature.illustration ? (
                        <div className="relative flex h-full w-full items-center justify-center overflow-hidden px-2 py-3 sm:px-4 sm:py-5">
                          <div
                            className="pointer-events-none absolute inset-0 opacity-50 [background-image:linear-gradient(color-mix(in_oklab,var(--text)_9%,transparent)_1px,transparent_1px),linear-gradient(90deg,color-mix(in_oklab,var(--text)_9%,transparent)_1px,transparent_1px)] [background-size:28px_28px] [mask-image:radial-gradient(ellipse_70%_70%_at_50%_50%,#000_20%,transparent_75%)]"
                          />
                          {feature.illustration}
                        </div>
                      ) : feature.image ? (
                        <>
                          <Image
                            src={feature.image}
                            alt={feature.step}
                            className="h-full w-full object-cover"
                            width={1200}
                            height={800}
                            sizes="(max-width: 768px) 100vw, 50vw"
                          />
                          <div className="absolute inset-x-0 bottom-0 h-2/3 bg-gradient-to-t from-background via-background/50 to-transparent" />
                        </>
                      ) : null}
                    </motion.div>
                  ),
              )}
            </AnimatePresence>
          </div>
        </div>
      </div>
    </div>
  )
}
