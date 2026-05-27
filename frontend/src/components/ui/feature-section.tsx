'use client'

import * as React from 'react'
import { motion } from 'framer-motion'
import { Bell, DollarSign, Users, Share2, FileBarChart } from 'lucide-react'
import { Card, CardContent } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/utils'

type FeatureTask = {
  title: string
  subtitle: string
  icon: React.ReactNode
}

interface FeatureSectionProps {
  id?: string
  badgeText?: string
  title?: string
  description?: string
  chips?: string[]
  tasks?: FeatureTask[]
  className?: string
}

const defaultTasks: FeatureTask[] = [
  { title: 'Hatch-powered notifications', subtitle: 'Smart alerts for critical events', icon: <Bell className="h-4 w-4" /> },
  { title: 'Automated payroll', subtitle: 'Error-free salary processing', icon: <DollarSign className="h-4 w-4" /> },
  { title: 'Employee insights', subtitle: 'Track productivity in real-time', icon: <Users className="h-4 w-4" /> },
  { title: 'Social campaigns', subtitle: 'Hatch-curated content suggestions', icon: <Share2 className="h-4 w-4" /> },
  { title: 'Hatch-driven reports', subtitle: 'Weekly insights and performance', icon: <FileBarChart className="h-4 w-4" /> },
]

export default function FeatureSection({
  id,
  badgeText = 'Workflow Automation',
  title = 'Automate repetitive tasks',
  description = 'We help you streamline operations with Hatch-driven automation, from payroll and reporting to employee tracking and smart notifications.',
  chips = ['Hatch Task Bots', '100+ Automations', 'Enterprise Ready'],
  tasks = defaultTasks,
  className,
}: FeatureSectionProps) {
  const loopTasks = React.useMemo(() => [...tasks, ...tasks], [tasks])
  const chipPalette = [
    'border-[color:var(--border)] bg-[color:var(--bg3)] text-[color:var(--text-subhead)]',
    'border-[color:var(--border)] bg-[color:var(--bg3)] text-[color:var(--text-subhead)]',
    'border-[color:var(--border)] bg-[color:var(--bg3)] text-[color:var(--text-subhead)]',
  ]

  return (
    <section id={id} className={cn('relative flex w-full min-h-[70vh] items-center overflow-hidden px-4 py-20 text-foreground', className)}>
      <div className="pointer-events-none absolute left-[8%] top-[22%] h-52 w-52 rounded-full bg-[color:color-mix(in_oklab,var(--brand)_10%,transparent)] blur-3xl" />
      <div className="pointer-events-none absolute right-[10%] top-[14%] h-64 w-64 rounded-full bg-[color:color-mix(in_oklab,var(--brand)_8%,transparent)] blur-3xl" />
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 md:grid-cols-2 md:gap-14">
        <div className="relative w-full max-w-md">
          <Card className="overflow-hidden rounded-2xl border border-[color:var(--border)] bg-[color:var(--bg2)] shadow-[0_24px_70px_color-mix(in_oklab,var(--text)_10%,transparent)] backdrop-blur-xl">
            <CardContent className="relative h-[330px] overflow-hidden p-0">
              <div className="relative h-full overflow-hidden">
                <div className="pointer-events-none absolute inset-y-0 left-0 w-[2px] bg-gradient-to-b from-transparent via-[color:var(--border)] to-transparent" />
                <motion.div
                  className="absolute flex w-full flex-col gap-2"
                  animate={{ y: ['0%', '-50%'] }}
                  transition={{ repeat: Infinity, repeatType: 'loop', duration: 14, ease: 'linear' }}
                >
                  {loopTasks.map((task, i) => (
                    <div
                      key={`${task.title}-${i}`}
                      className="group relative flex items-center gap-3 border-b border-[color:var(--border)] bg-[color:var(--bg3)] px-4 py-3 transition-colors hover:bg-[color:var(--bg4)]"
                    >
                      <div className="flex flex-1 items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-xl border border-[color:var(--border)] bg-[color:var(--bg4)]" />
                          <div>
                            <p className="text-sm font-medium text-[color:var(--text)] transition-colors">{task.title}</p>
                            <p className="text-xs text-[color:var(--text-40)]">{task.subtitle}</p>
                          </div>
                        </div>
                        <span className="text-[color:var(--text-40)] transition-colors group-hover:text-[color:var(--brand)]">{task.icon}</span>
                      </div>
                    </div>
                  ))}
                </motion.div>

                <div className="pointer-events-none absolute left-0 top-0 h-14 w-full bg-gradient-to-b from-[color:var(--bg2)] via-[color:color-mix(in_oklab,var(--bg2)_86%,transparent)] to-transparent" />
                <div className="pointer-events-none absolute bottom-0 left-0 h-14 w-full bg-gradient-to-t from-[color:var(--bg2)] via-[color:color-mix(in_oklab,var(--bg2)_86%,transparent)] to-transparent" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Badge variant="secondary" className="border border-[color:color-mix(in_oklab,var(--brand)_24%,var(--border))] bg-[color:color-mix(in_oklab,var(--brand)_9%,transparent)] px-3 py-1 text-sm text-[color:var(--brand)]">
            {badgeText}
          </Badge>
          <h3 className="text-balance text-[clamp(1.55rem,2.5vw,2.35rem)] font-semibold leading-tight text-[color:var(--text)]">
            {title}
          </h3>
          <p className="max-w-xl text-sm leading-relaxed text-[color:var(--text-40)] md:text-base">{description}</p>

          <div className="flex flex-wrap gap-3">
            {chips.map((chip, index) => (
              <Badge
                key={chip}
                  className={cn(
                    'border px-4 py-2 text-sm backdrop-blur-sm',
                  chipPalette[index % chipPalette.length],
                )}
              >
                {chip}
              </Badge>
            ))}
          </div>
        </div>
      </div>
    </section>
  )
}
