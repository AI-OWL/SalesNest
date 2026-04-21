'use client'

import { useState, useRef, useEffect, useCallback } from 'react'
import { motion, AnimatePresence } from 'framer-motion'
import {
  ShoppingBag, Zap, Snowflake, Shield, Lightbulb,
  RefreshCw, Swords, Trophy, Medal, Flame, Package,
  CheckCircle, AlertCircle, X, Lock, ChevronLeft,
  Loader2, Clock, Star,
} from 'lucide-react'
import { AppShell } from '@/components/layout/AppShell'
import { useShop, type PowerUpItem, type ShopFilter, type ActiveEffect } from '@/hooks/useShop'
import { useActiveEffects } from '@/hooks/useActiveEffects'
import Link from 'next/link'

// ─── Category config ─────────────────────────────────────────────────────────
const CATEGORIES: { key: ShopFilter; label: string }[] = [
  { key: 'all', label: 'All' },
  { key: 'protection', label: 'Protection' },
  { key: 'training', label: 'Training' },
  { key: 'boost', label: 'Boost' },
  { key: 'social', label: 'Social' },
  { key: 'cosmetic', label: 'Cosmetic' },
]

const CATEGORY_ICON_BG: Record<string, string> = {
  protection: 'rgba(59,130,246,0.15)',
  training:   'rgba(34,197,94,0.15)',
  boost:      'rgba(245,158,11,0.15)',
  social:     'rgba(99,102,241,0.12)',
  cosmetic:   'rgba(245,158,11,0.15)',
}

const CATEGORY_ICON_COLOR: Record<string, string> = {
  protection: '#3B82F6',
  training:   '#22C55E',
  boost:      '#F59E0B',
  social:     '#6366f1',
  cosmetic:   '#F59E0B',
}

const BADGE_COLOR: Record<string, { bg: string; text: string }> = {
  blue:  { bg: 'rgba(59,130,246,0.15)',  text: '#3B82F6' },
  gold:  { bg: 'rgba(245,158,11,0.15)',  text: '#F59E0B' },
  green: { bg: 'rgba(34,197,94,0.15)',   text: '#22C55E' },
  red:   { bg: 'rgba(99,102,241,0.12)',   text: '#6366f1' },
}

// ─── XP Counter with animation ───────────────────────────────────────────────
function XpCounter({ xp, prevXp }: { xp: number; prevXp: number }) {
  const [display, setDisplay] = useState(xp)
  const [floatDelta, setFloatDelta] = useState<number | null>(null)
  const [flash, setFlash] = useState<'none' | 'gain' | 'loss'>('none')
  const rafRef = useRef<number | null>(null)

  useEffect(() => {
    if (xp === prevXp) return
    const start = prevXp
    const end = xp
    const delta = end - start
    const duration = 600
    const startTime = performance.now()

    if (rafRef.current) cancelAnimationFrame(rafRef.current)

    setFlash(delta > 0 ? 'gain' : 'loss')
    setFloatDelta(delta)
    setTimeout(() => { setFlash('none'); setFloatDelta(null) }, 1400)

    const animate = (now: number) => {
      const elapsed = now - startTime
      const progress = Math.min(elapsed / duration, 1)
      const eased = 1 - Math.pow(1 - progress, 3) // easeOutCubic
      setDisplay(Math.round(start + delta * eased))
      if (progress < 1) {
        rafRef.current = requestAnimationFrame(animate)
      }
    }
    rafRef.current = requestAnimationFrame(animate)
    return () => { if (rafRef.current) cancelAnimationFrame(rafRef.current) }
  }, [xp, prevXp])

  const flashBg = flash === 'gain' ? 'rgba(34,197,94,0.2)' : flash === 'loss' ? 'rgba(229,57,53,0.2)' : 'rgba(245,158,11,0.15)'

  return (
    <div className="relative flex items-center gap-2 px-4 py-2 rounded-xl border text-sm font-semibold transition-colors duration-300"
      style={{ background: flashBg, borderColor: 'rgba(245,158,11,0.3)', color: 'var(--sn-gold)' }}>
      <Zap className="w-4 h-4" />
      {display.toLocaleString()} XP
      <AnimatePresence>
        {floatDelta !== null && (
          <motion.span
            key={floatDelta}
            initial={{ opacity: 1, y: 0 }}
            animate={{ opacity: 0, y: -40 }}
            exit={{}}
            transition={{ duration: 1.2, ease: 'easeOut' }}
            className="absolute -top-1 right-0 text-xs font-bold pointer-events-none"
            style={{ color: floatDelta > 0 ? '#22C55E' : '#E53935', zIndex: 50 }}
          >
            {floatDelta > 0 ? '+' : ''}{floatDelta.toLocaleString()} XP
          </motion.span>
        )}
      </AnimatePresence>
    </div>
  )
}

// ─── Active effects banner ────────────────────────────────────────────────────
function ActiveEffectsBanner({ effects }: { effects: ActiveEffect[] }) {
  const { timers, formatShort } = useActiveEffects(effects)
  if (!effects.length) return null

  const display = effects.slice(0, 2)
  const overflow = effects.length - 2

  return (
    <motion.div
      initial={{ opacity: 0, y: -8 }}
      animate={{ opacity: 1, y: 0 }}
      className="flex items-center gap-3 rounded-xl px-4 py-3 border"
      style={{ background: 'var(--sn-bg-elevated)', borderColor: 'rgba(245,158,11,0.25)' }}
    >
      <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0"
        style={{ animation: 'effectPulse 2s ease-in-out infinite' }} />
      <div className="flex flex-wrap gap-3 flex-1 text-sm">
        {display.map((e) => (
          <span key={e.powerup_id} className="flex items-center gap-1.5 font-medium" style={{ color: '#F59E0B' }}>
            {e.effect_type === 'xp_multiplier' && <><Zap className="w-3.5 h-3.5" /> XP Booster active — 2× XP on all calls</>}
            {e.effect_type === 'leaderboard_glow' && <><Trophy className="w-3.5 h-3.5" /> Visibility Boost active — you&apos;re glowing gold</>}
            {e.effect_type === 'streak_freeze' && <><Snowflake className="w-3.5 h-3.5" /> Streak Freeze ready</>}
            <span className="text-muted-foreground font-normal">
              · {formatShort(timers[e.powerup_id] ?? e.seconds_remaining)}
            </span>
          </span>
        ))}
        {overflow > 0 && <span className="text-muted-foreground text-xs">+{overflow} more</span>}
      </div>
    </motion.div>
  )
}

// ─── Skeleton loading ─────────────────────────────────────────────────────────
function ShopSkeleton() {
  return (
    <div className="space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl sn-skeleton" />
          <div className="space-y-2">
            <div className="w-40 h-5 rounded sn-skeleton" />
            <div className="w-56 h-3.5 rounded sn-skeleton" />
          </div>
        </div>
        <div className="flex gap-3">
          <div className="w-28 h-9 rounded-xl sn-skeleton" />
          <div className="w-24 h-9 rounded-xl sn-skeleton" />
        </div>
      </div>
      <div className="flex gap-2 flex-wrap">
        {[80, 90, 70, 60, 65, 75].map((w, i) => (
          <div key={i} className="h-7 rounded-full sn-skeleton" style={{ width: w }} />
        ))}
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {[...Array(9)].map((_, i) => (
          <div key={i} className="rounded-2xl border p-5 space-y-3 sn-skeleton-card"
            style={{ borderColor: 'var(--sn-border)', animationDelay: `${i * 40}ms` }}>
            <div className="flex items-start justify-between">
              <div className="w-11 h-11 rounded-xl sn-skeleton" />
              <div className="w-16 h-5 rounded-full sn-skeleton" />
            </div>
            <div className="space-y-2">
              <div className="w-3/4 h-4 rounded sn-skeleton" />
              <div className="w-full h-3 rounded sn-skeleton" />
              <div className="w-2/3 h-3 rounded sn-skeleton" />
            </div>
            <div className="flex items-center justify-between">
              <div className="w-16 h-4 rounded sn-skeleton" />
              <div className="w-14 h-4 rounded sn-skeleton" />
            </div>
            <div className="w-full h-8 rounded-lg sn-skeleton" />
          </div>
        ))}
      </div>
    </div>
  )
}

// ─── Purchase modal ───────────────────────────────────────────────────────────
function PurchaseModal({
  item,
  userXp,
  isPending,
  error,
  onConfirm,
  onClose,
}: {
  item: PowerUpItem
  userXp: number
  isPending: boolean
  error: string | null
  onConfirm: () => void
  onClose: () => void
}) {
  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      style={{ background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <motion.div
        className="w-full max-w-sm rounded-2xl border p-6 space-y-5"
        style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border-md)' }}
        initial={{ scale: 0.92, y: 16, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.92, y: 16, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-start justify-between">
          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-xl flex items-center justify-center text-2xl"
              style={{ background: CATEGORY_ICON_BG[item.category] }}>
              {item.icon_emoji}
            </div>
            <div>
              <p className="font-semibold text-base text-foreground">Buy {item.name}?</p>
              <p className="text-xs text-muted-foreground mt-0.5 max-w-[200px] leading-relaxed">{item.description}</p>
            </div>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* XP breakdown */}
        <div className="rounded-xl p-4 space-y-2 text-sm" style={{ background: 'var(--sn-bg-elevated)' }}>
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Your XP</span>
            <span className="font-semibold flex items-center gap-1" style={{ color: 'var(--sn-gold)' }}>
              <Zap className="w-3.5 h-3.5" />{userXp.toLocaleString()}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-muted-foreground">Cost</span>
            <span className="font-semibold text-red-400">−{item.xp_cost.toLocaleString()}</span>
          </div>
          <div className="flex justify-between items-center border-t pt-2" style={{ borderColor: 'var(--sn-border)' }}>
            <span className="text-muted-foreground">After purchase</span>
            <span className="font-bold text-foreground">{(userXp - item.xp_cost).toLocaleString()}</span>
          </div>
        </div>

        {/* Error */}
        <AnimatePresence>
          {error && (
            <motion.div
              initial={{ opacity: 0, height: 0 }}
              animate={{ opacity: 1, height: 'auto' }}
              exit={{ opacity: 0, height: 0 }}
              className="flex items-center gap-2 rounded-lg px-3 py-2.5 text-sm"
              style={{ background: 'rgba(229,57,53,0.12)', color: '#E53935' }}
            >
              <AlertCircle className="w-4 h-4 flex-shrink-0" />
              {error}
            </motion.div>
          )}
        </AnimatePresence>

        {/* Actions */}
        <div className="flex gap-2">
          <button
            onClick={onClose}
            className="flex-1 py-2.5 rounded-xl border text-sm font-medium text-muted-foreground hover:text-foreground transition-colors"
            style={{ borderColor: 'var(--sn-border-md)' }}
          >
            Cancel
          </button>
          <button
            onClick={onConfirm}
            disabled={isPending}
            className="flex-1 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90 active:scale-95 disabled:opacity-60 flex items-center justify-center gap-2"
            style={{ background: 'var(--sn-red)' }}
          >
            {isPending ? (
              <><Loader2 className="w-4 h-4 animate-spin" /> Buying...</>
            ) : (
              <>Confirm · <Zap className="w-3.5 h-3.5" />{item.xp_cost}</>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>
  )
}

// ─── Inventory modal ──────────────────────────────────────────────────────────
function InventoryModal({
  items,
  activeEffects,
  onUse,
  onClose,
}: {
  items: Array<{ powerup_id: string; name: string; description: string; icon_emoji: string; category: string; quantity: number; is_permanent: boolean; can_use: boolean }>
  activeEffects: ActiveEffect[]
  onUse: (id: string) => void
  onClose: () => void
}) {
  const { timers, formatShort } = useActiveEffects(activeEffects)

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-4"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.15 }}
      style={{ background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(6px)' }}
      onClick={onClose}
    >
      <motion.div
        className="w-full max-w-md rounded-2xl border overflow-hidden"
        style={{ background: 'var(--sn-bg-card)', borderColor: 'var(--sn-border-md)' }}
        initial={{ scale: 0.92, y: 16, opacity: 0 }}
        animate={{ scale: 1, y: 0, opacity: 1 }}
        exit={{ scale: 0.92, y: 16, opacity: 0 }}
        transition={{ type: 'spring', stiffness: 320, damping: 28 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-5 py-4 border-b" style={{ borderColor: 'var(--sn-border)' }}>
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-muted-foreground" />
            <h2 className="font-semibold text-foreground">Your Inventory</h2>
          </div>
          <button onClick={onClose} className="text-muted-foreground hover:text-foreground transition-colors p-1">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="max-h-[70vh] overflow-y-auto">
          {/* Active effects */}
          {activeEffects.length > 0 && (
            <div className="px-5 py-4 border-b" style={{ borderColor: 'var(--sn-border)' }}>
              <p className="text-xs font-semibold uppercase tracking-widest text-muted-foreground mb-3">Active Effects</p>
              <div className="space-y-2">
                {activeEffects.map((e) => (
                  <div key={e.powerup_id} className="flex items-center gap-3 text-sm">
                    <span className="w-2 h-2 rounded-full bg-amber-400 flex-shrink-0"
                      style={{ animation: 'effectPulse 2s ease-in-out infinite' }} />
                    <span className="flex-1 text-foreground font-medium capitalize">
                      {e.effect_type.replace(/_/g, ' ')}
                    </span>
                    <span className="text-amber-400 font-mono text-xs">
                      {formatShort(timers[e.powerup_id] ?? e.seconds_remaining)}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {items.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-16 px-8 text-center gap-4">
              <div className="w-16 h-16 rounded-2xl flex items-center justify-center text-3xl"
                style={{ background: 'var(--sn-bg-elevated)' }}>
                🎒
              </div>
              <div>
                <p className="font-semibold text-foreground">Nothing here yet</p>
                <p className="text-sm text-muted-foreground mt-1">Buy something from the shop to get started</p>
              </div>
              <button
                onClick={onClose}
                className="px-4 py-2 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
                style={{ background: 'var(--sn-red)' }}
              >
                Back to Shop
              </button>
            </div>
          ) : (
            <div className="divide-y" style={{ borderColor: 'var(--sn-border)' }}>
              {items.map((item, idx) => {
                const activeEffect = activeEffects.find((e) => e.powerup_id === item.powerup_id)
                return (
                  <motion.div
                    key={item.powerup_id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ delay: idx * 0.05 }}
                    className="flex items-center gap-4 px-5 py-4"
                  >
                    <div className="w-10 h-10 rounded-xl flex items-center justify-center text-xl flex-shrink-0"
                      style={{ background: CATEGORY_ICON_BG[item.category] }}>
                      {item.icon_emoji}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="font-medium text-sm text-foreground">{item.name}</p>
                        <span className="text-xs text-muted-foreground border rounded-full px-1.5 py-0.5"
                          style={{ borderColor: 'var(--sn-border)' }}>
                          ×{item.quantity}
                        </span>
                        {item.is_permanent && (
                          <span className="text-xs px-1.5 py-0.5 rounded-full"
                            style={{ background: 'rgba(245,158,11,0.15)', color: '#F59E0B' }}>
                            Permanent
                          </span>
                        )}
                      </div>
                      {activeEffect ? (
                        <p className="text-xs mt-0.5" style={{ color: '#F59E0B' }}>
                          Active: {formatShort(timers[item.powerup_id] ?? activeEffect.seconds_remaining)}
                        </p>
                      ) : (
                        <p className="text-xs text-muted-foreground mt-0.5 truncate">{item.description}</p>
                      )}
                    </div>
                    {item.powerup_id === 'streak_freeze' ? (
                      <span className="text-xs px-2.5 py-1.5 rounded-lg font-medium"
                        style={{ background: 'var(--sn-bg-elevated)', color: 'var(--sn-text-2)' }}>
                        Auto-use
                      </span>
                    ) : item.is_permanent ? (
                      <button
                        onClick={() => onUse(item.powerup_id)}
                        className="text-xs px-3 py-1.5 rounded-lg font-semibold text-white transition-all hover:opacity-90"
                        style={{ background: 'var(--sn-blue)' }}
                      >
                        Apply
                      </button>
                    ) : item.can_use ? (
                      <button
                        onClick={() => onUse(item.powerup_id)}
                        className="text-xs px-3 py-1.5 rounded-lg font-semibold text-white transition-all hover:opacity-90 active:scale-95"
                        style={{ background: 'var(--sn-red)' }}
                      >
                        Activate
                      </button>
                    ) : (
                      <span className="text-xs px-2.5 py-1.5 rounded-lg font-medium"
                        style={{ background: 'var(--sn-bg-elevated)', color: '#F59E0B' }}>
                        Active
                      </span>
                    )}
                  </motion.div>
                )
              })}
            </div>
          )}
        </div>
      </motion.div>
    </motion.div>
  )
}

// ─── Power-up card ────────────────────────────────────────────────────────────
function PowerUpCard({
  item,
  index,
  userStreak,
  onBuy,
}: {
  item: PowerUpItem
  index: number
  userStreak: number
  onBuy: (item: PowerUpItem) => void
}) {
  const iconBg = CATEGORY_ICON_BG[item.category] ?? 'rgba(255,255,255,0.05)'
  const iconColor = CATEGORY_ICON_COLOR[item.category] ?? '#8B90A7'
  const badgeStyle = item.badge_label && item.badge_color ? BADGE_COLOR[item.badge_color] : null

  const isDisabled = !item.can_afford || item.is_maxed || item.is_locked
  const opacity = item.is_locked ? 0.5 : item.is_maxed ? 0.65 : item.can_afford ? 1 : 0.55

  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity, y: 0 }}
      transition={{ delay: index * 0.04, duration: 0.2 }}
      whileHover={isDisabled ? {} : { y: -2, transition: { duration: 0.15 } }}
      className="rounded-2xl border p-5 flex flex-col gap-3.5 relative"
      style={{
        background: 'var(--sn-bg-card)',
        borderColor: item.can_afford && !item.is_maxed && !item.is_locked ? 'var(--sn-border-md)' : 'var(--sn-border)',
        transition: 'border-color 150ms ease',
      }}
    >
      {/* Badge */}
      {badgeStyle && item.badge_label && (
        <div className="absolute top-3 right-3 text-[10px] font-semibold px-2 py-0.5 rounded-full"
          style={{ background: badgeStyle.bg, color: badgeStyle.text }}>
          {item.badge_label}
        </div>
      )}

      {/* Icon */}
      <div className="w-11 h-11 rounded-xl flex items-center justify-center text-xl flex-shrink-0"
        style={{ background: iconBg, color: iconColor }}>
        {item.icon_emoji}
      </div>

      {/* Text */}
      <div className="flex-1 space-y-1">
        <p className="font-semibold text-sm text-foreground leading-tight">{item.name}</p>
        <p className="text-xs text-muted-foreground leading-relaxed line-clamp-2">{item.description}</p>
        {item.is_locked && (
          <p className="text-[11px] mt-1" style={{ color: 'var(--sn-text-3)' }}>
            <Lock className="w-3 h-3 inline mr-0.5" />
            Requires {item.requires_streak}-day streak · Your streak: {userStreak}
          </p>
        )}
      </div>

      {/* Price row */}
      <div className="flex items-center gap-2">
        <span className="flex items-center gap-1 text-sm font-bold" style={{ color: 'var(--sn-gold)' }}>
          <Zap className="w-3.5 h-3.5" />{item.xp_cost.toLocaleString()}
        </span>
        {item.owned > 0 && (
          <span className="text-xs text-muted-foreground">· Owned: {item.owned}</span>
        )}
        {item.is_permanent && (
          <span className="text-[10px] px-1.5 py-0.5 rounded-full ml-auto"
            style={{ background: 'rgba(245,158,11,0.12)', color: '#F59E0B' }}>
            Permanent
          </span>
        )}
      </div>

      {/* Buy button */}
      {item.is_locked ? (
        <div className="w-full py-2 rounded-xl text-xs font-medium text-center"
          style={{ background: 'var(--sn-bg-elevated)', color: 'var(--sn-text-3)' }}>
          <Lock className="w-3 h-3 inline mr-1" />Locked
        </div>
      ) : item.is_maxed ? (
        <div className="w-full py-2 rounded-xl text-xs font-medium text-center"
          style={{ background: 'var(--sn-bg-elevated)', color: 'var(--sn-text-3)' }}>
          Max owned
        </div>
      ) : (
        <button
          onClick={() => onBuy(item)}
          disabled={!item.can_afford}
          className="w-full py-2 rounded-xl text-xs font-semibold transition-all active:scale-95 disabled:cursor-not-allowed"
          style={{
            background: item.can_afford ? 'var(--sn-red)' : 'var(--sn-bg-elevated)',
            color: item.can_afford ? '#fff' : 'var(--sn-text-3)',
          }}
        >
          {item.can_afford ? 'Buy' : 'Need more XP'}
        </button>
      )}
    </motion.div>
  )
}

// ─── Toast component ──────────────────────────────────────────────────────────
interface ToastMsg { id: string; type: 'success' | 'error'; text: string }

function Toast({ msg, onDismiss }: { msg: ToastMsg; onDismiss: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDismiss, msg.type === 'error' ? 6000 : 3000)
    return () => clearTimeout(t)
  }, [msg, onDismiss])

  return (
    <motion.div
      initial={{ opacity: 0, y: 16, scale: 0.95 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 16, scale: 0.95 }}
      transition={{ type: 'spring', stiffness: 280, damping: 24 }}
      className="flex items-center gap-3 rounded-xl px-4 py-3 border text-sm font-medium shadow-xl cursor-pointer"
      style={{
        background: msg.type === 'success' ? 'rgba(34,197,94,0.12)' : 'rgba(229,57,53,0.12)',
        borderColor: msg.type === 'success' ? 'rgba(34,197,94,0.3)' : 'rgba(229,57,53,0.4)',
        color: msg.type === 'success' ? '#22C55E' : '#E53935',
        maxWidth: '320px',
      }}
      onClick={onDismiss}
    >
      {msg.type === 'success' ? <CheckCircle className="w-4 h-4 flex-shrink-0" /> : <AlertCircle className="w-4 h-4 flex-shrink-0" />}
      {msg.text}
    </motion.div>
  )
}

// ─── Main shop page ───────────────────────────────────────────────────────────
export default function ShopPage() {
  const { data, isLoading, isError, refetch, purchase, useItem } = useShop()
  const [filter, setFilter] = useState<ShopFilter>('all')
  const [buyingItem, setBuyingItem] = useState<PowerUpItem | null>(null)
  const [buyError, setBuyError] = useState<string | null>(null)
  const [showInventory, setShowInventory] = useState(false)
  const [toasts, setToasts] = useState<ToastMsg[]>([])
  const prevXpRef = useRef<number>(0)

  const currentXp = data?.xp ?? 0
  const prevXp = prevXpRef.current

  // Track XP changes for animation
  useEffect(() => {
    if (data?.xp !== undefined) {
      prevXpRef.current = currentXp
    }
  }, [data?.xp, currentXp])

  const addToast = useCallback((type: 'success' | 'error', text: string) => {
    const id = `toast-${Date.now()}`
    setToasts((t) => [...t, { id, type, text }])
  }, [])

  const removeToast = useCallback((id: string) => {
    setToasts((t) => t.filter((x) => x.id !== id))
  }, [])

  const filtered = filter === 'all' ? (data?.items ?? []) : (data?.items ?? []).filter((i) => i.category === filter)
  const inventoryItems = (data?.items ?? []).filter((i) => i.owned > 0)
  const activeEffects = data?.active_effects ?? []

  function handleBuy(item: PowerUpItem) {
    setBuyError(null)
    setBuyingItem(item)
  }

  function confirmPurchase() {
    if (!buyingItem) return
    purchase.mutate(buyingItem.id, {
      onSuccess: (result) => {
        setTimeout(() => setBuyingItem(null), 120)
        addToast('success', `${result.item.icon_emoji} ${result.item.name} added to inventory!`)
        setBuyError(null)
      },
      onError: (err) => {
        const msg = err?.message ?? 'Something went wrong — please try again'
        setBuyError(
          msg.includes('insufficient_xp') ? "You don't have enough XP for this" :
          msg.includes('max_owned') ? 'You already own the maximum amount' :
          msg.includes('streak_required') ? 'You need a longer streak to unlock this' :
          msg
        )
      },
    })
  }

  function handleUseItem(powerup_id: string) {
    useItem.mutate(
      { powerup_id },
      {
        onSuccess: () => {
          addToast('success', 'Power-up activated!')
          setShowInventory(false)
        },
        onError: () => addToast('error', 'Could not activate this item. Try again.'),
      },
    )
  }

  return (
    <AppShell>
      <div className="page-enter p-6 max-w-5xl mx-auto space-y-6 pb-20">

        {/* ── Header ── */}
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
          className="flex items-center justify-between flex-wrap gap-4"
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl flex items-center justify-center"
              style={{ background: 'var(--sn-red-soft)' }}>
              <ShoppingBag className="w-5 h-5" style={{ color: 'var(--sn-red)' }} />
            </div>
            <div>
              <h1 className="text-2xl font-bold text-foreground">Power-Up Shop</h1>
              <p className="text-sm text-muted-foreground">Spend XP to boost your training</p>
            </div>
          </div>

          <div className="flex items-center gap-3">
            <XpCounter xp={currentXp} prevXp={prevXp} />
            <button
              onClick={() => setShowInventory(true)}
              className="flex items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground transition-colors px-3 py-2 rounded-xl border"
              style={{ borderColor: 'var(--sn-border)' }}
            >
              <Package className="w-4 h-4" />
              Inventory
              {inventoryItems.length > 0 && (
                <span className="w-4 h-4 rounded-full text-[10px] font-bold flex items-center justify-center text-white"
                  style={{ background: 'var(--sn-red)' }}>
                  {inventoryItems.length}
                </span>
              )}
            </button>
          </div>
        </motion.div>

        {isLoading ? (
          <ShopSkeleton />
        ) : isError ? (
          <div className="flex flex-col items-center justify-center py-24 gap-4 text-center">
            <AlertCircle className="w-10 h-10 text-muted-foreground" />
            <div>
              <p className="font-semibold text-foreground">Couldn&apos;t load the shop</p>
              <p className="text-sm text-muted-foreground mt-1">Check your connection and try again.</p>
            </div>
            <button
              onClick={() => refetch()}
              className="px-5 py-2.5 rounded-xl text-sm font-semibold text-white transition-all hover:opacity-90"
              style={{ background: 'var(--sn-red)' }}
            >
              Try again
            </button>
          </div>
        ) : (
          <>
            {/* ── Active effects banner ── */}
            <AnimatePresence>
              {activeEffects.length > 0 && (
                <ActiveEffectsBanner effects={activeEffects} />
              )}
            </AnimatePresence>

            {/* ── Category filters ── */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              transition={{ delay: 0.05 }}
              className="flex flex-wrap gap-2"
            >
              {CATEGORIES.map(({ key, label }) => (
                <button
                  key={key}
                  onClick={() => setFilter(key)}
                  className="px-3.5 py-1.5 rounded-full text-xs font-semibold border transition-all"
                  style={{
                    borderColor: filter === key ? 'var(--sn-red)' : 'var(--sn-border)',
                    background: filter === key ? 'var(--sn-red-soft)' : 'transparent',
                    color: filter === key ? 'var(--sn-red)' : 'var(--sn-text-2)',
                  }}
                >
                  {label}
                </button>
              ))}
            </motion.div>

            {/* ── Grid ── */}
            {filtered.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-20 gap-4 text-center">
                <div className="w-14 h-14 rounded-2xl flex items-center justify-center text-3xl"
                  style={{ background: 'var(--sn-bg-elevated)' }}>
                  🛍️
                </div>
                <div>
                  <p className="font-semibold text-foreground">No {filter} items available</p>
                  <p className="text-sm text-muted-foreground mt-1">Try a different category.</p>
                </div>
                <button
                  onClick={() => setFilter('all')}
                  className="text-sm font-medium transition-colors hover:text-foreground"
                  style={{ color: 'var(--sn-red)' }}
                >
                  View all items
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {filtered.map((item, i) => (
                  <PowerUpCard
                    key={item.id}
                    item={item}
                    index={i}
                    userStreak={data?.streak ?? 0}
                    onBuy={handleBuy}
                  />
                ))}
              </div>
            )}
          </>
        )}

        {/* ── Modals ── */}
        <AnimatePresence>
          {buyingItem && (
            <PurchaseModal
              key="purchase-modal"
              item={buyingItem}
              userXp={currentXp}
              isPending={purchase.isPending}
              error={buyError}
              onConfirm={confirmPurchase}
              onClose={() => { setBuyingItem(null); setBuyError(null) }}
            />
          )}
        </AnimatePresence>

        <AnimatePresence>
          {showInventory && (
            <InventoryModal
              key="inventory-modal"
              items={inventoryItems.map((i) => ({
                powerup_id: i.id,
                name: i.name,
                description: i.description,
                icon_emoji: i.icon_emoji,
                category: i.category,
                quantity: i.owned,
                is_permanent: i.is_permanent,
                can_use: !activeEffects.some((e) => e.powerup_id === i.id),
              }))}
              activeEffects={activeEffects}
              onUse={handleUseItem}
              onClose={() => setShowInventory(false)}
            />
          )}
        </AnimatePresence>

        {/* ── Toast stack ── */}
        <div className="fixed bottom-6 right-6 z-[60] flex flex-col gap-2 items-end">
          <AnimatePresence>
            {toasts.map((msg) => (
              <Toast key={msg.id} msg={msg} onDismiss={() => removeToast(msg.id)} />
            ))}
          </AnimatePresence>
        </div>
      </div>
    </AppShell>
  )
}
