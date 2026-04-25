'use client'

import { useEffect, useRef } from 'react'
import { Component, SalesNestHeroFooter } from '@/components/ui/hero-section'

// ─── ONBOARDING PREVIEW (product window) ─────────────────────────────────────
function DashboardPreview({ previewRef }: { previewRef: React.RefObject<HTMLDivElement> }) {
  return (
    <div
      ref={previewRef}
      style={{
        position: 'relative',
        zIndex: 10,
        width: '100%',
        maxWidth: 920,
        margin: '0 auto',
        padding: '0 28px',
        willChange: 'transform',
      }}
    >
      <p
        style={{
          margin: '0 0 16px',
          textAlign: 'center',
          fontSize: 11,
          fontFamily: 'monospace',
          letterSpacing: '0.2em',
          textTransform: 'uppercase',
          color: '#64748B',
        }}
      >
        One calm view of your program
      </p>
      <div
        style={{
          position: 'relative',
          borderRadius: 24,
          overflow: 'hidden',
          border: '1px solid rgba(255,255,255,0.09)',
          boxShadow: '0 24px 80px rgba(0,0,0,0.55), 0 0 0 1px rgba(255,255,255,0.04)',
          background: '#0D1117',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 14,
            padding: '14px 20px',
            background: '#121820',
            borderBottom: '1px solid rgba(255,255,255,0.06)',
          }}
        >
          <div style={{ display: 'flex', gap: 7 }}>
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'rgba(239,68,68,0.55)' }} />
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'rgba(245,158,11,0.55)' }} />
            <div style={{ width: 10, height: 10, borderRadius: '50%', background: 'rgba(34,197,94,0.45)' }} />
          </div>
          <div
            style={{
              flex: 1,
              height: 30,
              background: '#0D1117',
              borderRadius: 8,
              display: 'flex',
              alignItems: 'center',
              padding: '0 14px',
              border: '1px solid rgba(255,255,255,0.05)',
            }}
          >
            <span style={{ fontSize: 12, fontFamily: 'monospace', color: '#64748B' }}>
              app.salesnest.io · Onboarding
            </span>
          </div>
          <span
            style={{
              fontSize: 11,
              fontWeight: 600,
              color: '#2DD4BF',
              whiteSpace: 'nowrap',
            }}
          >
            All green
          </span>
        </div>

        <div style={{ display: 'flex', minHeight: 360, background: '#0D1117' }}>
          <aside
            style={{
              width: 200,
              flexShrink: 0,
              padding: '20px 14px',
              borderRight: '1px solid rgba(255,255,255,0.06)',
              background: '#0A0F14',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 22, paddingLeft: 6 }}>
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: 8,
                  background: '#2DD4BF',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <span style={{ fontSize: 11, fontWeight: 900, color: '#0D1117' }}>SN</span>
              </div>
              <span style={{ fontSize: 14, fontWeight: 700, color: '#F8FAFC' }}>SalesNest</span>
            </div>
            {[
              { name: 'Overview', active: true },
              { name: 'Pre-training', active: false },
              { name: 'Go-live', active: false },
              { name: 'Post-training', active: false },
              { name: 'Reports', active: false },
            ].map((item) => (
              <div
                key={item.name}
                style={{
                  padding: '11px 14px',
                  borderRadius: 10,
                  fontSize: 13,
                  marginBottom: 4,
                  fontWeight: item.active ? 600 : 400,
                  background: item.active ? 'rgba(45,212,191,0.12)' : 'transparent',
                  color: item.active ? '#2DD4BF' : '#94A3B8',
                }}
              >
                {item.name}
              </div>
            ))}
          </aside>

          <div style={{ flex: 1, padding: '28px 32px 32px' }}>
            <div style={{ marginBottom: 28 }}>
              <div style={{ fontSize: 12, color: '#64748B', marginBottom: 6 }}>March cohort · Design</div>
              <h2 style={{ margin: 0, fontSize: 22, fontWeight: 700, color: '#F8FAFC', letterSpacing: '-0.02em' }}>
                Onboarding is on rails — pre, launch, and post.
              </h2>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(168px, 1fr))',
                gap: 16,
                marginBottom: 28,
              }}
            >
              {[
                { label: 'Pre-training done', val: '94%', hint: 'ahead of start date', accent: '#2DD4BF' },
                { label: 'Go-live ready', val: '12', hint: 'people cleared this week', accent: '#94A3B8' },
                { label: 'Post-training', val: '89%', hint: 'check-ins completed', accent: '#2DD4BF' },
              ].map((k) => (
                <div
                  key={k.label}
                  style={{
                    borderRadius: 16,
                    padding: '18px 18px 16px',
                    background: 'rgba(255,255,255,0.03)',
                    border: '1px solid rgba(255,255,255,0.06)',
                  }}
                >
                  <div style={{ fontSize: 10, fontFamily: 'monospace', letterSpacing: '0.14em', color: '#64748B', marginBottom: 10 }}>
                    {k.label.toUpperCase()}
                  </div>
                  <div style={{ fontSize: 28, fontWeight: 800, color: '#fff', lineHeight: 1.1, marginBottom: 6 }}>{k.val}</div>
                  <div style={{ fontSize: 12, color: k.accent, opacity: 0.95 }}>{k.hint}</div>
                </div>
              ))}
            </div>

            <div
              style={{
                borderRadius: 16,
                padding: '20px 22px',
                background: 'rgba(255,255,255,0.02)',
                border: '1px solid rgba(255,255,255,0.06)',
              }}
            >
              <div style={{ fontSize: 11, fontFamily: 'monospace', letterSpacing: '0.12em', color: '#64748B', marginBottom: 16 }}>
                NEXT AUTOMATED STEPS
              </div>
              {[
                { t: 'Pre-training pack sent · Day -14', ok: true },
                { t: 'Role paths unlocked · Day 1', ok: true },
                { t: 'Post-training survey · Day 30', ok: false },
              ].map((row, i) => (
                <div
                  key={row.t}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '12px 0',
                    borderTop: i > 0 ? '1px solid rgba(255,255,255,0.05)' : undefined,
                    fontSize: 14,
                    color: '#E2E8F0',
                  }}
                >
                  <span>{row.t}</span>
                  <span style={{ fontSize: 12, fontWeight: 600, color: row.ok ? '#2DD4BF' : '#64748B' }}>
                    {row.ok ? 'Done' : 'Scheduled'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

// ─── MAIN EXPORT ──────────────────────────────────────────────────────────────
export function HeroSection3D() {
  const previewRef = useRef<HTMLDivElement>(null!)

  useEffect(() => {
    let ticking = false

    const handleScroll = () => {
      if (ticking) return
      ticking = true

      requestAnimationFrame(() => {
        const scrollY = window.pageYOffset
        if (previewRef.current) {
          previewRef.current.style.transform = `translateY(-${scrollY * 0.4}px)`
        }
        ticking = false
      })
    }

    window.addEventListener('scroll', handleScroll, { passive: true })
    return () => window.removeEventListener('scroll', handleScroll)
  }, [])

  return (
    <div className="bg-[#0D1117]">
      <Component footer={<SalesNestHeroFooter />} />

      <div
        style={{
          position: 'relative',
          zIndex: 10,
          background: '#0D1117',
          paddingTop: 56,
          paddingBottom: 100,
        }}
      >
        <DashboardPreview previewRef={previewRef} />
      </div>
    </div>
  )
}
