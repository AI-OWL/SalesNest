'use client'

import dynamic from 'next/dynamic'

// Spline is 500kb+ — never SSR it, lazy-load only on client
// @splinetool/react-spline/next is the Next.js-optimised bundle
const Spline = dynamic(
  () => import('@splinetool/react-spline').then((m) => ({ default: m.default })),
  {
    ssr: false,
    loading: () => (
      <div
        style={{
          width: '100%',
          height: '100%',
          background: '#0C0C1A',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
        }}
      >
        <div
          style={{
            width: 32,
            height: 32,
            borderRadius: '50%',
            border: '2px solid rgba(45,212,191,0.25)',
            borderTopColor: '#2DD4BF',
            animation: 'spin 0.9s linear infinite',
          }}
        />
      </div>
    ),
  },
)

export function SplineBackground() {
  return (
    <div
      style={{
        position: 'relative',
        width: '100%',
        height: '100vh',
        overflow: 'hidden',
        pointerEvents: 'auto',
      }}
    >
      {/* 3D floating boxes scene */}
      <Spline
        style={{
          width: '100%',
          height: '100vh',
          pointerEvents: 'auto',
        }}
        scene="https://prod.spline.design/dJqTIQ-tE3ULUPMi/scene.splinecode"
      />

      {/* Left + right dark vignettes — blend scene into #0D1117 edges */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          background: `
            linear-gradient(to right,
              rgba(13,17,23,0.94) 0%,
              rgba(13,17,23,0.45) 28%,
              rgba(13,17,23,0.45) 72%,
              rgba(13,17,23,0.94) 100%
            ),
            linear-gradient(to bottom,
              rgba(13,17,23,0.25) 0%,
              transparent 35%,
              transparent 55%,
              rgba(13,17,23,0.99) 100%
            )
          `,
          pointerEvents: 'none',
          zIndex: 1,
        }}
      />

      {/* Teal brand radial glow — ties 3D scene to SalesNest accent */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: '50%',
          left: '50%',
          transform: 'translate(-50%, -50%)',
          width: '65vw',
          height: '65vh',
          background: 'radial-gradient(ellipse at center, rgba(45,212,191,0.07) 0%, transparent 68%)',
          pointerEvents: 'none',
          zIndex: 2,
        }}
      />

      {/* Extra violet accent — depth and premium feel */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          top: '30%',
          left: '15%',
          width: '30vw',
          height: '40vh',
          background: 'radial-gradient(ellipse at center, rgba(124,58,237,0.05) 0%, transparent 70%)',
          pointerEvents: 'none',
          zIndex: 2,
        }}
      />
    </div>
  )
}
