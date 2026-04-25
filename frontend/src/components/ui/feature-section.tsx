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
  { title: 'AI-powered notifications', subtitle: 'Smart alerts for critical events', icon: <Bell className="h-4 w-4" /> },
  { title: 'Automated payroll', subtitle: 'Error-free salary processing', icon: <DollarSign className="h-4 w-4" /> },
  { title: 'Employee insights', subtitle: 'Track productivity in real-time', icon: <Users className="h-4 w-4" /> },
  { title: 'Social campaigns', subtitle: 'AI-curated content suggestions', icon: <Share2 className="h-4 w-4" /> },
  { title: 'AI-driven reports', subtitle: 'Weekly insights and performance', icon: <FileBarChart className="h-4 w-4" /> },
]

export default function FeatureSection({
  id,
  badgeText = 'Workflow Automation',
  title = 'Automate repetitive tasks',
  description = 'We help you streamline operations with AI-driven automation, from payroll and reporting to employee tracking and smart notifications.',
  chips = ['AI Task Bots', '100+ Automations', 'Enterprise Ready'],
  tasks = defaultTasks,
  className,
}: FeatureSectionProps) {
  const loopTasks = React.useMemo(() => [...tasks, ...tasks], [tasks])
  const chipPalette = ['bg-cyan-400/12 text-cyan-100 border-cyan-300/30', 'bg-violet-400/12 text-violet-100 border-violet-300/30', 'bg-emerald-400/12 text-emerald-100 border-emerald-300/30']

  return (
    <section id={id} className={cn('relative flex w-full min-h-[70vh] items-center overflow-hidden px-4 py-20 text-foreground', className)}>
      <div className="pointer-events-none absolute left-[8%] top-[22%] h-52 w-52 rounded-full bg-cyan-400/10 blur-3xl" />
      <div className="pointer-events-none absolute right-[10%] top-[14%] h-64 w-64 rounded-full bg-violet-400/10 blur-3xl" />
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 md:grid-cols-2 md:gap-14">
        <div className="relative w-full max-w-md">
          <Card className="overflow-hidden rounded-2xl border border-transparent bg-[linear-gradient(145deg,rgba(8,14,30,0.74),rgba(10,19,41,0.88))] shadow-[0_24px_70px_rgba(0,0,0,0.34)] ring-1 ring-cyan-300/15 backdrop-blur-xl">
            <CardContent className="relative h-[330px] overflow-hidden p-0">
              <div className="relative h-full overflow-hidden">
                <div className="pointer-events-none absolute inset-y-0 left-0 w-[2px] bg-gradient-to-b from-cyan-300/0 via-cyan-300/50 to-violet-300/0" />
                <motion.div
                  className="absolute flex w-full flex-col gap-2"
                  animate={{ y: ['0%', '-50%'] }}
                  transition={{ repeat: Infinity, repeatType: 'loop', duration: 14, ease: 'linear' }}
                >
                  {loopTasks.map((task, i) => (
                    <div
                      key={`${task.title}-${i}`}
                      className="group relative flex items-center gap-3 border-b border-white/6 px-4 py-3 transition-colors hover:bg-white/[0.02]"
                    >
                      <div className="flex flex-1 items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-xl border border-cyan-200/15 bg-[linear-gradient(155deg,rgba(34,211,238,0.2),rgba(129,140,248,0.08))] shadow-inner shadow-white/10" />
                          <div>
                            <p className="text-sm font-medium text-white/95 transition-colors group-hover:text-white">{task.title}</p>
                            <p className="text-xs text-white/60">{task.subtitle}</p>
                          </div>
                        </div>
                        <span className="text-cyan-300/90 transition-colors group-hover:text-violet-200">{task.icon}</span>
                      </div>
                    </div>
                  ))}
                </motion.div>

                <div className="pointer-events-none absolute left-0 top-0 h-14 w-full bg-gradient-to-b from-[#080f1f] via-[#080f1fdd] to-transparent" />
                <div className="pointer-events-none absolute bottom-0 left-0 h-14 w-full bg-gradient-to-t from-[#080f1f] via-[#080f1fdd] to-transparent" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Badge variant="secondary" className="border border-cyan-300/35 bg-cyan-300/10 px-3 py-1 text-sm text-cyan-100">
            {badgeText}
          </Badge>
          <h3 className="text-balance bg-gradient-to-r from-white via-cyan-100 to-violet-100 bg-clip-text text-[clamp(1.55rem,2.5vw,2.35rem)] font-semibold leading-tight text-transparent">
            {title}
          </h3>
          <p className="max-w-xl text-sm leading-relaxed text-slate-200/85 md:text-base">{description}</p>

          <div className="flex flex-wrap gap-3">
            {chips.map((chip, index) => (
              <Badge
                key={chip}
                  className={cn(
                    'border-none px-4 py-2 text-sm backdrop-blur-sm',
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
