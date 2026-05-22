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
  const chipPalette = ['bg-[#222226] text-[#8E8E9A] border-white/[0.11]', 'bg-[#222226] text-[#8E8E9A] border-white/[0.11]', 'bg-[#222226] text-[#8E8E9A] border-white/[0.11]']

  return (
    <section id={id} className={cn('relative flex w-full min-h-[70vh] items-center overflow-hidden px-4 py-20 text-foreground', className)}>
      <div className="pointer-events-none absolute left-[8%] top-[22%] h-52 w-52 rounded-full bg-[#4F8EF7]/10 blur-3xl" />
      <div className="pointer-events-none absolute right-[10%] top-[14%] h-64 w-64 rounded-full bg-[#4F8EF7]/8 blur-3xl" />
      <div className="mx-auto grid w-full max-w-6xl grid-cols-1 items-center gap-10 md:grid-cols-2 md:gap-14">
        <div className="relative w-full max-w-md">
          <Card className="overflow-hidden rounded-2xl border border-white/[0.07] bg-[#1C1C1F] shadow-[0_24px_70px_rgba(0,0,0,0.34)] backdrop-blur-xl">
            <CardContent className="relative h-[330px] overflow-hidden p-0">
              <div className="relative h-full overflow-hidden">
                <div className="pointer-events-none absolute inset-y-0 left-0 w-[2px] bg-gradient-to-b from-transparent via-white/[0.07] to-transparent" />
                <motion.div
                  className="absolute flex w-full flex-col gap-2"
                  animate={{ y: ['0%', '-50%'] }}
                  transition={{ repeat: Infinity, repeatType: 'loop', duration: 14, ease: 'linear' }}
                >
                  {loopTasks.map((task, i) => (
                    <div
                      key={`${task.title}-${i}`}
                      className="group relative flex items-center gap-3 border-b border-white/[0.07] bg-[#222226] px-4 py-3 transition-colors hover:bg-[#2A2A2F]"
                    >
                      <div className="flex flex-1 items-center justify-between gap-3">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 rounded-xl border border-white/[0.07] bg-[#2A2A2F] shadow-inner shadow-white/10" />
                          <div>
                            <p className="text-sm font-medium text-[#F2F2F7] transition-colors group-hover:text-[#F2F2F7]">{task.title}</p>
                            <p className="text-xs text-[#8E8E9A]">{task.subtitle}</p>
                          </div>
                        </div>
                        <span className="text-[#8E8E9A] transition-colors group-hover:text-[#4F8EF7]">{task.icon}</span>
                      </div>
                    </div>
                  ))}
                </motion.div>

                <div className="pointer-events-none absolute left-0 top-0 h-14 w-full bg-gradient-to-b from-[#1C1C1F] via-[#1C1C1Fdd] to-transparent" />
                <div className="pointer-events-none absolute bottom-0 left-0 h-14 w-full bg-gradient-to-t from-[#1C1C1F] via-[#1C1C1Fdd] to-transparent" />
              </div>
            </CardContent>
          </Card>
        </div>

        <div className="space-y-6">
          <Badge variant="secondary" className="border border-[rgba(79,142,247,0.18)] bg-[rgba(79,142,247,0.09)] px-3 py-1 text-sm text-[#4F8EF7]">
            {badgeText}
          </Badge>
          <h3 className="text-balance text-[clamp(1.55rem,2.5vw,2.35rem)] font-semibold leading-tight text-[#F2F2F7]">
            {title}
          </h3>
          <p className="max-w-xl text-sm leading-relaxed text-[#8E8E9A] md:text-base">{description}</p>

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
