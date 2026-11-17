/**
 * Scenario ambient beds for practice calls.
 * Maps buyer setting → a soft Web Audio texture so the rep practices through noise.
 */

export type AmbientSetting =
  | 'office'
  | 'home'
  | 'driving'
  | 'gym'
  | 'dealership'
  | 'cafe'
  | 'quiet'

export type AmbientProfile = {
  setting: AmbientSetting
  label: string
  /** 0–1 master gain for the bed */
  gain: number
  /** Low-pass filter Hz — lower = mufflier (car, gym) */
  lowpassHz: number
  /** Optional slow LFO depth for traffic / AC pulse */
  pulseHz: number
  pulseDepth: number
}

const PROFILES: Record<AmbientSetting, AmbientProfile> = {
  office: {
    setting: 'office',
    label: 'Office',
    gain: 0.045,
    lowpassHz: 1800,
    pulseHz: 0.08,
    pulseDepth: 0.15,
  },
  home: {
    setting: 'home',
    label: 'Home',
    gain: 0.03,
    lowpassHz: 1400,
    pulseHz: 0.05,
    pulseDepth: 0.1,
  },
  driving: {
    setting: 'driving',
    label: 'Driving',
    gain: 0.07,
    lowpassHz: 900,
    pulseHz: 0.35,
    pulseDepth: 0.35,
  },
  gym: {
    setting: 'gym',
    label: 'Gym',
    gain: 0.08,
    lowpassHz: 1200,
    pulseHz: 0.55,
    pulseDepth: 0.4,
  },
  dealership: {
    setting: 'dealership',
    label: 'Dealership floor',
    gain: 0.05,
    lowpassHz: 1600,
    pulseHz: 0.12,
    pulseDepth: 0.2,
  },
  cafe: {
    setting: 'cafe',
    label: 'Cafe',
    gain: 0.055,
    lowpassHz: 1500,
    pulseHz: 0.2,
    pulseDepth: 0.25,
  },
  quiet: {
    setting: 'quiet',
    label: 'Quiet',
    gain: 0.012,
    lowpassHz: 900,
    pulseHz: 0.03,
    pulseDepth: 0.05,
  },
}

const KEYWORD_MAP: Array<{ setting: AmbientSetting; patterns: RegExp[] }> = [
  {
    setting: 'driving',
    patterns: [/driv/i, /\bcar\b/i, /\bcommute\b/i, /\broute\b/i, /\btraffic\b/i],
  },
  { setting: 'gym', patterns: [/\bgym\b/i, /workout/i, /treadmill/i, /fitness/i] },
  {
    setting: 'dealership',
    patterns: [/dealership/i, /\blot\b/i, /showroom/i, /walk[- ]?in/i, /test drive/i],
  },
  { setting: 'cafe', patterns: [/\bcafe\b/i, /coffee shop/i, /\bcoffee\b/i] },
  {
    setting: 'office',
    patterns: [/\boffice\b/i, /\bdesk\b/i, /meeting/i, /\bwork\b/i, /open.?plan/i],
  },
  {
    setting: 'home',
    patterns: [/\bhome\b/i, /living room/i, /kitchen/i, /remote/i, /from home/i],
  },
]

/** Resolve ambient setting from session / scenario metadata text. */
export function resolveAmbientSetting(meta: {
  ambient_setting?: string | null
  setting?: string | null
  location?: string | null
  scenario_title?: string | null
  situation_brief?: string | null
  opening_line?: string | null
  mode?: string | null
}): AmbientSetting {
  const explicit = String(meta.ambient_setting || meta.setting || meta.location || '')
    .trim()
    .toLowerCase()
  if (explicit && explicit in PROFILES) return explicit as AmbientSetting

  const hay = [
    meta.scenario_title,
    meta.situation_brief,
    meta.opening_line,
    meta.mode,
  ]
    .filter(Boolean)
    .join(' ')

  for (const row of KEYWORD_MAP) {
    if (row.patterns.some((re) => re.test(hay))) return row.setting
  }
  return 'quiet'
}

export function ambientProfileFor(setting: AmbientSetting): AmbientProfile {
  return PROFILES[setting] ?? PROFILES.quiet
}
