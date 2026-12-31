'use client'

import { useEffect } from 'react'
import { onCLS, onFCP, onINP, onLCP, onTTFB, type Metric } from 'web-vitals'

function report(metric: Metric) {
  if (process.env.NODE_ENV === 'development') {
    // Chrome Performance + React Profiler remain the source of deep dives; this surfaces field data in dev.
    console.debug('[Web Vitals]', metric.name, Math.round(metric.value), metric.rating ?? '')
  }

  const url = process.env.NEXT_PUBLIC_WEB_VITALS_ENDPOINT?.trim()
  if (!url || typeof navigator === 'undefined') return

  const body = JSON.stringify({
    name: metric.name,
    value: metric.value,
    id: metric.id,
    rating: metric.rating,
    delta: metric.delta,
    navigationType: metric.navigationType,
    path: typeof window !== 'undefined' ? window.location.pathname.replace(/^\/assess\/.+/, '/assess/[token]') : '',
  })

  try {
    if (navigator.sendBeacon) {
      const ok = navigator.sendBeacon(url, new Blob([body], { type: 'application/json' }))
      if (ok) return
    }
  } catch {
    /* fall through */
  }

  void fetch(url, {
    method: 'POST',
    body,
    keepalive: true,
    headers: { 'Content-Type': 'application/json' },
  }).catch(() => {})
}

/**
 * Collect LCP / INP / CLS (and FCP / TTFB) for production monitoring.
 * Set NEXT_PUBLIC_WEB_VITALS_ENDPOINT to POST JSON to your analytics sink.
 */
export function WebVitalsReporter() {
  useEffect(() => {
    onLCP(report)
    onINP(report)
    onCLS(report)
    onFCP(report)
    onTTFB(report)
  }, [])
  return null
}
