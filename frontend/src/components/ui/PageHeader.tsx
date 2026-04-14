'use client';

import { type ReactNode } from 'react';
import { TrainingFlowBackButton } from '@/components/navigation/TrainingFlowBackButton';

interface PageHeaderProps {
  title: string
  subtitle?: string
  icon?: ReactNode
  actions?: ReactNode
  /** Circular primary back control (e.g. `/home`); dashboard routes should omit this. */
  backHref?: string
  backLabel?: string
}

export function PageHeader({ title, subtitle, icon, actions, backHref, backLabel }: PageHeaderProps) {
  return (
    <div className="flex items-center justify-between gap-4 flex-wrap">
      <div className="flex items-center gap-3 min-w-0">
        {backHref ? (
          <TrainingFlowBackButton href={backHref} ariaLabel={backLabel ?? 'Back'} />
        ) : null}
        {icon && (
          <div className="w-10 h-10 rounded-xl flex items-center justify-center flex-shrink-0"
            style={{ background: 'var(--sn-red-soft)' }}>
            {icon}
          </div>
        )}
        <div className="min-w-0">
          <h1 className="sn-page-title text-foreground">{title}</h1>
          {subtitle && <p className="page-sub">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex items-center gap-2">{actions}</div>}
    </div>
  )
}
