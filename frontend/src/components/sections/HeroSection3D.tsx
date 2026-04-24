'use client'

import { useEffect, useRef } from 'react'
import { motion } from 'framer-motion'
import { ArrowRight, Play, ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { SplineBackground } from './SplineBackground'

// ─── MINI DASHBOARD PREVIEW ───────────────────────────────────────────────────
function DashboardPreview({ previewRef }: { previewRef: React.RefObject<HTMLDivElement> }) {
  return (
    <div
      ref={previewRef}
      style={{
        position: 'relative',
        zIndex: 10,
        width: '100%',
        maxWidth: 960,
        margin: '0 auto',
        padding: '0 24px',
        willChange: 'transform',
      }}
    >
      <div
        style={{
          position: 'relative',
          borderRadius: 20,
          overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.08)',
          boxShadow: `
            0 0 0 1px rgba(255,255,255,0.04),
            0 32px 80px rgba(0,0,0,0.92),
            0 0 60px rgba(45,212,191,0.06)
          `,
        }}
      >
        {/* Browser top bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            padding: '10px 16px',
            background: '#161B22',
            borderBottom: '1px solid rgba(255,255,255,0.06)',
          }}
        >
          <div style={{ display: 'flex', gap: 6 }}>
            <div style={{ width: 12, height: 12, borderRadius: '50%', background: 'rgba(239,68,68,0.75)' }} />
            <div style={{ width: 12, height: 12, borderRadius: '50%', background: 'rgba(245,158,11,0.75)' }} />
            <div style={{ width: 12, height: 12, borderRadius: '50%', background: 'rgba(34,197,94,0.75)' }} />
          </div>
          <div
            style={{
              flex: 1,
              height: 24,
              background: '#0D1117',
              borderRadius: 6,
              display: 'flex',
              alignItems: 'center',
              padding: '0 12px',
            }}
          >
            <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#475569' }}>
              app.salesnest.io · Training Hub
            </span>
          </div>
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              background: 'rgba(45,212,191,0.1)',
              border: '1px solid rgba(45,212,191,0.28)',
              borderRadius: 999,
              padding: '3px 10px',
            }}
          >
            <div
              style={{
                width: 6,
                height: 6,
                borderRadius: '50%',
                background: '#2DD4BF',
                animation: 'pulse 2s ease-in-out infinite',
              }}
            />
            <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#2DD4BF' }}>AI Live</span>
          </div>
        </div>

        {/* Dashboard body */}
        <div style={{ background: '#0D1117', display: 'flex', minHeight: 340 }}>
          {/* Sidebar */}
          <div
            style={{
              width: 176,
              flexShrink: 0,
              background: '#0C1229',
              borderRight: '1px solid rgba(255,255,255,0.06)',
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 4,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px 8px 14px' }}>
              <div
                style={{
                  width: 20,
                  height: 20,
                  borderRadius: 5,
                  background: '#2DD4BF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <span style={{ fontSize: 8, fontWeight: 900, color: '#0D1117' }}>SN</span>
              </div>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#fff' }}>SalesNest</span>
            </div>
            {[
              { name: 'Command Center', active: false },
              { name: 'Training Hub', active: true },
              { name: 'Sessions', active: false },
              { name: 'Leaderboard', active: false },
              { name: 'Integrations', active: false },
            ].map((item) => (
              <div
                key={item.name}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 8,
                  padding: '6px 8px',
                  borderRadius: 8,
                  fontSize: 11,
                  background: item.active ? 'rgba(45,212,191,0.1)' : 'transparent',
                  color: item.active ? '#2DD4BF' : '#475569',
                }}
              >
                <div
                  style={{
                    width: 6,
                    height: 6,
                    borderRadius: 2,
                    background: item.active ? '#2DD4BF' : '#1E293B',
                    flexShrink: 0,
                  }}
                />
                {item.name}
              </div>
            ))}
          </div>

          {/* Main panel */}
          <div style={{ flex: 1, padding: 20 }}>
            {/* Header */}
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 20 }}>
              <div>
                <div style={{ fontSize: 10, color: '#475569', marginBottom: 2 }}>Welcome back, Alex</div>
                <div style={{ fontSize: 13, fontWeight: 600, color: '#fff' }}>
                  Every conversation makes you better.
                </div>
              </div>
              <div style={{ fontSize: 10, fontFamily: 'monospace', color: '#334155' }}>30D ↗</div>
            </div>

            {/* KPI strip */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12, marginBottom: 16 }}>
              {[
                { label: 'WEEK SCORE', val: '87%', sub: '↑ 12% vs last week', c: '#2DD4BF' },
                { label: 'SESSIONS', val: '24', sub: '3 pending today', c: '#A78BFA' },
                { label: 'TEAM RANK', val: '#3', sub: '↑ Up 2 spots', c: '#2DD4BF' },
              ].map((m) => (
                <div
                  key={m.label}
                  style={{
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.06)',
                    borderRadius: 12,
                    padding: 12,
                  }}
                >
                  <div
                    style={{
                      fontSize: 9,
                      fontFamily: 'monospace',
                      letterSpacing: '0.12em',
                      color: '#475569',
                      marginBottom: 8,
                    }}
                  >
                    {m.label}
                  </div>
                  <div style={{ fontSize: 24, fontWeight: 700, color: '#fff', lineHeight: 1, marginBottom: 4 }}>
                    {m.val}
                  </div>
                  <div style={{ fontSize: 10, color: m.c }}>{m.sub}</div>
                </div>
              ))}
            </div>

            {/* Skill bars */}
            <div
              style={{
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid rgba(255,255,255,0.05)',
                borderRadius: 12,
                padding: 14,
              }}
            >
              <div style={{ fontSize: 10, color: '#475569', marginBottom: 12 }}>Module completion</div>
              {[
                { label: 'Pricing objections', pct: 88, color: '#2DD4BF' },
                { label: 'Discovery framework', pct: 74, color: '#A78BFA' },
                { label: 'Competitive handling', pct: 60, color: '#F59E0B' },
              ].map((bar) => (
                <div key={bar.label} style={{ marginBottom: 10 }}>
                  <div
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 10,
                      color: '#475569',
                      marginBottom: 4,
                    }}
                  >
                    <span>{bar.label}</span>
                    <span>{bar.pct}%</span>
                  </div>
                  <div
                    style={{
                      height: 4,
                      background: 'rgba(255,255,255,0.06)',
                      borderRadius: 99,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        height: '100%',
                        width: `${bar.pct}%`,
                        background: bar.color,
                        borderRadius: 99,
                      }}
                    />
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Bottom fade — dissolves dashboard into page bg */}
        <div
          aria-hidden
          style={{
            position: 'absolute',
            bottom: 0,
            left: 0,
            right: 0,
            height: 100,
            background: 'linear-gradient(to bottom, transparent, #0D1117)',
            pointerEvents: 'none',
          }}
        />
      </div>
    </div>
  )
}

// ─── HERO CONTENT OVERLAY ─────────────────────────────────────────────────────
function HeroContent({ contentRef }: { contentRef: React.RefObject<HTMLDivElement> }) {
  return (
    <div
      ref={contentRef}
      style={{
        position: 'absolute',
        inset: 0,
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'center',
        alignItems: 'center',
        zIndex: 10,
        // pointer-events none so Spline 3D scene stays interactive
        pointerEvents: 'none',
      }}
    >
      <div
        style={{
          width: '100%',
          maxWidth: 960,
          margin: '0 auto',
          padding: '0 24px',
          textAlign: 'center',
        }}
      >
        {/* Badge */}
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.94 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          transition={{ duration: 0.6, ease: [0.16, 1, 0.3, 1] }}
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 8,
            background: 'rgba(45,212,191,0.1)',
            border: '1px solid rgba(45,212,191,0.28)',
            borderRadius: 999,
            padding: '6px 18px',
            marginBottom: 32,
            pointerEvents: 'none',
          }}
        >
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: '#2DD4BF',
              display: 'inline-block',
              animation: 'pulse 2s ease-in-out infinite',
            }}
          />
          <span
            style={{
              fontSize: 12,
              fontFamily: 'monospace',
              color: '#2DD4BF',
              letterSpacing: '0.04em',
            }}
          >
            AI-powered sales training · Built for 2026
          </span>
        </motion.div>

        {/* Headline */}
        <motion.div
          initial={{ opacity: 0, y: 32 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.85, delay: 0.1, ease: [0.16, 1, 0.3, 1] }}
          style={{ marginBottom: 20 }}
        >
          <h1
            style={{
              fontSize: 'clamp(2.8rem, 7.5vw, 5.5rem)',
              fontWeight: 700,
              letterSpacing: '-0.035em',
              lineHeight: 1.05,
              color: '#fff',
              margin: 0,
            }}
          >
            Train smarter.
          </h1>
          <h1
            style={{
              fontSize: 'clamp(2.8rem, 7.5vw, 5.5rem)',
              fontWeight: 700,
              letterSpacing: '-0.035em',
              lineHeight: 1.05,
              color: '#2DD4BF',
              margin: 0,
              // Teal text glow — premium accent effect
              textShadow: '0 0 80px rgba(45,212,191,0.45), 0 0 160px rgba(45,212,191,0.15)',
            }}
          >
            Close more.
          </h1>
        </motion.div>

        {/* Body */}
        <motion.p
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.75, delay: 0.22, ease: [0.16, 1, 0.3, 1] }}
          style={{
            fontSize: 'clamp(15px, 1.6vw, 18px)',
            color: 'rgba(148,163,184,0.9)',
            lineHeight: 1.72,
            maxWidth: 560,
            margin: '0 auto 28px',
            pointerEvents: 'none',
          }}
        >
          AI roleplay, real-time scoring, and gamified practice — so your team is always getting better.{' '}
          <span style={{ color: 'rgba(203,213,225,0.65)' }}>
            Upload your company DNA and we build the rest.
          </span>
        </motion.p>

        {/* Stats */}
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          transition={{ duration: 0.9, delay: 0.38 }}
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 32,
            marginBottom: 36,
            flexWrap: 'wrap',
            pointerEvents: 'none',
          }}
        >
          {[
            { val: '2.4×', label: 'faster rep ramp' },
            { val: '89%', label: 'retention at 90 days' },
            { val: '14pt', label: 'avg score lift' },
          ].map((stat) => (
            <div key={stat.val} style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: 22, fontWeight: 700, color: '#fff' }}>{stat.val}</span>
              <span
                style={{
                  fontSize: 11,
                  color: '#64748B',
                  maxWidth: 68,
                  lineHeight: 1.4,
                  textAlign: 'left',
                }}
              >
                {stat.label}
              </span>
            </div>
          ))}
        </motion.div>

        {/* CTAs — re-enable pointer events only on buttons */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.7, delay: 0.32, ease: [0.16, 1, 0.3, 1] }}
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 16,
            pointerEvents: 'auto',
          }}
        >
          <motion.div
            whileHover={{ scale: 1.04, boxShadow: '0 0 50px rgba(45,212,191,0.45), 0 0 100px rgba(45,212,191,0.18)' }}
            whileTap={{ scale: 0.97 }}
          >
            <Link
              href="/auth/login?tab=create"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 8,
                background: '#2DD4BF',
                color: '#0D1117',
                fontSize: 15,
                fontWeight: 700,
                padding: '14px 32px',
                borderRadius: 14,
                textDecoration: 'none',
                letterSpacing: '-0.01em',
              }}
            >
              Get Started Free
              <ArrowRight size={17} />
            </Link>
          </motion.div>

          <motion.div whileHover={{ scale: 1.02 }}>
            <Link
              href="/lp/request-demo"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 12,
                color: '#94A3B8',
                fontSize: 13,
                fontFamily: 'monospace',
                textDecoration: 'none',
                letterSpacing: '0.02em',
              }}
            >
              <div
                style={{
                  width: 40,
                  height: 40,
                  borderRadius: '50%',
                  border: '1px solid rgba(255,255,255,0.15)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Play size={14} style={{ color: '#fff', marginLeft: 2 }} />
              </div>
              Watch 90-second demo
            </Link>
          </motion.div>
        </motion.div>
      </div>

      {/* Scroll nudge — animated chevron at bottom */}
      <motion.div
        initial={{ opacity: 0 }}
        animate={{ opacity: 1 }}
        transition={{ delay: 1.6, duration: 0.8 }}
        style={{
          position: 'absolute',
          bottom: 32,
          left: '50%',
          transform: 'translateX(-50%)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: 6,
          pointerEvents: 'none',
        }}
      >
        <span
          style={{
            fontSize: 9,
            fontFamily: 'monospace',
            color: '#334155',
            letterSpacing: '0.3em',
            textTransform: 'uppercase',
          }}
        >
          Scroll
        </span>
        <motion.div
          animate={{ y: [0, 6, 0] }}
          transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
        >
          <ChevronDown size={16} style={{ color: '#334155' }} />
        </motion.div>
      </motion.div>
    </div>
  )
}

// ─── MAIN EXPORT ──────────────────────────────────────────────────────────────
export function HeroSection3D() {
  const previewRef = useRef<HTMLDivElement>(null!)
  const contentRef = useRef<HTMLDivElement>(null!)

  useEffect(() => {
    let ticking = false

    const handleScroll = () => {
      if (ticking) return
      ticking = true

      requestAnimationFrame(() => {
        const scrollY = window.pageYOffset

        // Dashboard slides up at 40% scroll speed (parallax depth)
        if (previewRef.current) {
          previewRef.current.style.transform = `translateY(-${scrollY * 0.4}px)`
        }

        // Hero content fades + drifts upward as user scrolls past hero
        if (contentRef.current) {
          const maxFade = 320
          const opacity = Math.max(0, 1 - scrollY / maxFade)
          const drift = scrollY * 0.14
          contentRef.current.style.opacity = opacity.toString()
          contentRef.current.style.transform = `translateY(-${drift}px)`
        }

        ticking = false
      })
    }

    // passive: true is critical — guarantees 60fps scroll, no jank
    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <div style={{ background: '#0D1117' }}>
      {/* ── VIEWPORT HERO: Spline bg + text content overlay ── */}
      <div style={{ position: 'relative', minHeight: '100vh' }}>
        {/* 3D Spline scene — z-index 0, fills entire hero viewport */}
        <div style={{ position: 'absolute', inset: 0, zIndex: 0 }}>
          <SplineBackground />
        </div>

        {/* Text + CTAs — z-index 10, fades on scroll */}
        <HeroContent contentRef={contentRef} />
      </div>

      {/* ── PRODUCT PREVIEW: slides up with parallax on scroll ── */}
      {/* marginTop: -12vh creates a soft overlap with the hero above */}
      <div
        style={{
          position: 'relative',
          zIndex: 10,
          background: '#0D1117',
          marginTop: '-12vh',
          paddingBottom: 80,
        }}
      >
        <DashboardPreview previewRef={previewRef} />
      </div>
    </div>
  )
}
