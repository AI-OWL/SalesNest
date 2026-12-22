'use client'

import type { ReactNode } from 'react'
import { motion, useReducedMotion } from 'framer-motion'
import { cn } from '@/lib/utils'

/** Title-matched illustrations for the landing problem section. */
export type ProblemScene =
  | 'diverge'
  | 'late'
  | 'live'
  | 'ramp'
  | 'dust'
  | 'guess'
  | 'scale'
  | 'scorecard'
  | 'unread'
  | 'forecast'
  | 'quiet'
  | 'exit'
  | 'churn'
  | 'leak'
  | 'cost'
  | 'delayed'

/* Blue carries the scene; amber / red only mark the thing that is going wrong. */
const mix = (token: string, pct: number, base = 'var(--s1)') =>
  `color-mix(in oklab, var(${token}) ${pct}%, ${base})`

const C = {
  card: 'var(--s1)',
  blue: 'var(--blue)',
  deep: mix('--blue', 62, 'var(--t1)'),
  mid: mix('--blue', 55),
  soft: mix('--blue', 28),
  pale: mix('--blue', 14),
  mist: mix('--blue', 7),
  edge: mix('--blue', 20),
  ink: 'var(--t1)',
  text: 'var(--t2)',
  dust: mix('--t3', 42),
  warn: 'var(--a)',
  warnSoft: mix('--a', 20),
  coin: mix('--a', 62),
  bad: 'var(--r)',
  badSoft: mix('--r', 14),
} as const

/* Skin and hair are illustration pigments, not UI colors, so they have no token. */
const SKIN = ['#F3C6A5', '#C98B62', '#8D5A3C', '#E8B08A'] as const
const HAIR = ['#2B2F45', '#4A2F27', '#1D1B22', '#7A4A2B'] as const

const SHADOW = {
  filter: 'drop-shadow(0 8px 12px color-mix(in oklab, var(--blue) 20%, transparent))',
} as const

const EASE = [0.22, 1, 0.36, 1] as const

/** Staggered entrance; settles once, never loops. */
function Pop({ i = 0, children }: { i?: number; children: ReactNode }) {
  const reduceMotion = useReducedMotion() ?? false
  return (
    <motion.g
      initial={reduceMotion ? false : { opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={reduceMotion ? { duration: 0 } : { duration: 0.42, ease: EASE, delay: 0.08 + i * 0.07 }}
    >
      {children}
    </motion.g>
  )
}

type PersonProps = {
  x: number
  y: number
  s?: number
  /** Picks the skin / hair pairing. */
  look?: 0 | 1 | 2 | 3
  hair?: 'short' | 'long' | 'bun'
  shirt?: string
  mood?: 'happy' | 'flat' | 'sad' | 'talk'
  opacity?: number
}

/** Bust character. Origin is the centre of the head; shoulders end at y + 68. */
function Person({ x, y, s = 1, look = 0, hair = 'short', shirt = C.blue, mood = 'flat', opacity = 1 }: PersonProps) {
  const skin = SKIN[look]
  const hairFill = HAIR[look]
  return (
    <g transform={`translate(${x} ${y}) scale(${s})`} opacity={opacity}>
      {hair === 'long' ? <rect x="-23" y="-23" width="46" height="54" rx="21" fill={hairFill} /> : null}
      {hair === 'bun' ? <circle cx="0" cy="-26" r="9" fill={hairFill} /> : null}
      <path d="M-36 60C-36 38-22 28 0 28s36 10 36 32c0 5-3 8-8 8h-56c-5 0-8-3-8-8Z" fill={shirt} />
      <path d="M-11 28.6 0 40l11-11.4L7 27H-7Z" fill={C.card} />
      <path d="M-7 12H7v16c0 4-3 7-7 7s-7-3-7-7Z" fill={skin} />
      <path d="M-7 18c4 4 10 4 14 0v5c-4 3-10 3-14 0Z" fill={C.ink} opacity="0.12" />
      <circle r="19" fill={skin} />
      <path
        d="M-20 0C-22-19-11-26 2-25c14 1 21 11 18 25-3-8-9-12-17-12C-7-12-15-9-20 0Z"
        fill={hairFill}
      />
      <circle cx="-7" cy="2" r="2" fill={C.ink} />
      <circle cx="7" cy="2" r="2" fill={C.ink} />
      {mood === 'talk' ? (
        <path d="M-6 8H6a6 6 0 0 1-12 0Z" fill={C.card} stroke={C.ink} strokeWidth="1.6" strokeLinejoin="round" />
      ) : (
        <path
          d={mood === 'happy' ? 'M-6 8q6 6 12 0' : mood === 'sad' ? 'M-5 12q5-5 10 0' : 'M-4.5 10h9'}
          stroke={C.ink}
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
    </g>
  )
}

function Sheet({ x, y, w, h, r = 14 }: { x: number; y: number; w: number; h: number; r?: number }) {
  return <rect x={x} y={y} width={w} height={h} rx={r} fill={C.card} stroke={C.edge} style={SHADOW} />
}

function Bar({ x, y, w, h = 6, fill = C.soft }: { x: number; y: number; w: number; h?: number; fill?: string }) {
  return <rect x={x} y={y} width={w} height={h} rx={h / 2} fill={fill} />
}

/** Speech bubble; the tail points down from the centre of the bottom edge. */
function Bubble({
  x,
  y,
  w,
  h,
  fill = C.card,
  stroke = C.edge,
}: {
  x: number
  y: number
  w: number
  h: number
  fill?: string
  stroke?: string
}) {
  const r = 14
  const m = x + w / 2
  const b = y + h
  return (
    <path
      d={`M${x + r} ${y}H${x + w - r}a${r} ${r} 0 0 1 ${r} ${r}V${b - r}a${r} ${r} 0 0 1-${r} ${r}H${m + 8}L${m} ${b + 10}L${m - 8} ${b}H${x + r}a${r} ${r} 0 0 1-${r}-${r}V${y + r}a${r} ${r} 0 0 1 ${r}-${r}Z`}
      fill={fill}
      stroke={stroke}
      style={SHADOW}
    />
  )
}

function Label({
  x,
  y,
  children,
  fill = C.text,
  size = 12,
  anchor = 'middle',
}: {
  x: number
  y: number
  children: ReactNode
  fill?: string
  size?: number
  anchor?: 'start' | 'middle' | 'end'
}) {
  return (
    <text x={x} y={y} textAnchor={anchor} fontSize={size} fontWeight={600} fill={fill}>
      {children}
    </text>
  )
}

function Coin({ x, y, r = 12 }: { x: number; y: number; r?: number }) {
  return (
    <g transform={`translate(${x} ${y})`}>
      <circle r={r} fill={C.coin} stroke={C.warn} strokeWidth="1.5" />
      <text y={r * 0.38} textAnchor="middle" fontSize={r * 1.1} fontWeight={700} fill={C.ink} opacity="0.7">
        $
      </text>
    </g>
  )
}

/** Side-on pile of coins, growing upward from y. */
function CoinStack({ x, y, n }: { x: number; y: number; n: number }) {
  return (
    <g>
      {Array.from({ length: n }, (_, i) => (
        <rect
          key={i}
          x={x - 17}
          y={y - (i + 1) * 9}
          width="34"
          height="9"
          rx="4.5"
          fill={C.coin}
          stroke={C.warn}
          strokeWidth="1.3"
        />
      ))}
    </g>
  )
}

function Alert({ x, y, r = 13, fill = C.bad }: { x: number; y: number; r?: number; fill?: string }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 13})`}>
      <circle r="13" fill={fill} stroke={C.card} strokeWidth="3" />
      <path d="M0-5.5V1" stroke={C.card} strokeWidth="2.8" strokeLinecap="round" />
      <circle cy="5.6" r="1.7" fill={C.card} />
    </g>
  )
}

function ClockFace({ x, y, r }: { x: number; y: number; r: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${r / 30})`}>
      <circle r="30" fill={C.card} stroke={C.blue} strokeWidth="5" style={SHADOW} />
      <path d="M0-21v4M21 0h-4M0 21v-4M-21 0h4" stroke={C.soft} strokeWidth="3" strokeLinecap="round" />
      <path d="M0-14V0l10 7" stroke={C.ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
    </g>
  )
}

function Playbook({ x, y, s = 1, rotate = 0 }: { x: number; y: number; s?: number; rotate?: number }) {
  return (
    <g transform={`translate(${x} ${y}) rotate(${rotate}) scale(${s})`} style={SHADOW}>
      <rect x="-37" y="-50" width="76" height="102" rx="8" fill={C.deep} />
      <rect x="-31" y="-46" width="68" height="94" rx="4" fill={C.card} />
      <rect x="-40" y="-52" width="74" height="100" rx="8" fill={C.blue} />
      <rect x="-40" y="-52" width="13" height="100" rx="6" fill={C.deep} />
      <rect x="-18" y="-34" width="42" height="26" rx="5" fill={C.card} />
      <Bar x={-11} y={-27} w={28} h={4} fill={C.mid} />
      <Bar x={-11} y={-19} w={18} h={4} />
    </g>
  )
}

/** Soft backdrop shared by every scene so the set reads as one family. */
function Backdrop() {
  return (
    <>
      <path
        d="M66 172C58 92 134 44 226 50c60 4 92-18 144 10 66 36 76 118 40 166-34 44-104 46-176 44-86-2-160-20-168-98Z"
        fill={C.mist}
      />
      <ellipse cx="240" cy="288" rx="188" ry="11" fill={C.pale} />
    </>
  )
}

export function ProblemCartoon({ scene, className }: { scene: ProblemScene; className?: string }) {
  return (
    <svg viewBox="0 0 480 320" fill="none" className={cn('h-full w-full', className)} aria-hidden>
      <Backdrop />
      <SceneArt scene={scene} />
    </svg>
  )
}

function SceneArt({ scene }: { scene: ProblemScene }) {
  switch (scene) {
    // Four reps, four different pitches; the loudest one stands out.
    case 'diverge':
      return (
        <>
          <Pop i={0}>
            <Person x={84} y={214} look={0} hair="bun" shirt={C.mid} mood="talk" />
            <Bubble x={48} y={112} w={72} h={52} />
            <Bar x={62} y={126} w={44} />
            <Bar x={62} y={139} w={28} />
          </Pop>
          <Pop i={1}>
            <Person x={188} y={214} look={2} shirt={C.deep} mood="talk" />
            <Bubble x={152} y={112} w={72} h={52} />
            <path d="M166 150v-10M180 150v-18M194 150v-13M208 150v-24" stroke={C.mid} strokeWidth="7" strokeLinecap="round" />
          </Pop>
          <Pop i={3}>
            <Person x={292} y={206} s={1.12} look={3} shirt={C.warn} mood="talk" />
            <Bubble x={246} y={72} w={92} h={72} fill={C.warnSoft} stroke={C.warn} />
            <path d="M264 108h10l7-18 11 36 10-28 6 10h12" stroke={C.warn} strokeWidth="5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M234 92l-10-6M232 110h-12M350 92l10-6M352 110h12" stroke={C.warn} strokeWidth="4" strokeLinecap="round" />
          </Pop>
          <Pop i={2}>
            <Person x={398} y={214} look={1} hair="long" shirt={C.blue} mood="talk" />
            <Bubble x={366} y={112} w={64} h={52} />
            <circle cx="384" cy="138" r="4.5" fill={C.mid} />
            <circle cx="398" cy="138" r="4.5" fill={C.mid} />
            <circle cx="412" cy="138" r="4.5" fill={C.mid} />
          </Pop>
        </>
      )

    // The gap opens early in the deal and is only noticed at the end.
    case 'late':
      return (
        <>
          <Pop i={0}>
            <Sheet x={54} y={92} w={372} h={122} r={18} />
            <path d="M98 146H382" stroke={C.pale} strokeWidth="8" strokeLinecap="round" />
            <path d="M98 146H311" stroke={C.mid} strokeWidth="8" strokeLinecap="round" />
            {[98, 240, 311].map((x) => (
              <g key={x}>
                <circle cx={x} cy="146" r="16" fill={C.blue} />
                <path d={`M${x - 6} 146l4.5 5 8-9`} stroke={C.card} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
              </g>
            ))}
          </Pop>
          <Pop i={1}>
            <circle cx="169" cy="146" r="18" fill={C.warnSoft} stroke={C.warn} strokeWidth="3" strokeDasharray="5 5" />
            <Label x={169} y={192}>Gap opens</Label>
          </Pop>
          <Pop i={3}>
            <path d="M169 120C190 62 356 62 380 116" stroke={C.bad} strokeWidth="3" strokeDasharray="6 7" strokeLinecap="round" />
            <circle cx="382" cy="146" r="25" fill={C.badSoft} />
            <Alert x={382} y={146} r={18} />
            <Label x={382} y={192} fill={C.bad}>Gap found</Label>
          </Pop>
          <Pop i={2}>
            <Person x={128} y={232} s={0.8} look={1} shirt={C.deep} mood="sad" />
            <ClockFace x={350} y={248} r={32} />
          </Pop>
        </>
      )

    // A real buyer fills the call while the rep improvises in the corner.
    case 'live':
      return (
        <>
          <Pop i={0}>
            <Sheet x={82} y={62} w={316} h={214} r={20} />
            <rect x="94" y="74" width="292" height="156" rx="12" fill={C.pale} />
            <path d="M94 196c60-26 118 14 176-8 44-16 80-10 116 4v26a12 12 0 0 1-12 12H106a12 12 0 0 1-12-12Z" fill={C.soft} opacity="0.6" />
            <Person x={208} y={136} s={1.36} look={3} hair="long" shirt={C.deep} mood="flat" />
          </Pop>
          <Pop i={1}>
            <rect x="106" y="86" width="56" height="22" rx="11" fill={C.bad} />
            <circle cx="119" cy="97" r="3.5" fill={C.card} />
            <Label x={139} y={101} fill={C.card} size={11}>LIVE</Label>
            <circle cx="204" cy="253" r="12" fill={C.pale} />
            <circle cx="240" cy="253" r="12" fill={C.bad} />
            <path d="M233 255c4-4 10-4 14 0" stroke={C.card} strokeWidth="3.5" strokeLinecap="round" />
            <circle cx="276" cy="253" r="12" fill={C.pale} />
          </Pop>
          <Pop i={2}>
            <Bubble x={276} y={86} w={96} h={38} />
            <Label x={324} y={110} fill={C.ink}>Why you?</Label>
          </Pop>
          <Pop i={3}>
            <Sheet x={312} y={164} w={118} h={98} r={16} />
            <rect x="319" y="171" width="104" height="84" rx="11" fill={C.warnSoft} />
            <Person x={371} y={204} s={0.75} look={0} shirt={C.blue} mood="sad" />
            <path d="M394 184c4 6 6 8 6 11a6 6 0 0 1-12 0c0-3 2-5 6-11Z" fill={C.mid} />
          </Pop>
        </>
      )

    // Salary piles up each month before the flag is reached.
    case 'ramp':
      return (
        <>
          <Pop i={0}>
            <Person x={82} y={218} look={1} hair="bun" shirt={C.blue} mood="flat" />
          </Pop>
          {[
            { x: 134, h: 40, n: 2 },
            { x: 210, h: 76, n: 4 },
            { x: 286, h: 112, n: 6 },
          ].map((step, i) => (
            <Pop key={step.x} i={i + 1}>
              <rect x={step.x} y={286 - step.h} width="72" height={step.h} rx="10" fill={[C.pale, C.soft, C.mid][i]} />
              <Label x={step.x + 36} y={274} fill={C.ink}>{`Month ${i + 1}`}</Label>
              <CoinStack x={step.x + 36} y={284 - step.h} n={step.n} />
            </Pop>
          ))}
          <Pop i={4}>
            <rect x="362" y="138" width="72" height="148" rx="10" fill={C.blue} style={SHADOW} />
            <path d="M390 136V72" stroke={C.ink} strokeWidth="4" strokeLinecap="round" />
            <path d="M392 74h40l-10 14 10 14h-40Z" fill={C.blue} />
            <Label x={398} y={274} fill={C.card}>Pipeline</Label>
          </Pop>
        </>
      )

    // The playbook is cobwebbed on the shelf while the rep wings it.
    case 'dust':
      return (
        <>
          <Pop i={0}>
            <rect x="62" y="222" width="216" height="14" rx="7" fill={C.deep} />
            <path d="M92 236v22M248 236v22" stroke={C.deep} strokeWidth="8" strokeLinecap="round" />
            <rect x="80" y="146" width="22" height="76" rx="5" fill={C.soft} />
            <rect x="106" y="160" width="18" height="62" rx="5" fill={C.mid} />
            <Playbook x={184} y={162} s={1.2} />
          </Pop>
          <Pop i={1}>
            <path
              d="M232 221V166M232 221l22-46M232 221l40-28M232 204q8 1 8 1q3 5 6 6M232 186q9 3 16 2q4 9 9 15M232 170q12 5 20 9q6 10 15 17"
              stroke={C.dust}
              strokeWidth="1.8"
              strokeLinecap="round"
            />
            <path d="M136 101c14-13 32-4 46-9s28-4 43 8c-10 9-20 4-31 8s-20-3-30 1-20 2-28-8Z" fill={C.dust} />
            {[
              [118, 120, 4],
              [244, 116, 5],
              [256, 146, 3],
              [238, 84, 3],
              [150, 74, 4],
              [262, 190, 4],
            ].map(([x, y, r]) => (
              <circle key={`${x}-${y}`} cx={x} cy={y} r={r} fill={C.dust} />
            ))}
          </Pop>
          <Pop i={2}>
            <Person x={368} y={202} s={1.2} look={2} shirt={C.blue} mood="talk" />
          </Pop>
          <Pop i={3}>
            <Bubble x={318} y={86} w={100} h={62} fill={C.warnSoft} stroke={C.warn} />
            <path d="M336 118c8-18 16 16 24 0s14 14 22-2 12 8 18 2" stroke={C.warn} strokeWidth="5" strokeLinecap="round" />
          </Pop>
        </>
      )

    // Three possible answers, no evidence, roll the dice.
    case 'guess':
      return (
        <>
          <Pop i={0}>
            <Person x={240} y={206} s={1.2} look={0} hair="long" shirt={C.deep} mood="flat" />
          </Pop>
          {[
            { x: 118, y: 132, a: -12 },
            { x: 240, y: 104, a: 0 },
            { x: 362, y: 132, a: 12 },
          ].map((card, i) => (
            <Pop key={card.x} i={i + 1}>
              <g transform={`translate(${card.x} ${card.y}) rotate(${card.a})`}>
                <Sheet x={-43} y={-50} w={86} h={i === 1 ? 104 : 108} r={14} />
                <circle cy="-14" r="20" fill={i === 1 ? C.warnSoft : C.pale} />
                <text y="-5" textAnchor="middle" fontSize="26" fontWeight={700} fill={i === 1 ? C.warn : C.blue}>
                  ?
                </text>
                <Bar x={-26} y={20} w={52} />
                <Bar x={-26} y={33} w={34} />
              </g>
            </Pop>
          ))}
          <Pop i={4}>
            <g transform="translate(346 254) rotate(-12)">
              <rect x="-22" y="-22" width="44" height="44" rx="10" fill={C.blue} style={SHADOW} />
              {[[-10, -10], [10, -10], [0, 0], [-10, 10], [10, 10]].map(([x, y]) => (
                <circle key={`${x}${y}`} cx={x} cy={y} r="4" fill={C.card} />
              ))}
            </g>
            <g transform="translate(396 262) rotate(14)">
              <rect x="-18" y="-18" width="36" height="36" rx="9" fill={C.card} stroke={C.mid} strokeWidth="2" />
              {[[-7, -7], [0, 0], [7, 7]].map(([x, y]) => (
                <circle key={`${x}${y}`} cx={x} cy={y} r="3.5" fill={C.blue} />
              ))}
            </g>
          </Pop>
        </>
      )

    // One manager, exactly twelve seats, attention reaches three.
    case 'scale':
      return (
        <>
          <Pop i={0}>
            {[92, 162, 232].map((y) => (
              <path key={y} d={`M146 188C180 188 184 ${y} 214 ${y}`} stroke={C.blue} strokeWidth="3" strokeDasharray="5 6" strokeLinecap="round" />
            ))}
            <Person x={96} y={184} s={1.4} look={1} shirt={C.deep} mood="flat" />
          </Pop>
          {Array.from({ length: 12 }, (_, i) => {
            const col = i % 4
            const row = Math.floor(i / 4)
            const seen = col === 0
            return (
              <Pop key={i} i={1 + col}>
                <rect
                  x={214 + col * 56}
                  y={62 + row * 70}
                  width="50"
                  height="62"
                  rx="12"
                  fill={seen ? C.card : C.mist}
                  stroke={seen ? C.blue : C.edge}
                  strokeWidth={seen ? 2.5 : 1.5}
                  strokeDasharray={seen ? undefined : '4 4'}
                />
                <Person
                  x={239 + col * 56}
                  y={86 + row * 70}
                  s={0.52}
                  look={((i * 3 + row) % 4) as 0 | 1 | 2 | 3}
                  hair={(['short', 'long', 'bun'] as const)[(i + row) % 3]}
                  shirt={seen ? C.blue : C.soft}
                  mood={seen ? 'happy' : 'sad'}
                  opacity={seen ? 1 : 0.42}
                />
              </Pop>
            )
          })}
        </>
      )

    // A readiness scorecard with every score left blank.
    case 'scorecard':
      return (
        <>
          <Pop i={0}>
            <Sheet x={72} y={70} w={218} h={208} r={18} />
            <rect x="144" y="58" width="74" height="24" rx="10" fill={C.deep} />
            <circle cx="181" cy="70" r="4" fill={C.card} />
          </Pop>
          {[0, 1, 2].map((row) => (
            <Pop key={row} i={row + 1}>
              <rect x="88" y={96 + row * 58} width="186" height="48" rx="12" fill={C.mist} />
              <Person x={113} y={115 + row * 58} s={0.42} look={row as 0 | 1 | 2} hair={(['bun', 'short', 'long'] as const)[row]} shirt={C.mid} />
              <Bar x={140} y={109 + row * 58} w={54 - row * 8} />
              <Bar x={140} y={124 + row * 58} w={34} fill={C.pale} />
              {[0, 1, 2].map((dot) => (
                <circle key={dot} cx={214 + dot * 20} cy={120 + row * 58} r="7" fill={C.card} stroke={C.mid} strokeWidth="1.8" strokeDasharray="3 3" />
              ))}
            </Pop>
          ))}
          <Pop i={4}>
            <Person x={366} y={204} s={1.24} look={3} shirt={C.blue} mood="flat" />
            <Bubble x={322} y={84} w={88} h={66} fill={C.warnSoft} stroke={C.warn} />
            <text x="366" y="130" textAnchor="middle" fontSize="36" fontWeight={700} fill={C.warn}>
              ?
            </text>
          </Pop>
        </>
      )

    // The official deck is unopened; the new hire learns from a peer.
    case 'unread':
      return (
        <>
          <Pop i={0}>
            <Sheet x={56} y={70} w={206} h={206} r={18} />
            <path d="M56 100h206" stroke={C.edge} />
            {[74, 88, 102].map((x) => (
              <circle key={x} cx={x} cy="85" r="4" fill={C.soft} />
            ))}
            {[
              [74, 114],
              [74, 194],
              [204, 114],
              [204, 194],
            ].map(([x, y]) => (
              <g key={`${x}-${y}`}>
                <rect x={x} y={y} width="42" height="62" rx="8" fill={C.pale} />
                <Bar x={x! + 8} y={y! + 12} w={26} h={4} />
                <Bar x={x! + 8} y={y! + 22} w={18} h={4} />
              </g>
            ))}
          </Pop>
          <Pop i={1}>
            <Playbook x={162} y={182} s={0.98} />
            <Alert x={198} y={132} r={15} />
            <Label x={160} y={256} fill={C.bad}>Unopened</Label>
          </Pop>
          <Pop i={2}>
            <Person x={316} y={218} look={2} shirt={C.deep} mood="talk" />
            <Person x={404} y={218} look={0} hair="bun" shirt={C.mid} mood="happy" />
          </Pop>
          <Pop i={3}>
            <Bubble x={280} y={112} w={76} h={54} />
            <Bar x={294} y={127} w={48} />
            <Bar x={294} y={141} w={30} />
            <path d="M368 138c20-6 34 6 38 30M398 160l8 10 8-11" stroke={C.blue} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          </Pop>
        </>
      )

    // Forecast keeps climbing; actuals break away at quarter end.
    case 'forecast':
      return (
        <>
          <Pop i={0}>
            <Sheet x={58} y={62} w={364} h={216} r={20} />
            <path d="M86 118H394M86 160H394M86 202H394" stroke={C.pale} strokeWidth="2" />
            <path d="M86 240H394" stroke={C.edge} strokeWidth="3" strokeLinecap="round" />
          </Pop>
          <Pop i={1}>
            <path d="M90 210C140 200 170 180 214 166S274 142 300 132V240H90Z" fill={C.pale} />
            <path d="M90 210C140 200 170 180 214 166S274 142 300 132" stroke={C.blue} strokeWidth="5" strokeLinecap="round" />
          </Pop>
          <Pop i={2}>
            <path d="M300 132C330 120 350 108 380 92" stroke={C.mid} strokeWidth="4" strokeDasharray="3 9" strokeLinecap="round" />
            <circle cx="380" cy="92" r="7" fill={C.card} stroke={C.mid} strokeWidth="3" />
            <Label x={362} y={86} anchor="end">Forecast</Label>
          </Pop>
          <Pop i={3}>
            <path d="M300 84V240" stroke={C.edge} strokeWidth="2.5" strokeDasharray="5 6" />
            <Label x={300} y={261}>Quarter end</Label>
            <path d="M300 132C318 142 326 196 380 214" stroke={C.bad} strokeWidth="5" strokeLinecap="round" />
            <circle cx="300" cy="132" r="8" fill={C.card} stroke={C.blue} strokeWidth="4" />
            <Alert x={380} y={214} r={15} />
            <Label x={330} y={222} fill={C.bad}>Actual</Label>
          </Pop>
        </>
      )

    // The spotlight follows raised hands; the quiet rep sits outside it.
    case 'quiet':
      return (
        <>
          <Pop i={0}>
            <path d="M152 58h48l74 222H56Z" fill={C.warnSoft} opacity="0.75" />
            <ellipse cx="165" cy="280" rx="109" ry="12" fill={C.warnSoft} />
            <rect x="148" y="42" width="56" height="22" rx="9" fill={C.deep} />
          </Pop>
          <Pop i={1}>
            <path d="M88 252C78 224 78 204 84 180" stroke={C.blue} strokeWidth="14" strokeLinecap="round" />
            <circle cx="85" cy="172" r="9" fill={SKIN[0]} />
            <Person x={118} y={208} look={0} shirt={C.blue} mood="talk" />
          </Pop>
          <Pop i={2}>
            <path d="M244 252c10-28 10-48 4-72" stroke={C.deep} strokeWidth="14" strokeLinecap="round" />
            <circle cx="247" cy="172" r="9" fill={SKIN[2]} />
            <Person x={212} y={208} look={2} hair="bun" shirt={C.deep} mood="happy" />
          </Pop>
          <Pop i={3}>
            <rect x="318" y="156" width="104" height="128" rx="20" fill={C.card} fillOpacity="0.6" stroke={C.mid} strokeWidth="2" strokeDasharray="6 6" />
            <Person x={370} y={208} look={1} hair="long" shirt={C.soft} mood="sad" opacity={0.55} />
            <Bubble x={338} y={100} w={64} h={38} />
            <path d="M356 119h28" stroke={C.soft} strokeWidth="5" strokeLinecap="round" strokeDasharray="0.1 13.5" />
          </Pop>
        </>
      )

    // The best person leaves and the know-how goes out in the box.
    case 'exit':
      return (
        <>
          <Pop i={0}>
            <rect x="276" y="62" width="144" height="224" rx="12" fill={C.deep} />
            <rect x="290" y="76" width="116" height="210" rx="5" fill={C.warnSoft} />
            <path d="M406 76l34 18v184l-34 8Z" fill={C.mid} />
            <circle cx="414" cy="186" r="4" fill={C.card} />
          </Pop>
          <Pop i={1}>
            <Person x={86} y={224} s={0.9} look={1} hair="long" shirt={C.soft} mood="sad" />
            <Person x={164} y={224} s={0.9} look={2} shirt={C.mid} mood="sad" />
          </Pop>
          <Pop i={2}>
            <Person x={346} y={156} s={1.24} look={0} shirt={C.blue} mood="flat" />
          </Pop>
          <Pop i={3}>
            <Playbook x={326} y={204} s={0.48} rotate={-10} />
            <circle cx="368" cy="196" r="14" fill={C.warn} />
            <path d="M363 212h10" stroke={C.ink} strokeWidth="4" strokeLinecap="round" />
            <path d="M298 220h96l-7 56a8 8 0 0 1-8 7h-66a8 8 0 0 1-8-7Z" fill={C.coin} stroke={C.warn} strokeWidth="1.5" />
            <path d="M294 214h104v14H294Z" fill={C.warn} />
            <path d="M334 246h24" stroke={C.ink} strokeOpacity="0.5" strokeWidth="6" strokeLinecap="round" />
          </Pop>
          <Pop i={4}>
            <path d="M126 156C160 108 214 104 256 130" stroke={C.mid} strokeWidth="3.5" strokeDasharray="7 7" strokeLinecap="round" />
            <path d="M251 119l12 15-19 2" stroke={C.mid} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
          </Pop>
        </>
      )

    // People cycle through the seat and the clock starts again.
    case 'churn':
      return (
        <>
          <Pop i={0}>
            <path d="M152 170a88 88 0 0 1 154-58" stroke={C.blue} strokeWidth="12" strokeLinecap="round" />
            <path d="M328 170a88 88 0 0 1-154 58" stroke={C.soft} strokeWidth="12" strokeLinecap="round" />
            <path d="M316 82l-2 38-37-9Z" fill={C.blue} stroke={C.blue} strokeWidth="4" strokeLinejoin="round" />
            <path d="M164 258l2-38 37 9Z" fill={C.soft} stroke={C.soft} strokeWidth="4" strokeLinejoin="round" />
          </Pop>
          <Pop i={1}>
            <ClockFace x={240} y={170} r={50} />
          </Pop>
          <Pop i={2}>
            <Person x={86} y={186} s={1.1} look={3} hair="bun" shirt={C.blue} mood="happy" />
            <Label x={86} y={282}>New hire</Label>
          </Pop>
          <Pop i={3}>
            <Person x={394} y={186} s={1.1} look={2} shirt={C.soft} mood="sad" opacity={0.6} />
            <rect x="346" y="146" width="96" height="120" rx="20" stroke={C.bad} strokeWidth="2.5" strokeDasharray="6 7" />
            <Label x={394} y={284} fill={C.bad}>Gone</Label>
          </Pop>
        </>
      )

    // Money goes in the top and drips out of cracks nobody is watching.
    case 'leak':
      return (
        <>
          <Pop i={0}>
            <Coin x={196} y={66} r={14} />
            <Coin x={244} y={52} r={14} />
            <Coin x={288} y={72} r={14} />
          </Pop>
          <Pop i={1}>
            <path d="M144 112h192l-22 142a16 16 0 0 1-16 14H182a16 16 0 0 1-16-14Z" fill={C.soft} style={SHADOW} />
            <path d="M152 162c30-12 58 10 90 0s58-10 86 0l-14 92a16 16 0 0 1-16 14H182a16 16 0 0 1-16-14Z" fill={C.blue} />
            <rect x="134" y="102" width="212" height="20" rx="10" fill={C.deep} />
            <path d="M176 140l12 96" stroke={C.card} strokeOpacity="0.45" strokeWidth="7" strokeLinecap="round" />
            <Coin x={222} y={170} r={13} />
            <Coin x={262} y={176} r={13} />
          </Pop>
          <Pop i={2}>
            <path d="M322 178l-16 8 9 9-14 11" stroke={C.ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M162 206l15 6-8 10 13 9" stroke={C.ink} strokeWidth="4" strokeLinecap="round" strokeLinejoin="round" />
          </Pop>
          <Pop i={3}>
            <path d="M326 192c30 2 46 24 50 58M156 220c-26 2-38 16-42 36" stroke={C.bad} strokeWidth="3" strokeDasharray="4 8" strokeLinecap="round" />
            <Coin x={352} y={204} r={11} />
            <Coin x={374} y={236} r={11} />
            <Coin x={130} y={232} r={11} />
            <Coin x={366} y={276} r={12} />
            <Coin x={392} y={274} r={12} />
            <Coin x={112} y={276} r={12} />
          </Pop>
        </>
      )

    // Replacing outweighs keeping.
    case 'cost':
      return (
        <>
          <Pop i={0}>
            <path d="M240 96v176" stroke={C.deep} strokeWidth="10" strokeLinecap="round" />
            <path d="M190 286c0-14 22-20 50-20s50 6 50 20Z" fill={C.deep} />
            <path d="M118 84 362 124" stroke={C.blue} strokeWidth="10" strokeLinecap="round" />
            <circle cx="240" cy="104" r="13" fill={C.card} stroke={C.deep} strokeWidth="6" />
          </Pop>
          <Pop i={1}>
            <path d="M118 84 74 188M118 84l44 104" stroke={C.mid} strokeWidth="3" />
            <Person x={118} y={134} s={0.78} look={3} hair="long" shirt={C.blue} mood="happy" />
            <path d="M62 188h112c-4 20-24 28-56 28s-52-8-56-28Z" fill={C.mid} style={SHADOW} />
            <Label x={118} y={240}>Keep</Label>
          </Pop>
          <Pop i={3}>
            <path d="M362 124l-52 118M362 124l52 118" stroke={C.mid} strokeWidth="3" />
            <CoinStack x={326} y={242} n={5} />
            <CoinStack x={362} y={242} n={9} />
            <CoinStack x={398} y={242} n={6} />
            <path d="M298 242h128c-4 20-28 28-64 28s-60-8-64-28Z" fill={C.warn} style={SHADOW} />
            <Label x={362} y={260} fill={C.ink}>Replace</Label>
          </Pop>
        </>
      )

    // Three problems queue up before the report reaches the owner.
    case 'delayed':
      return (
        <>
          {['Ramp', 'Churn', 'Missed'].map((name, i) => (
            <Pop key={name} i={i}>
              <Sheet x={50 + i * 26} y={76 + i * 62} w={124} h={48} r={14} />
              <circle cx={74 + i * 26} cy={100 + i * 62} r="10" fill={C.warnSoft} />
              <circle cx={74 + i * 26} cy={100 + i * 62} r="4.5" fill={C.warn} />
              <Label x={93 + i * 26} y={104 + i * 62} anchor="start" fill={C.ink}>{name}</Label>
            </Pop>
          ))}
          <Pop i={3}>
            <path d="M190 100c34 0 48 10 58 28" stroke={C.mid} strokeWidth="3.5" strokeDasharray="6 7" strokeLinecap="round" />
            <path d="M239 124l11 9 5-13" stroke={C.mid} strokeWidth="3.5" strokeLinecap="round" strokeLinejoin="round" />
            <ClockFace x={266} y={176} r={30} />
          </Pop>
          <Pop i={4}>
            <Person x={370} y={152} s={1.28} look={1} shirt={C.deep} mood="sad" />
            <Sheet x={304} y={202} w={132} h={82} r={12} />
            <Label x={318} y={222} anchor="start" fill={C.ink}>P&amp;L</Label>
            <path d="M320 236l24 6 20-4 22 16 28 12" stroke={C.bad} strokeWidth="4.5" strokeLinecap="round" strokeLinejoin="round" />
            <Alert x={430} y={206} r={14} />
          </Pop>
        </>
      )
  }
}
