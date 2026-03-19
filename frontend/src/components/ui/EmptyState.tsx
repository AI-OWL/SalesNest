import { type ReactNode } from 'react'

interface EmptyStateProps {
  icon?: ReactNode
  emoji?: string
  title: string
  subtitle?: string
  action?: ReactNode
}

export function EmptyState({ icon, emoji, title, subtitle, action }: EmptyStateProps) {
  return (
    <div className="flex flex-col items-center justify-center py-16 px-8 text-center gap-4">
      {(emoji || icon) && (
        <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl"
          style={{ background: 'var(--sn-bg-elevated)' }}>
          {emoji ?? icon}
        </div>
      )}
      <div className="space-y-1">
        <p className="font-semibold text-foreground">{title}</p>
        {subtitle && <p className="text-sm text-muted-foreground max-w-xs leading-relaxed">{subtitle}</p>}
      </div>
      {action && action}
    </div>
  )
}
