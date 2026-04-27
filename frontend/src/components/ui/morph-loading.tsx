'use client'

import { cn } from '@/lib/utils'

interface UniqueLoadingProps {
  variant?: 'morph'
  size?: 'sm' | 'md' | 'lg'
  className?: string
}

export default function UniqueLoading({
  variant = 'morph',
  size = 'md',
  className,
}: UniqueLoadingProps) {
  const containerSizes = {
    sm: 'h-16 w-16',
    md: 'h-24 w-24',
    lg: 'h-32 w-32',
  }

  if (variant === 'morph') {
    return (
      <div className={cn('relative', containerSizes[size], className)}>
        <div className="absolute inset-0 flex items-center justify-center">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="absolute h-4 w-4 bg-[var(--sn-accent)]"
              style={{
                animation: `morph-${i} 2s infinite ease-in-out`,
                animationDelay: `${i * 0.2}s`,
                boxShadow: 'none',
                filter: 'none',
                opacity: i === 1 || i === 3 ? 0.6 : i === 2 ? 0.3 : 1,
              }}
            />
          ))}
        </div>
      </div>
    )
  }

  return null
}
