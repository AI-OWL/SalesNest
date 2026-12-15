'use client'

import { motion, useReducedMotion } from 'framer-motion'

/**
 * Outcrowd-inspired soft 3D isometric vector illustrations
 * Palette: #FFFFFF faces, #E8ECF6 shading, #4F9EE4 / #2246D4 blue accents, #9BE04D lime indicators.
 */

/** Hero diorama: 4 upright floating isometric glass UI cards on an isometric blueprint grid. */
export function HeroIsometricDiorama() {
  const reduceMotion = useReducedMotion() ?? false

  return (
    <div className="relative mx-auto w-full max-w-[760px] select-none">
      <svg
        viewBox="0 0 820 420"
        fill="none"
        className="h-auto w-full overflow-visible"
        aria-hidden
      >
        <defs>
          <radialGradient id="iso-hero-glow" cx="50%" cy="54%" r="48%">
            <stop offset="0%" stopColor="#4F9EE4" stopOpacity="0.16" />
            <stop offset="60%" stopColor="#B2CAD5" stopOpacity="0.06" />
            <stop offset="100%" stopColor="#F6F7FA" stopOpacity="0" />
          </radialGradient>
          <linearGradient id="iso-card-face" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.98" />
            <stop offset="100%" stopColor="#F3F6FC" stopOpacity="0.9" />
          </linearGradient>
          <linearGradient id="iso-blue-grad" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#6EA8FE" />
            <stop offset="100%" stopColor="#2246D4" />
          </linearGradient>
          <filter id="iso-soft-shadow" x="-20%" y="-20%" width="140%" height="140%">
            <feDropShadow dx="0" dy="16" stdDeviation="14" floodColor="#2246D4" floodOpacity="0.10" />
          </filter>
        </defs>

        {/* Soft ambient floor glow */}
        <ellipse cx="410" cy="240" rx="350" ry="135" fill="url(#iso-hero-glow)" />

        {/* Isometric elliptical orbit rings */}
        <ellipse cx="410" cy="235" rx="330" ry="118" stroke="#4F9EE4" strokeOpacity="0.18" strokeWidth="1" />
        <ellipse
          cx="410"
          cy="235"
          rx="235"
          ry="84"
          stroke="#4F9EE4"
          strokeOpacity="0.22"
          strokeWidth="1"
          strokeDasharray="4 6"
        />

        {/* Isometric blueprint grid lines on floor */}
        <g stroke="#CBD5E8" strokeOpacity="0.45" strokeWidth="0.85">
          <path d="M180 235 L410 130 L640 235 L410 340 Z" fill="#FFFFFF" fillOpacity="0.35" />
          <path d="M238 208 L468 313" />
          <path d="M295 182 L525 287" />
          <path d="M352 156 L582 261" />
          <path d="M238 262 L468 157" />
          <path d="M295 288 L525 183" />
          <path d="M352 314 L582 209" />
        </g>

        {/* Animated dashed connector pulses between cards */}
        <path
          d="M210 218 L345 185 L475 215 L605 245"
          stroke="#4F9EE4"
          strokeOpacity="0.45"
          strokeWidth="1.25"
          strokeDasharray="5 5"
        />
        <path
          d="M290 278 L410 235 L535 188"
          stroke="#9BE04D"
          strokeOpacity="0.65"
          strokeWidth="1.25"
          strokeDasharray="4 5"
        />

        {/* Floating blue & lime isometric floor diamonds */}
        <path d="M98 225 L114 217 L130 225 L114 233 Z" fill="#4F9EE4" fillOpacity="0.72" />
        <path d="M686 196 L702 188 L718 196 L702 204 Z" fill="#4F9EE4" fillOpacity="0.72" />
        <path d="M394 358 L410 350 L426 358 L410 366 Z" fill="#4F9EE4" fillOpacity="0.55" />
        <path d="M518 320 L530 314 L542 320 L530 326 Z" fill="#9BE04D" fillOpacity="0.9" />

        {/* CARD 1 (Left-back): PLAYBOOK / STATUS */}
        <motion.g
          filter="url(#iso-soft-shadow)"
          animate={reduceMotion ? undefined : { y: [0, -7, 0] }}
          transition={{ duration: 4.8, repeat: Infinity, ease: 'easeInOut' }}
        >
          <g transform="translate(145, 72) skewY(-22)">
            <rect width="128" height="148" rx="14" fill="url(#iso-card-face)" stroke="#FFFFFF" strokeWidth="1.5" />
            <rect x="0" y="0" width="5" height="148" rx="2.5" fill="#4F9EE4" fillOpacity="0.65" />
            <circle cx="22" cy="24" r="4" fill="#4F9EE4" />
            <text x="32" y="28" fill="#5F6063" fontSize="9" fontWeight="600" letterSpacing="0.08em">
              PLAYBOOK
            </text>
            <rect x="18" y="44" width="90" height="7" rx="3.5" fill="#E8ECF6" />
            <rect x="18" y="60" width="66" height="6" rx="3" fill="#EFF3FA" />
            {/* Status rows with lime & blue dots */}
            <circle cx="24" cy="88" r="5" fill="#D8F79A" />
            <circle cx="24" cy="88" r="2" fill="#4F9EE4" />
            <rect x="36" y="85" width="72" height="6" rx="3" fill="#E6ECF7" />
            <circle cx="24" cy="108" r="5" fill="#E8F3FD" />
            <rect x="36" y="105" width="58" height="6" rx="3" fill="#EFF3FA" />
            <circle cx="24" cy="128" r="5" fill="#D8F79A" />
            <rect x="36" y="125" width="64" height="6" rx="3" fill="#E6ECF7" />
          </g>
        </motion.g>

        {/* CARD 2 (Center-left, tall hero): VOICE DRILL */}
        <motion.g
          filter="url(#iso-soft-shadow)"
          animate={reduceMotion ? undefined : { y: [0, -10, 0] }}
          transition={{ duration: 5.4, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
        >
          <g transform="translate(302, 34) skewY(-22)">
            <rect width="144" height="196" rx="16" fill="url(#iso-card-face)" stroke="#FFFFFF" strokeWidth="1.5" />
            <rect x="0" y="0" width="6" height="196" rx="3" fill="url(#iso-blue-grad)" />
            <rect x="20" y="20" width="54" height="16" rx="8" fill="#EBF4FF" />
            <text x="31" y="31" fill="#4F9EE4" fontSize="8.5" fontWeight="600">
              VOICE AI
            </text>
            {/* Waveform bars */}
            <g transform="translate(22, 58)">
              {[18, 34, 24, 46, 30, 52, 22, 38, 28, 16].map((h, idx) => (
                <rect
                  key={idx}
                  x={idx * 10}
                  y={52 - h}
                  width="5"
                  height={h}
                  rx="2.5"
                  fill={idx === 3 || idx === 5 ? '#4F9EE4' : idx === 4 ? '#9BE04D' : '#DDE6F5'}
                />
              ))}
            </g>
            <rect x="20" y="128" width="98" height="7" rx="3.5" fill="#E8ECF6" />
            <rect x="20" y="144" width="74" height="6" rx="3" fill="#F1F4FA" />
            <rect x="20" y="164" width="44" height="16" rx="8" fill="#D8F79A" />
            <text x="30" y="175" fill="#1A260D" fontSize="8.5" fontWeight="600">
              94%
            </text>
          </g>
        </motion.g>

        {/* CARD 3 (Center-right): READINESS */}
        <motion.g
          filter="url(#iso-soft-shadow)"
          animate={reduceMotion ? undefined : { y: [0, -8, 0] }}
          transition={{ duration: 5.1, repeat: Infinity, ease: 'easeInOut', delay: 0.9 }}
        >
          <g transform="translate(476, 68) skewY(-22)">
            <rect width="136" height="142" rx="14" fill="url(#iso-card-face)" stroke="#FFFFFF" strokeWidth="1.5" />
            <rect x="0" y="0" width="5" height="142" rx="2.5" fill="#9BE04D" />
            <circle cx="22" cy="24" r="4" fill="#2246D4" />
            <text x="32" y="28" fill="#5F6063" fontSize="8.5" fontWeight="600" letterSpacing="0.06em">
              READINESS
            </text>
            {/* Mini rising bar chart */}
            <rect x="20" y="84" width="14" height="32" rx="4" fill="#E8ECF6" />
            <rect x="42" y="70" width="14" height="46" rx="4" fill="#CFE4FA" />
            <rect x="64" y="56" width="14" height="60" rx="4" fill="#4F9EE4" />
            <rect x="86" y="42" width="14" height="74" rx="4" fill="#9BE04D" />
            <rect x="108" y="64" width="14" height="52" rx="4" fill="#E8ECF6" />
          </g>
        </motion.g>

        {/* CARD 4 (Right-front): COACHING SIGNAL */}
        <motion.g
          filter="url(#iso-soft-shadow)"
          animate={reduceMotion ? undefined : { y: [0, -6, 0] }}
          transition={{ duration: 4.5, repeat: Infinity, ease: 'easeInOut', delay: 1.3 }}
        >
          <g transform="translate(566, 178) skewY(-22)">
            <rect width="126" height="118" rx="14" fill="url(#iso-card-face)" stroke="#FFFFFF" strokeWidth="1.5" />
            <rect x="0" y="0" width="5" height="118" rx="2.5" fill="#4F9EE4" />
            <circle cx="22" cy="24" r="4" fill="#9BE04D" />
            <rect x="34" y="21" width="64" height="6" rx="3" fill="#E2E8F5" />
            <rect x="18" y="44" width="88" height="26" rx="8" fill="#F2F7FF" />
            <rect x="28" y="54" width="56" height="6" rx="3" fill="#4F9EE4" fillOpacity="0.65" />
            <rect x="18" y="82" width="76" height="6" rx="3" fill="#E8ECF6" />
            <rect x="18" y="96" width="52" height="6" rx="3" fill="#F1F4FA" />
          </g>
        </motion.g>
      </svg>
    </div>
  )
}

/**
 * Soft 3D isometric illustrations for the sticky 01–06 Problem split & scroll-peeling Deck cards.
 * Matches the Dribbble 6.5s / 8.5s / 10.5s / 11.8s art direction.
 */
export function IsometricSceneIllustration({
  variant,
}: {
  variant: 'layers' | 'shield' | 'cylinder' | 'nodes' | 'pulse' | 'orbit'
}) {
  const reduceMotion = useReducedMotion() ?? false

  return (
    <div className="relative flex h-full w-full items-center justify-center select-none">
      <svg viewBox="0 0 380 270" fill="none" className="h-auto w-full max-w-[340px] overflow-visible" aria-hidden>
        <defs>
          <radialGradient id={`iso-glow-${variant}`} cx="50%" cy="54%" r="46%">
            <stop offset="0%" stopColor="#4F9EE4" stopOpacity="0.18" />
            <stop offset="55%" stopColor="#D8F79A" stopOpacity="0.08" />
            <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
          </radialGradient>
          <linearGradient id={`iso-blue-${variant}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#7BB8FF" />
            <stop offset="100%" stopColor="#2246D4" />
          </linearGradient>
          <linearGradient id={`iso-sky-${variant}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#EBF5FF" />
            <stop offset="100%" stopColor="#CFE4FA" />
          </linearGradient>
          <linearGradient id={`iso-lime-${variant}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#E3FBA9" />
            <stop offset="100%" stopColor="#8ED83E" />
          </linearGradient>
          <linearGradient id={`iso-glass-${variant}`} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stopColor="#FFFFFF" />
            <stop offset="100%" stopColor="#F2F6FC" />
          </linearGradient>
          <filter id={`iso-sh-${variant}`} x="-25%" y="-25%" width="150%" height="150%">
            <feDropShadow dx="0" dy="16" stdDeviation="14" floodColor="#2246D4" floodOpacity="0.13" />
          </filter>
        </defs>

        {/* Soft ambient studio glow */}
        <ellipse cx="190" cy="150" rx="158" ry="82" fill={`url(#iso-glow-${variant})`} />

        {/* Subtle dashed isometric blueprint floor */}
        <g stroke="#CBD5E8" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="3 4">
          <path d="M46 170 L190 98 L334 170 L190 242 Z" fill="#FFFFFF" fillOpacity="0.45" />
          <path d="M118 134 L262 206" />
          <path d="M118 206 L262 134" />
        </g>

        {variant === 'layers' && (
          <g filter={`url(#iso-sh-${variant})`}>
            {/* Bottom deep-blue isometric slab */}
            <path d="M190 206 L112 167 L190 128 L268 167 Z" fill={`url(#iso-blue-${variant})`} />
            <path d="M112 167 L190 206 L190 220 L112 181 Z" fill="#2A58C8" fillOpacity="0.85" />
            <path d="M268 167 L190 206 L190 220 L268 181 Z" fill="#1B3999" fillOpacity="0.72" />
            {/* Middle frosted-glass slab */}
            <motion.g
              animate={reduceMotion ? undefined : { y: [0, -7, 0] }}
              transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            >
              <path d="M190 168 L112 129 L190 90 L268 129 Z" fill={`url(#iso-glass-${variant})`} stroke="#FFFFFF" strokeWidth="1.8" />
              <path d="M112 129 L190 168 L190 179 L112 140 Z" fill="#E4ECF8" />
              <path d="M268 129 L190 168 L190 179 L268 140 Z" fill="#D2DFF2" />
              {/* Document lines on glass slab */}
              <path d="M158 126 L194 108" stroke="#4F9EE4" strokeWidth="3" strokeLinecap="round" strokeOpacity="0.55" />
              <path d="M174 134 L216 113" stroke="#CBD5E8" strokeWidth="3" strokeLinecap="round" />
              {/* Top floating lime playbook core */}
              <path d="M190 124 L152 105 L190 86 L228 105 Z" fill={`url(#iso-lime-${variant})`} stroke="#FFFFFF" strokeWidth="1.2" />
              <path d="M152 105 L190 124 L190 132 L152 113 Z" fill="#7FC932" />
              <path d="M228 105 L190 124 L190 132 L228 113 Z" fill="#6BB324" />
            </motion.g>
            {/* Floating satellite mini-cubes */}
            <motion.g animate={reduceMotion ? undefined : { y: [0, -4, 0] }} transition={{ duration: 3.4, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}>
              <path d="M78 118 L58 108 L78 98 L98 108 Z" fill="#FFFFFF" stroke="#DCE7F9" strokeWidth="1.2" />
              <path d="M58 108 L78 118 L78 134 L58 124 Z" fill="#EBF2FC" />
              <path d="M98 108 L78 118 L78 134 L98 124 Z" fill="#D8E4F6" />
            </motion.g>
            <motion.g animate={reduceMotion ? undefined : { y: [0, 5, 0] }} transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut', delay: 0.8 }}>
              <path d="M302 118 L282 108 L302 98 L322 108 Z" fill="#D8F79A" stroke="#FFFFFF" strokeWidth="1.2" />
              <path d="M282 108 L302 118 L302 132 L282 122 Z" fill="#9BE04D" />
              <path d="M322 108 L302 118 L302 132 L322 122 Z" fill="#7DC732" />
            </motion.g>
          </g>
        )}

        {variant === 'shield' && (
          <g filter={`url(#iso-sh-${variant})`}>
            {/* Layered glass base */}
            <path d="M190 218 L100 173 L190 128 L280 173 Z" fill="#FFFFFF" stroke="#DCE7F9" strokeWidth="1.6" />
            <path d="M100 173 L190 218 L190 228 L100 183 Z" fill="#E6EEF9" />
            <path d="M280 173 L190 218 L190 228 L280 183 Z" fill="#D5E1F3" />
            <path d="M190 198 L130 168 L190 138 L250 168 Z" fill={`url(#iso-sky-${variant})`} />
            {/* Floating 3D shield */}
            <motion.g
              animate={reduceMotion ? undefined : { y: [0, -8, 0] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
            >
              <path
                d="M190 36 C228 52 250 52 250 52 V108 C250 146 190 172 190 172 C190 172 130 146 130 108 V52 C130 52 152 52 190 36 Z"
                fill={`url(#iso-glass-${variant})`}
                stroke="#4F9EE4"
                strokeOpacity="0.55"
                strokeWidth="2.2"
              />
              <circle cx="190" cy="100" r="28" fill={`url(#iso-blue-${variant})`} />
              <path
                d="M177 100 L186 109 L204 91"
                stroke="#FFFFFF"
                strokeWidth="4"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
              {/* Floating lime verified badge */}
              <rect x="228" y="42" width="42" height="20" rx="10" fill={`url(#iso-lime-${variant})`} stroke="#FFFFFF" strokeWidth="1.5" />
              <circle cx="240" cy="52" r="3.5" fill="#1A260D" />
              <rect x="247" y="50" width="14" height="4" rx="2" fill="#1A260D" fillOpacity="0.65" />
            </motion.g>
          </g>
        )}

        {variant === 'cylinder' && (
          <g filter={`url(#iso-sh-${variant})`}>
            {/* Bottom tier */}
            <ellipse cx="190" cy="204" rx="64" ry="24" fill="#DCE5F4" />
            <rect x="126" y="162" width="128" height="42" fill="#F1F5FC" />
            <ellipse cx="190" cy="162" rx="64" ry="24" fill="#FFFFFF" stroke="#E2E8F5" strokeWidth="1.4" />
            {/* Middle tier */}
            <rect x="126" y="118" width="128" height="38" fill="#F8FAFE" />
            <ellipse cx="190" cy="118" rx="64" ry="24" fill="#FFFFFF" stroke="#DCE7F9" strokeWidth="1.4" />
            <rect x="148" y="136" width="22" height="8" rx="4" fill="#CFE4FA" />
            <rect x="176" y="136" width="12" height="8" rx="4" fill="#D8F79A" />
            {/* Top floating luminous ring */}
            <motion.g
              animate={reduceMotion ? undefined : { y: [0, -9, 0] }}
              transition={{ duration: 4.2, repeat: Infinity, ease: 'easeInOut' }}
            >
              <ellipse cx="190" cy="76" rx="64" ry="24" fill={`url(#iso-blue-${variant})`} />
              <ellipse cx="190" cy="68" rx="64" ry="24" fill="#FFFFFF" stroke="#4F9EE4" strokeWidth="3.5" />
              <ellipse cx="166" cy="66" rx="18" ry="7" fill={`url(#iso-lime-${variant})`} />
              <circle cx="218" cy="68" r="5" fill="#4F9EE4" />
            </motion.g>
          </g>
        )}

        {variant === 'nodes' && (
          <g filter={`url(#iso-sh-${variant})`}>
            <path d="M190 212 L106 170 L190 128 L274 170 Z" fill="#FFFFFF" stroke="#DCE7F9" strokeWidth="1.6" />
            {/* Connector beams */}
            {[
              { cx: 88, cy: 108, fill: '#FFFFFF', dot: '#4F9EE4' },
              { cx: 292, cy: 108, fill: '#FFFFFF', dot: '#2246D4' },
              { cx: 106, cy: 204, fill: '#E3FBA9', dot: '#1A260D' },
              { cx: 274, cy: 204, fill: '#EBF5FF', dot: '#4F9EE4' },
            ].map((n, i) => (
              <g key={i}>
                <line x1={n.cx} y1={n.cy} x2="190" y2="116" stroke="#4F9EE4" strokeOpacity="0.45" strokeWidth="1.8" strokeDasharray="4 4" />
                <motion.g
                  animate={reduceMotion ? undefined : { y: [0, i % 2 === 0 ? -5 : 5, 0] }}
                  transition={{ duration: 3.6 + i * 0.3, repeat: Infinity, ease: 'easeInOut' }}
                >
                  <circle cx={n.cx} cy={n.cy} r="18" fill={n.fill} stroke="#4F9EE4" strokeOpacity="0.35" strokeWidth="1.6" />
                  <circle cx={n.cx} cy={n.cy} r="6" fill={n.dot} />
                </motion.g>
              </g>
            ))}
            {/* Central luminous hub */}
            <motion.g
              animate={reduceMotion ? undefined : { y: [0, -7, 0] }}
              transition={{ duration: 3.8, repeat: Infinity, ease: 'easeInOut' }}
            >
              <circle cx="190" cy="116" r="40" fill={`url(#iso-blue-${variant})`} />
              <circle cx="190" cy="116" r="24" fill="#FFFFFF" fillOpacity="0.94" />
              <circle cx="190" cy="116" r="11" fill={`url(#iso-lime-${variant})`} />
            </motion.g>
          </g>
        )}

        {variant === 'pulse' && (
          <g filter={`url(#iso-sh-${variant})`}>
            {/* Base platform */}
            <path d="M190 220 L94 172 L190 124 L286 172 Z" fill="#FFFFFF" stroke="#DCE7F9" strokeWidth="1.6" />
            <path d="M94 172 L190 220 L190 230 L94 182 Z" fill="#E6EEF9" />
            <path d="M286 172 L190 220 L190 230 L286 182 Z" fill="#D5E1F3" />
            {/* 3D floating signal bars */}
            {[0, 1, 2, 3, 4].map((idx) => {
              const heights = [44, 74, 108, 66, 90]
              const h = heights[idx]!
              const x = 114 + idx * 32
              return (
                <motion.g
                  key={idx}
                  animate={reduceMotion ? undefined : { y: [0, -7, 0] }}
                  transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut', delay: idx * 0.22 }}
                >
                  <rect
                    x={x}
                    y={170 - h}
                    width="22"
                    height={h}
                    rx="7"
                    fill={idx === 2 ? `url(#iso-blue-${variant})` : idx === 4 ? `url(#iso-lime-${variant})` : '#E4ECF8'}
                    stroke="#FFFFFF"
                    strokeWidth="1.2"
                  />
                </motion.g>
              )
            })}
            {/* Floating trend badge */}
            <rect x="234" y="46" width="54" height="22" rx="11" fill="#FFFFFF" stroke="#DCE7F9" strokeWidth="1.4" />
            <circle cx="247" cy="57" r="4" fill="#9BE04D" />
            <rect x="255" y="55" width="22" height="4" rx="2" fill="#4F9EE4" />
          </g>
        )}

        {variant === 'orbit' && (
          <g filter={`url(#iso-sh-${variant})`}>
            <ellipse cx="190" cy="146" rx="124" ry="48" stroke="#4F9EE4" strokeOpacity="0.38" strokeWidth="1.6" />
            <ellipse cx="190" cy="146" rx="78" ry="30" stroke="#9BE04D" strokeOpacity="0.7" strokeWidth="1.6" strokeDasharray="4 4" />
            <motion.g
              animate={reduceMotion ? undefined : { y: [0, -8, 0] }}
              transition={{ duration: 4, repeat: Infinity, ease: 'easeInOut' }}
            >
              <rect x="144" y="92" width="92" height="92" rx="26" fill={`url(#iso-glass-${variant})`} stroke="#4F9EE4" strokeOpacity="0.4" strokeWidth="1.8" />
              <circle cx="190" cy="138" r="24" fill={`url(#iso-blue-${variant})`} />
              <circle cx="190" cy="138" r="10" fill={`url(#iso-lime-${variant})`} />
            </motion.g>
            <motion.circle
              cx="84"
              cy="132"
              r="12"
              fill={`url(#iso-lime-${variant})`}
              stroke="#FFFFFF"
              strokeWidth="2"
              animate={reduceMotion ? undefined : { y: [0, -6, 0] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.circle
              cx="296"
              cy="160"
              r="12"
              fill={`url(#iso-blue-${variant})`}
              stroke="#FFFFFF"
              strokeWidth="2"
              animate={reduceMotion ? undefined : { y: [0, 6, 0] }}
              transition={{ duration: 3.6, repeat: Infinity, ease: 'easeInOut', delay: 0.4 }}
            />
          </g>
        )}
      </svg>
    </div>
  )
}
