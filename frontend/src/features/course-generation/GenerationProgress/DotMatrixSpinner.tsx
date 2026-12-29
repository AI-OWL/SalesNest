'use client'

export function DotMatrixSpinner({ label }: { label?: string }) {
  return (
    <span className="inline-flex items-center gap-2" aria-label={label || 'Working'}>
      <span className="grid grid-cols-3 gap-0.5">
        {Array.from({ length: 9 }).map((_, index) => (
          <span
            key={index}
            className="size-1 rounded-full bg-[color:var(--blue)]"
            style={{ animation: `pulse 1s ${index * 0.08}s infinite` }}
          />
        ))}
      </span>
    </span>
  )
}
