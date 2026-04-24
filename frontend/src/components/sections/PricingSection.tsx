'use client'

import { motion } from 'framer-motion'
import { Check, Zap, Building2, ArrowRight } from 'lucide-react'
import { fadeUp, scaleIn, staggerContainer, viewportOnce } from '@/lib/animations'

const starterFeatures = [
  '3 managers · unlimited reps',
  'Company DNA engine',
  'AI voice simulations',
  '5 active training modules',
  'Session scoring & feedback',
  'Manager readiness dashboard',
  'Email support',
]

const proFeatures = [
  'Everything in Starter',
  'Unlimited managers & modules',
  'CRM integration (HubSpot, Salesforce)',
  'Custom AI personas',
  'Advanced skill gap analytics',
  'Priority support + CSM',
  'Custom onboarding',
  'SSO + SCIM provisioning',
]

export function PricingSection() {
  return (
    <section
      id="pricing"
      style={{ padding: 'clamp(4rem,8vh,6rem) 0', position: 'relative', overflow: 'hidden' }}
    >
      {/* Background grid */}
      <div
        aria-hidden
        style={{
          position: 'absolute',
          inset: 0,
          pointerEvents: 'none',
          backgroundImage:
            'linear-gradient(to right, rgba(255,255,255,0.025) 1px, transparent 1px), linear-gradient(to bottom, rgba(255,255,255,0.025) 1px, transparent 1px)',
          backgroundSize: '32px 32px',
          maskImage: 'radial-gradient(ellipse at center, black 20%, transparent 80%)',
          WebkitMaskImage: 'radial-gradient(ellipse at center, black 20%, transparent 80%)',
        }}
      />

      <div
        style={{
          maxWidth: 1024,
          margin: '0 auto',
          padding: '0 clamp(20px,4vw,48px)',
          position: 'relative',
        }}
      >
        {/* Header */}
        <motion.div
          variants={staggerContainer}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          style={{ textAlign: 'center', marginBottom: 56 }}
        >
          <motion.div
            variants={fadeUp}
            style={{
              fontFamily: 'var(--font-mono, monospace)',
              fontSize: 10,
              fontWeight: 500,
              letterSpacing: '0.26em',
              textTransform: 'uppercase',
              color: 'var(--teal)',
              marginBottom: 16,
            }}
          >
            Pricing
          </motion.div>
          <motion.h2
            variants={fadeUp}
            style={{
              fontFamily: 'var(--font-display)',
              fontSize: 'clamp(30px, 4vw, 48px)',
              fontWeight: 700,
              letterSpacing: '-0.035em',
              color: '#fff',
              lineHeight: 1.05,
              marginBottom: 16,
            }}
          >
            Pricing based on your success
          </motion.h2>
          <motion.p
            variants={fadeUp}
            style={{ color: 'rgba(255,255,255,0.4)', maxWidth: 440, margin: '0 auto', fontSize: 16, lineHeight: 1.65 }}
          >
            One price, all features. No per-seat surprises. Cancel any time.
          </motion.p>
        </motion.div>

        {/* Cards */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))',
            gap: 32,
            maxWidth: 800,
            margin: '0 auto',
          }}
        >
          {/* Starter */}
          <motion.div
            variants={scaleIn}
            initial="hidden"
            whileInView="visible"
            viewport={viewportOnce}
            whileHover={{ y: -6 }}
            style={{
              position: 'relative',
              background: 'rgba(255,255,255,0.03)',
              border: '1px solid rgba(255,255,255,0.08)',
              borderRadius: 20,
              padding: 32,
              display: 'flex',
              flexDirection: 'column',
            }}
          >
            <div style={{ position: 'absolute', top: -10, left: -10, color: 'rgba(255,255,255,0.15)', fontSize: 18 }}>+</div>
            <div style={{ position: 'absolute', top: -10, right: -10, color: 'rgba(255,255,255,0.15)', fontSize: 18 }}>+</div>

            <div style={{ marginBottom: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Zap size={16} style={{ color: 'var(--teal)' }} />
                <span style={{ fontSize: 14, fontWeight: 600, color: '#fff' }}>Starter</span>
              </div>
              <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)' }}>Perfect for growing sales teams</p>
            </div>

            <div style={{ marginBottom: 28 }}>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, marginBottom: 4 }}>
                <span style={{ color: 'rgba(255,255,255,0.5)', fontSize: 20 }}>$</span>
                <span style={{ fontSize: 52, fontWeight: 800, color: '#fff', lineHeight: 1, letterSpacing: '-0.03em' }}>299</span>
                <span style={{ color: 'rgba(255,255,255,0.4)', marginBottom: 4 }}>/month</span>
              </div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.35)' }}>or $249/mo billed annually — save 17%</div>
            </div>

            <motion.a
              href="/auth/login?tab=create"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.98 }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                width: '100%',
                border: '1px solid rgba(255,255,255,0.18)',
                color: '#fff',
                fontSize: 14,
                fontWeight: 600,
                padding: '12px 0',
                borderRadius: 12,
                marginBottom: 28,
                textDecoration: 'none',
                transition: 'border-color 0.2s, background 0.2s',
              }}
              onMouseEnter={(e) => {
                ;(e.currentTarget as HTMLElement).style.borderColor = 'rgba(61,255,192,0.4)'
                ;(e.currentTarget as HTMLElement).style.background = 'rgba(61,255,192,0.04)'
              }}
              onMouseLeave={(e) => {
                ;(e.currentTarget as HTMLElement).style.borderColor = 'rgba(255,255,255,0.18)'
                ;(e.currentTarget as HTMLElement).style.background = 'transparent'
              }}
            >
              Start free trial <ArrowRight size={14} />
            </motion.a>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
              {starterFeatures.map((f) => (
                <div key={f} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <Check size={14} style={{ color: 'var(--teal)', flexShrink: 0, marginTop: 2 }} />
                  <span style={{ fontSize: 14, color: 'rgba(255,255,255,0.7)' }}>{f}</span>
                </div>
              ))}
            </div>
          </motion.div>

          {/* Pro */}
          <motion.div
            variants={scaleIn}
            initial="hidden"
            whileInView="visible"
            viewport={viewportOnce}
            whileHover={{ y: -6 }}
            style={{
              position: 'relative',
              background: 'rgba(61,255,192,0.04)',
              border: '1px solid rgba(61,255,192,0.28)',
              borderRadius: 20,
              padding: 32,
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 0 60px rgba(61,255,192,0.07), inset 0 1px 0 rgba(61,255,192,0.18)',
            }}
          >
            {/* Spinning conic gradient border accent */}
            <div
              aria-hidden
              style={{
                position: 'absolute',
                inset: -1,
                borderRadius: 21,
                background: 'conic-gradient(from 180deg at 50% 50%, transparent 0deg, rgba(61,255,192,0.5) 180deg, transparent 360deg)',
                animation: 'spin 5s linear infinite',
                opacity: 0.12,
                pointerEvents: 'none',
              }}
            />

            <div
              style={{
                position: 'absolute',
                top: 16,
                right: 16,
                background: 'var(--teal)',
                color: 'var(--cosmos-base, #0c0c1a)',
                fontSize: 11,
                fontWeight: 700,
                padding: '3px 10px',
                borderRadius: 999,
              }}
            >
              Most popular
            </div>

            <div style={{ marginBottom: 24 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 8 }}>
                <Building2 size={16} style={{ color: 'var(--teal)' }} />
                <span style={{ fontSize: 14, fontWeight: 600, color: '#fff' }}>Pro</span>
              </div>
              <p style={{ fontSize: 12, color: 'rgba(255,255,255,0.45)' }}>For serious revenue organisations</p>
            </div>

            <div style={{ marginBottom: 28 }}>
              <div style={{ display: 'flex', alignItems: 'flex-end', gap: 4, marginBottom: 4 }}>
                <span style={{ color: 'var(--teal)', fontSize: 20 }}>$</span>
                <span style={{ fontSize: 52, fontWeight: 800, color: '#fff', lineHeight: 1, letterSpacing: '-0.03em' }}>699</span>
                <span style={{ color: 'rgba(255,255,255,0.4)', marginBottom: 4 }}>/month</span>
              </div>
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,0.4)' }}>or $579/mo billed annually — save 17%</div>
            </div>

            <motion.a
              href="/auth/login?tab=create&plan=pro"
              whileHover={{ scale: 1.02, boxShadow: '0 0 30px rgba(61,255,192,0.4)' }}
              whileTap={{ scale: 0.98 }}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                width: '100%',
                background: 'var(--teal)',
                color: 'var(--cosmos-base, #0c0c1a)',
                fontSize: 14,
                fontWeight: 700,
                padding: '12px 0',
                borderRadius: 12,
                marginBottom: 28,
                textDecoration: 'none',
                transition: 'background 0.2s',
              }}
              onMouseEnter={(e) => {
                ;(e.currentTarget as HTMLElement).style.background = '#5fffd0'
              }}
              onMouseLeave={(e) => {
                ;(e.currentTarget as HTMLElement).style.background = 'var(--teal)'
              }}
            >
              Get started now <ArrowRight size={14} />
            </motion.a>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12, flex: 1 }}>
              {proFeatures.map((f) => (
                <div key={f} style={{ display: 'flex', gap: 12, alignItems: 'flex-start' }}>
                  <Check size={14} style={{ color: 'var(--teal)', flexShrink: 0, marginTop: 2 }} />
                  <span style={{ fontSize: 14, color: 'rgba(255,255,255,0.7)' }}>{f}</span>
                </div>
              ))}
            </div>
          </motion.div>
        </div>

        {/* Enterprise callout */}
        <motion.div
          variants={fadeUp}
          initial="hidden"
          whileInView="visible"
          viewport={viewportOnce}
          style={{
            marginTop: 32,
            textAlign: 'center',
            padding: 24,
            border: '1px dashed rgba(255,255,255,0.12)',
            borderRadius: 20,
            maxWidth: 800,
            margin: '32px auto 0',
          }}
        >
          <p style={{ color: 'rgba(255,255,255,0.45)', fontSize: 14 }}>
            <span style={{ color: '#fff', fontWeight: 500 }}>Enterprise team of 50+?</span>{' '}
            Custom pricing, dedicated infrastructure, SLA, and white-glove onboarding.{' '}
            <a href="mailto:enterprise@salesnest.org" style={{ color: 'var(--teal)', textDecoration: 'none' }}>
              Talk to us →
            </a>
          </p>
        </motion.div>
      </div>
    </section>
  )
}
