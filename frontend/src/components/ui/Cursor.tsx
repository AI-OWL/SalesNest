'use client'

import { useCursor } from '@/hooks/useCursor'

export function Cursor() {
  const { dotRef, ringRef } = useCursor()

  return (
    <>
      <div
        ref={dotRef}
        style={{
          position: 'fixed',
          width: 10,
          height: 10,
          background: 'var(--teal)',
          borderRadius: '50%',
          pointerEvents: 'none',
          zIndex: 9999,
          transform: 'translate(-50%, -50%)',
          mixBlendMode: 'screen',
          transition: 'width 0.3s var(--ease-expo), height 0.3s var(--ease-expo)',
        }}
      />
      <div
        ref={ringRef}
        style={{
          position: 'fixed',
          width: 36,
          height: 36,
          border: '1px solid rgba(61,255,192,0.35)',
          borderRadius: '50%',
          pointerEvents: 'none',
          zIndex: 9998,
          transform: 'translate(-50%, -50%)',
          transition: 'width 0.35s var(--ease-expo), height 0.35s var(--ease-expo), border-color 0.3s',
        }}
      />
    </>
  )
}
