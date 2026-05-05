'use client'

import Image from 'next/image'
import { Plus } from 'lucide-react'

import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'

export type TeamMemberCardItem = {
  avatar: string
  name: string
  email: string
}

const DEFAULT_MEMBERS: TeamMemberCardItem[] = [
  {
    avatar: 'https://images.unsplash.com/photo-1472099645785-5658abf4ff4e?w=96&h=96&auto=format&fit=crop&q=80',
    name: 'John Lorin',
    email: 'john@example.com',
  },
  {
    avatar: 'https://images.unsplash.com/photo-1500648767791-00dcc994a43e?w=96&h=96&auto=format&fit=crop&q=80',
    name: 'Chris Bondi',
    email: 'chrisbondi@example.com',
  },
  {
    avatar: 'https://images.unsplash.com/photo-1438761681033-6461ffad8d80?w=96&h=96&auto=format&fit=crop&q=80',
    name: 'Yasmine Ali',
    email: 'yasmine@example.com',
  },
  {
    avatar: 'https://images.unsplash.com/photo-1506794778202-cad84cf45f1d?w=96&h=96&auto=format&fit=crop&q=80',
    name: 'Joseph Miles',
    email: 'joseph@example.com',
  },
]

export type TeamMemberCardsProps = {
  members?: TeamMemberCardItem[]
  className?: string
  onNewMember?: () => void
  onManageMember?: (member: TeamMemberCardItem) => void
}

/**
 * Team roster list with avatar, contact, and manage actions.
 * Uses theme tokens (shadcn/Tailwind CSS variables) instead of hard-coded grays/indigo.
 */
export function TeamMemberCards({
  members = DEFAULT_MEMBERS,
  className,
  onNewMember,
  onManageMember,
}: TeamMemberCardsProps) {
  const handleNewMember = () => {
    onNewMember?.()
  }

  const handleManage = (member: TeamMemberCardItem) => {
    onManageMember?.(member)
  }

  return (
    <div className={cn('mx-auto max-w-2xl px-4', className)}>
      <div className="items-start justify-between sm:flex">
        <div>
          <h4 className="text-xl font-semibold text-foreground">Team members</h4>
          <p className="mt-2 text-base text-muted-foreground sm:text-sm">
            Give your team members access to manage the system.
          </p>
        </div>
        <Button
          type="button"
          size="default"
          variant="default"
          className="mt-2 gap-2 sm:mt-0"
          onClick={handleNewMember}
        >
          <Plus className="size-5" aria-hidden strokeWidth={2} />
          New member
        </Button>
      </div>

      <ul className="mt-12 divide-y divide-border" aria-label="Team members">
        {members.map((item) => (
          <li key={item.email} className="flex items-start justify-between gap-3 py-5">
            <div className="flex min-w-0 gap-3">
              <span className="relative size-12 shrink-0 overflow-hidden rounded-full border border-border bg-muted">
                <Image src={item.avatar} alt="" fill className="object-cover" sizes="48px" />
              </span>
              <div className="min-w-0">
                <span className="block text-sm font-semibold text-foreground">{item.name}</span>
                <span className="block truncate text-sm text-muted-foreground">{item.email}</span>
              </div>
            </div>
            <Button type="button" variant="outline" size="sm" onClick={() => handleManage(item)}>
              Manage
            </Button>
          </li>
        ))}
      </ul>
    </div>
  )
}

export default TeamMemberCards
