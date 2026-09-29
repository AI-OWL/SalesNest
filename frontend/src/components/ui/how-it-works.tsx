'use client'

import React from 'react'
import type { LucideProps } from 'lucide-react'

import { cn } from '@/lib/utils'

export interface HowItWorksStep {
  icon: React.ReactNode
  title: string
  description: string
  benefits: string[]
}

interface HowItWorksProps extends React.HTMLAttributes<HTMLElement> {
  /** Small label above title (e.g. “Company Information”) */
  eyebrow?: string
  /** Heading shown above the step row */
  title?: string
  /** Supporting copy under the heading */
  subtitle?: string
  /** For `aria-labelledby` on the section */
  titleId?: string
  /** Ordered steps — layout adapts to length (tested with 3–4) */
  steps: HowItWorksStep[]
  /** `marketing` uses shadcn semantic tokens; `enterprise` matches SalesNest DNA surfaces */
  variant?: 'marketing' | 'enterprise'
}

interface StepCardProps {
  variant: NonNullable<HowItWorksProps['variant']>
  icon: React.ReactNode
  title: string
  description: string
  benefits: string[]
}

const StepCard: React.FC<StepCardProps> = ({
  variant,
  icon,
  title,
  description,
  benefits,
}) => {
  const enterprise = variant === 'enterprise'
  return (
    <div
      className={cn(
        'relative rounded-2xl border p-5 transition-all duration-300 ease-in-out sm:p-6',
        enterprise
          ? cn(
              'border-[color:var(--line2)] bg-[color:var(--s3)] text-[color:var(--t1)]',
              'hover:scale-[1.02] hover:border-[color:var(--bb)] hover:bg-[color:var(--s2)] hover:shadow-lg',
            )
          : cn(
              'border-border bg-card text-card-foreground',
              'hover:scale-105 hover:border-primary/50 hover:bg-muted hover:shadow-lg',
            ),
      )}
    >
      <div
        className={cn(
          'mb-4 flex h-12 w-12 items-center justify-center rounded-xl',
          enterprise ? 'bg-[color:var(--bt)] text-[color:var(--blue)]' : 'bg-muted text-primary',
        )}
      >
        {icon}
      </div>

      <h3 className="mb-2 text-sn-md font-semibold tracking-[-0.02em] sm:text-xl">{title}</h3>
      <p
        className={cn(
          'mb-6 text-sn-sm leading-relaxed sm:text-sn-base',
          enterprise ? 'text-[color:var(--t2)]' : 'text-muted-foreground',
        )}
      >
        {description}
      </p>

      <ul className="space-y-3">
        {benefits.map((benefit, index) => (
          <li key={index} className="flex items-start gap-3">
            <div
              className={cn(
                'mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded-full',
                enterprise ? 'bg-[color:color-mix(in_oklab,var(--blue)_18%,transparent)]' : 'bg-primary/20',
              )}
              aria-hidden
            >
              <div
                className={cn(
                  'h-2 w-2 rounded-full',
                  enterprise ? 'bg-[color:var(--blue)]' : 'bg-primary',
                )}
              />
            </div>
            <span
              className={cn(
                'text-sn-sm leading-snug sm:text-sn-base',
                enterprise ? 'text-[color:var(--t2)]' : 'text-muted-foreground',
              )}
            >
              {benefit}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}

/**
 * Responsive “How it works” section: numbered connectors + step cards.
 * Pass `steps` from the product domain (Company Information, onboarding, etc.).
 */
export const HowItWorks: React.FC<HowItWorksProps> = ({
  className,
  eyebrow,
  title = 'How it works',
  subtitle,
  titleId,
  steps,
  variant = 'marketing',
  ...props
}) => {
  const enterprise = variant === 'enterprise'

  return (
    <section
      id="how-it-works"
      className={cn(
        enterprise ? 'w-full' : 'w-full bg-background py-16 sm:py-24',
        className,
      )}
      {...props}
    >
      <div className={enterprise ? 'w-full' : 'container mx-auto px-4'}>
        <div
          className={cn(
            'mx-auto mb-10 max-w-3xl text-center',
            enterprise && 'max-w-[72ch] text-left sm:mx-0 sm:text-left',
          )}
        >
          {eyebrow ? (
            <p className="text-sn-xs font-semibold uppercase tracking-[0.12em] text-[color:var(--blue)]">
              {eyebrow}
            </p>
          ) : null}
          <h2
            id={titleId}
            className={cn(
              'font-bold tracking-tight',
              enterprise
                ? cn(
                    'text-sn-xl font-semibold text-[color:var(--t1)] sm:text-2xl',
                    eyebrow ? 'mt-1.5' : 'mt-0',
                  )
                : cn('text-4xl text-foreground sm:text-5xl', eyebrow ? 'mt-4' : ''),
            )}
          >
            {title}
          </h2>
          {subtitle ? (
            <p
              className={cn(
                'mt-4',
                enterprise
                  ? 'text-sn-sm leading-relaxed text-[color:var(--t2)] sm:text-sn-base'
                  : 'text-lg text-muted-foreground',
              )}
            >
              {subtitle}
            </p>
          ) : null}
        </div>

        {/* Step numbers + connectors — works for arbitrary step count */}
        <div className={cn('mx-auto mb-8 w-full px-2', enterprise ? 'max-w-5xl' : 'max-w-4xl')}>
          <div className="flex w-full flex-wrap items-center justify-center gap-2 sm:flex-nowrap sm:justify-between">
            {steps.map((_, index) => (
              // eslint-disable-next-line react/no-array-index-key -- static ordered list
              <React.Fragment key={index}>
                <div className="flex shrink-0 items-center gap-2">
                  <div
                    aria-hidden="true"
                    className={cn(
                      'flex h-9 w-9 items-center justify-center rounded-full font-semibold tabular-nums ring-4',
                      enterprise
                        ? 'bg-[color:var(--s4)] text-[color:var(--t1)] ring-[color:var(--s2)]'
                        : 'bg-muted font-semibold text-foreground ring-background',
                    )}
                  >
                    {index + 1}
                  </div>
                </div>
                {index < steps.length - 1 ? (
                  <div
                    aria-hidden="true"
                    className={cn(
                      'hidden min-h-[4px] min-w-[1.5rem] flex-1 rounded-full sm:block',
                      enterprise ? 'mx-1 bg-[color:var(--line)]' : 'mx-1 bg-border',
                    )}
                  />
                ) : null}
              </React.Fragment>
            ))}
          </div>
        </div>

        <div
          className={cn(
            'mx-auto grid grid-cols-1 gap-6 sm:gap-8 md:gap-8',
            steps.length <= 3 && 'md:grid-cols-3',
            steps.length >= 4 && 'md:grid-cols-2 lg:grid-cols-4',
            enterprise ? 'max-w-6xl md:gap-6' : 'max-w-4xl md:gap-8',
          )}
        >
          {steps.map((step, index) => (
            // eslint-disable-next-line react/no-array-index-key -- static ordered steps
            <StepCard
              key={`${step.title}-${index}`}
              variant={variant}
              icon={step.icon}
              title={step.title}
              description={step.description}
              benefits={step.benefits}
            />
          ))}
        </div>
      </div>
    </section>
  )
}

/** Default lucide sizing for icons passed into steps */
export function howItWorksIcon(Icon: React.ComponentType<LucideProps>, props?: Partial<LucideProps>) {
  return <Icon className="h-6 w-6" {...props} />
}
