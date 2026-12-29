import type { CourseBlueprint, VehicleTrim, WatchLink } from '@/types/course-blueprint'
import { isAccord2026Blueprint } from '@/fixtures/accord-2026.blueprint'
import { ACCORD_2026_WATCH } from '@/lib/course/accordStudio'

export const STUDIO_TABS = [
  'intro',
  'colors',
  'gallery',
  'performance',
  'exterior',
  'interior',
  'technology',
  'sensing',
  'trims',
] as const

export type StudioTab = (typeof STUDIO_TABS)[number]

export const STUDIO_TAB_LABEL: Record<StudioTab, string> = {
  intro: 'Intro',
  colors: 'Colors',
  gallery: 'Gallery',
  performance: 'Performance',
  exterior: 'Exterior',
  interior: 'Interior',
  technology: 'Technology',
  sensing: 'Honda Sensing',
  trims: 'Trims & Specs',
}

export interface StudioView {
  id: string
  label: string
  src: string
  colorId?: string
  kind: 'exterior' | 'interior' | 'detail' | 'engine' | 'award'
  caption: string
}

export interface StudioColor {
  id: string
  name: string
  hex: string
  premium?: boolean
  code?: string
  trimIds: string[]
  interior: string
}

export interface StudioFeature {
  title: string
  body: string
  appliesTo?: string
  image?: string
}

export interface StudioAward {
  title: string
  detail: string
  image?: string
}

export interface StudioSpecRow {
  label: string
  value: string
}

export interface ModelStudio {
  vehicleLabel: string
  startingMsrp?: string
  cityHwyMpg?: string
  tagline: string
  colors: StudioColor[]
  views: StudioView[]
  gallery: StudioView[]
  performance: StudioFeature[]
  exterior: StudioFeature[]
  interior: StudioFeature[]
  technology: StudioFeature[]
  sensing: StudioFeature[]
  awards: StudioAward[]
  specs: StudioSpecRow[]
  videos: WatchLink[]
}

const PHOTO = '/vehicles/2026-honda-accord'

const ACCORD_COLORS: StudioColor[] = [
  { id: 'solar-silver', name: 'Solar Silver Metallic', hex: '#c5c8cc', code: 'NH-932M', trimIds: ['lx', 'se', 'sport-hybrid', 'ex-l-hybrid', 'sport-l-hybrid', 'touring-hybrid'], interior: 'Black' },
  { id: 'crystal-black', name: 'Crystal Black Pearl', hex: '#14161a', code: 'NH-731P', trimIds: ['lx', 'se', 'sport-hybrid', 'ex-l-hybrid', 'sport-l-hybrid', 'touring-hybrid'], interior: 'Black' },
  { id: 'meteorite-gray', name: 'Meteorite Gray Metallic', hex: '#5c6066', code: 'NH-904M', trimIds: ['lx', 'se', 'ex-l-hybrid', 'touring-hybrid'], interior: 'Black or Gray' },
  { id: 'canyon-blue', name: 'Canyon River Blue Metallic', hex: '#2a4668', code: 'B-640M', trimIds: ['se', 'ex-l-hybrid', 'touring-hybrid'], interior: 'Black' },
  { id: 'platinum-white', name: 'Platinum White Pearl', hex: '#f3f4f6', premium: true, code: 'NH-883P', trimIds: ['lx', 'se', 'sport-hybrid', 'ex-l-hybrid', 'sport-l-hybrid', 'touring-hybrid'], interior: 'Black or Gray by trim' },
  { id: 'still-night', name: 'Still Night Pearl', hex: '#1b2740', premium: true, code: 'B-575P', trimIds: ['sport-hybrid', 'sport-l-hybrid'], interior: 'Black' },
  { id: 'urban-gray', name: 'Urban Gray Pearl', hex: '#6d7176', premium: true, code: 'NH-912P', trimIds: ['se', 'sport-hybrid', 'ex-l-hybrid', 'sport-l-hybrid', 'touring-hybrid'], interior: 'Black or Gray by trim' },
  { id: 'radiant-red', name: 'Radiant Red Metallic', hex: '#9b1d2a', premium: true, code: 'R-569M', trimIds: ['lx', 'se', 'sport-hybrid', 'ex-l-hybrid', 'sport-l-hybrid', 'touring-hybrid'], interior: 'Gray, or Black on Sport trims' },
]

const ACCORD_VIEWS: StudioView[] = [
  { id: 'red-front', label: 'Front', src: `${PHOTO}/exterior.jpg`, colorId: 'radiant-red', kind: 'exterior', caption: 'Radiant Red Metallic, front view. Confirm color and wheels on this VIN.' },
  { id: 'red-side', label: 'Side', src: `${PHOTO}/sportl-side.jpg`, colorId: 'radiant-red', kind: 'exterior', caption: 'Sport-L Hybrid in Radiant Red Metallic, side profile with black window trim and 19-inch matte wheels.' },
  { id: 'red-rear', label: 'Rear three-quarter', src: `${PHOTO}/sportl-rear.jpg`, colorId: 'radiant-red', kind: 'exterior', caption: 'Sport-L Hybrid in Radiant Red Metallic. Sport trims add a gloss-black spoiler.' },
  { id: 'red-award', label: 'Three-quarter', src: `${PHOTO}/award-10best.jpg`, colorId: 'radiant-red', kind: 'award', caption: '2026 Car and Driver 10Best. 40-time winner. Hybrid shown in Radiant Red Metallic.' },
  { id: 'black-overhead', label: 'Overhead', src: `${PHOTO}/black-overhead.jpg`, colorId: 'crystal-black', kind: 'exterior', caption: 'Crystal Black Pearl from above. Fastback-inspired roofline.' },
  { id: 'black-drive', label: 'Driving', src: `${PHOTO}/black-drive.jpg`, colorId: 'crystal-black', kind: 'exterior', caption: 'Crystal Black Pearl on the road. LED headlights and DRLs are standard.' },
  { id: 'silver-hybrid', label: 'Three-quarter', src: `${PHOTO}/hybrid-silver.jpg`, colorId: 'solar-silver', kind: 'exterior', caption: 'Accord Hybrid in Solar Silver Metallic. Confirm hybrid vs turbo on this sticker.' },
  { id: 'gray-wheel', label: 'Wheel', src: `${PHOTO}/se-wheel.jpg`, colorId: 'meteorite-gray', kind: 'exterior', caption: '2026 SE 19-inch Berlina Black wheels with machined face, shown in Meteorite Gray Metallic.' },
  { id: 'blue-side', label: 'Side', src: `${PHOTO}/canyon-blue-side.png`, colorId: 'canyon-blue', kind: 'exterior', caption: 'Touring Hybrid in Canyon River Blue Metallic. Touring-only silver bumper accents help spot the top trim.' },
  { id: 'cabin', label: 'Cabin', src: `${PHOTO}/interior.jpg`, kind: 'interior', caption: 'Cabin with the 9-inch touchscreen used on LX and SE. Hybrid trims use the 12.3-inch screen.' },
  { id: 'screen', label: 'Hybrid screen', src: `${PHOTO}/detail.jpg`, kind: 'detail', caption: '12.3-inch screen showing hybrid Power Flow. Standard on Sport Hybrid and above.' },
  { id: 'engine', label: 'Hybrid system', src: `${PHOTO}/engine.jpg`, kind: 'engine', caption: 'Two-motor hybrid system, 204 hp combined. Not a plug-in. No charge port.' },
  { id: 'production', label: 'U.S. production', src: `${PHOTO}/production.jpg`, kind: 'exterior', caption: '2026 Accord production. Crystal Black Pearl on the line.' },
]

const ACCORD_STUDIO: ModelStudio = {
  vehicleLabel: '2026 Honda Accord',
  startingMsrp: '$28,395',
  cityHwyMpg: '29/37',
  tagline: 'Midsized sedan with a 192-hp turbo or available 204-hp hybrid. Destination is $1,195 extra.',
  colors: ACCORD_COLORS,
  views: ACCORD_VIEWS,
  gallery: ACCORD_VIEWS,
  performance: [
    { title: '192-hp turbo', body: 'LX and SE use a 1.5-liter turbo: 192 hp and 192 lb-ft, with a CVT. LX is 29/37/32 EPA. SE is 28/36/31 this year.', appliesTo: 'LX, SE', image: `${PHOTO}/exterior.jpg` },
    { title: '204-hp hybrid', body: 'Sport Hybrid and above use a 2.0-liter Atkinson engine plus two motors, 204 hp combined and 247 lb-ft motor torque. Sport, Sport-L, and Touring are 46/41/44. EX-L is 51/44/48.', appliesTo: 'Sport Hybrid and above', image: `${PHOTO}/engine.jpg` },
    { title: '4-mode drive system', body: 'Hybrids add Sport and Individual modes to Econ and Normal. Deceleration selectors adjust regenerative braking.', appliesTo: 'Sport Hybrid and above', image: `${PHOTO}/detail.jpg` },
    { title: 'Ride and handling', body: 'MacPherson strut front and multi-link rear suspension. Front-wheel drive on every trim. Wheelbase 111.4 in.', image: `${PHOTO}/black-drive.jpg` },
  ],
  exterior: [
    { title: 'Sleek silhouette', body: 'Same Accord shape this year, with a fastback-inspired roofline. Sport Hybrid adds black window trim and black decklid badging.', image: `${PHOTO}/sportl-side.jpg` },
    { title: '19-inch wheels', body: 'SE, Sport Hybrid, Sport-L Hybrid, and Touring Hybrid use 19-inch alloys. EX-L stays on 17-inch Pewter Gray wheels. LX uses 17-inch Blade Silver.', image: `${PHOTO}/se-wheel.jpg` },
    { title: 'LED lighting', body: 'LED headlights, taillights, DRLs, and turn indicators are standard. Auto high-beam is part of Honda Sensing on every trim.', image: `${PHOTO}/hybrid-silver.jpg` },
    { title: 'Moonroof and trunk', body: 'One-touch power moonroof starts at SE. Cargo volume is 16.7 cu ft. The trunk can open fully from the key fob.', appliesTo: 'Moonroof: SE and above', image: `${PHOTO}/sportl-rear.jpg` },
    { title: 'Smart Entry', body: 'Smart Entry with Walk Away Auto Lock, capless fuel filler, and remote engine start are standard.', image: `${PHOTO}/exterior.jpg` },
  ],
  interior: [
    { title: 'Seating', body: 'Five seats. LX uses cloth and a one-piece fold-down rear seat. SE and above get 60/40 split fold-down. Leather starts at EX-L. Sport Hybrid has heated cloth, not leather.', image: `${PHOTO}/interior.jpg` },
    { title: 'Comfort', body: 'Heated front seats and dual-zone climate start at SE. Touring adds ventilated front seats, heated rear seats, and a heated steering wheel.', appliesTo: 'SE and above / Touring', image: `${PHOTO}/interior.jpg` },
    { title: 'Space', body: 'Front/rear legroom 42.3 / 40.8 in. Cargo 16.7 cu ft. LX passenger volume 105.7 cu ft; moonroof trims 102.8 cu ft.', image: `${PHOTO}/interior.jpg` },
    { title: 'Audio', body: 'LX: 160-watt, 4 speakers. SE through Sport-L: 180-watt, 8 speakers. Touring: Bose 12-speaker premium audio.', image: `${PHOTO}/detail.jpg` },
  ],
  technology: [
    { title: 'Screens', body: 'LX and SE: 9-inch color touchscreen. Sport Hybrid and above: 12.3-inch. Every trim has a 10.2-inch digital instrument cluster.', image: `${PHOTO}/interior.jpg` },
    { title: 'Wireless CarPlay and Android Auto', body: 'Wireless Apple CarPlay and wireless Android Auto are standard on every 2026 Accord, along with a wireless phone charger.', image: `${PHOTO}/detail.jpg` },
    { title: 'Alexa Built-in', body: 'Alexa Built-in is standard on Sport Hybrid and above.', appliesTo: 'Sport Hybrid and above', image: `${PHOTO}/detail.jpg` },
    { title: 'Google built-in and HUD', body: 'Google built-in with Gemini, Google Maps, and a 6-inch head-up display are Touring Hybrid only.', appliesTo: 'Touring Hybrid', image: `${PHOTO}/detail.jpg` },
    { title: 'HondaLink', body: 'HondaLink is standard. Remote package trial lets the phone app lock, unlock, start, and check the car after enrollment.', image: `${PHOTO}/interior.jpg` },
  ],
  sensing: [
    { title: 'Honda Sensing suite', body: 'Standard on every trim: CMBS, Road Departure Mitigation, Lane Departure Warning, Forward Collision Warning, Adaptive Cruise with Low-Speed Follow, Lane Keeping Assist with Traffic Jam Assist, Traffic Sign Recognition, and Auto High-Beam.', image: `${PHOTO}/hybrid-silver.jpg` },
    { title: 'Collision Mitigation Braking', body: 'Can alert and assist when a frontal collision with a detected vehicle or pedestrian is likely, and can apply brake pressure if the system determines a collision is unavoidable. Driver still has to drive.', image: `${PHOTO}/exterior.jpg` },
    { title: 'Road Departure Mitigation', body: 'If the car crosses detected lane lines without signaling, RDM can steer or brake to help keep it on the road.', image: `${PHOTO}/black-drive.jpg` },
    { title: 'Blind Spot Information', body: 'BSI and Rear Cross Traffic Monitor start at SE. LX does not have them. Say that before a shopper sits in an LX.', appliesTo: 'SE and above', image: `${PHOTO}/se-wheel.jpg` },
    { title: 'Adaptive Cruise with Low-Speed Follow', body: 'Matches the speed of a detected vehicle ahead and can stop the car. A tap on the throttle restarts ACC after a stop.', image: `${PHOTO}/black-drive.jpg` },
    { title: 'Touring extras', body: 'Low Speed Braking Control, parking sensors, multi-angle rearview camera, and rain-sensing wipers are Touring Hybrid. EX-L also gets parking sensors.', appliesTo: 'Touring Hybrid / EX-L parking sensors', image: `${PHOTO}/canyon-blue-side.png` },
  ],
  awards: [
    { title: 'Car and Driver 10Best, 2026', detail: 'Honda lists a record 40 appearances on the Car and Driver 10Best Cars list, including 2026.', image: `${PHOTO}/award-10best.jpg` },
    { title: 'Hybrid mix', detail: 'Honda says hybrid-electric Accords were more than 50% of Accord sales in 2025. Use that as context, then quote this VIN.' },
  ],
  specs: [
    { label: 'Starting MSRP', value: '$28,395 LX, excluding $1,195 destination' },
    { label: 'Length / width / height', value: '195.7 / 73.3 / 57.1 in' },
    { label: 'Wheelbase', value: '111.4 in' },
    { label: 'Cargo', value: '16.7 cu ft' },
    { label: 'Fuel tank', value: '14.8 gal turbo · 12.8 gal hybrid' },
    { label: 'Drive', value: 'Front-wheel drive' },
  ],
  videos: ACCORD_2026_WATCH,
}

function uniqueVideos(blueprint: CourseBlueprint): WatchLink[] {
  const seen = new Set<string>()
  const out: WatchLink[] = []
  for (const lesson of blueprint.modules.flatMap((mod) => mod.lessons)) {
    for (const video of lesson.watchLinks || []) {
      if (!video.videoId || seen.has(video.videoId)) continue
      seen.add(video.videoId)
      out.push(video)
    }
  }
  return out
}

function explorerViews(blueprint: CourseBlueprint): StudioView[] {
  const explorer = blueprint.modules.flatMap((mod) => mod.lessons).find((lesson) => lesson.visualExplorer)?.visualExplorer
  const views: StudioView[] = []
  if (explorer?.exteriorUrl) views.push({ id: 'exterior', label: 'Exterior', src: explorer.exteriorUrl, kind: 'exterior', caption: explorer.caption || 'Exterior photo. Confirm this VIN.' })
  if (explorer?.interiorUrl) views.push({ id: 'interior', label: 'Interior', src: explorer.interiorUrl, kind: 'interior', caption: 'Cabin photo. Confirm equipment on this sticker.' })
  if (explorer?.detailUrl) views.push({ id: 'detail', label: 'Detail', src: explorer.detailUrl, kind: 'detail', caption: 'Detail photo. Confirm equipment on this sticker.' })
  if (explorer?.engineUrl) views.push({ id: 'engine', label: 'Powertrain', src: explorer.engineUrl, kind: 'engine', caption: 'Powertrain photo. Confirm this unit.' })
  return views
}

function featuresFromTrims(trims: VehicleTrim[], pattern: RegExp): StudioFeature[] {
  const seen = new Set<string>()
  const out: StudioFeature[] = []
  for (const trim of trims) {
    for (const feature of trim.features || []) {
      if (!pattern.test(feature) || seen.has(feature)) continue
      seen.add(feature)
      out.push({ title: feature, body: `Listed on ${trim.name}. Confirm it is on this VIN before you promise it.`, appliesTo: trim.name })
    }
  }
  return out
}

export function studioTabForModule(moduleIndex: number): StudioTab {
  if (moduleIndex === 2) return 'exterior'
  if (moduleIndex === 3) return 'performance'
  if (moduleIndex === 4) return 'interior'
  if (moduleIndex === 5) return 'technology'
  if (moduleIndex === 6) return 'sensing'
  if (moduleIndex === 7) return 'trims'
  return 'intro'
}

export function rotationViews(studio: ModelStudio, colorId: string | null): StudioView[] {
  const exterior = studio.views.filter((view) => view.kind === 'exterior' || view.kind === 'award')
  const pool = exterior.length ? exterior : studio.views
  const preferred = colorId ? pool.filter((view) => view.colorId === colorId) : []
  const seen = new Set<string>()
  const out: StudioView[] = []
  for (const view of [...preferred, ...pool]) {
    if (!view.src || seen.has(view.src)) continue
    seen.add(view.src)
    out.push(view)
  }
  return out
}

export function viewsForColor(studio: ModelStudio, colorId: string | null): StudioView[] {
  return rotationViews(studio, colorId)
}

export function colorsForTrim(studio: ModelStudio, trimId: string | null): StudioColor[] {
  if (!trimId || !studio.colors.length) return studio.colors
  const filtered = studio.colors.filter((color) => color.trimIds.includes(trimId))
  return filtered.length ? filtered : studio.colors
}

export function resolveModelStudio(blueprint: CourseBlueprint): ModelStudio {
  if (isAccord2026Blueprint(blueprint)) return ACCORD_STUDIO
  const views = explorerViews(blueprint)
  const trims = blueprint.trims || []
  const videos = uniqueVideos(blueprint)
  return {
    vehicleLabel: blueprint.vehicleQuery,
    startingMsrp: trims[0]?.msrp != null ? `$${trims[0].msrp.toLocaleString('en-US')}` : undefined,
    cityHwyMpg: trims[0]?.mpg || undefined,
    tagline: blueprint.yearCompare?.lineupChanges?.[0]?.detail || 'Use verified trim facts, then confirm this VIN.',
    colors: [],
    views,
    gallery: views,
    performance: featuresFromTrims(trims, /hp|hybrid|turbo|mpg|powertrain|engine/i),
    exterior: featuresFromTrims(trims, /wheel|light|moonroof|exterior|spoiler/i),
    interior: featuresFromTrims(trims, /seat|leather|cabin|cargo|audio|heat/i),
    technology: featuresFromTrims(trims, /screen|carplay|android|google|alexa|wireless|hud/i),
    sensing: featuresFromTrims(trims, /sensing|blind|brake|lane|camera|assist|collision/i),
    awards: [],
    specs: trims.slice(0, 6).map((trim) => ({
      label: trim.name,
      value: [trim.msrp != null ? `$${trim.msrp.toLocaleString('en-US')}` : null, trim.powertrain, trim.mpg].filter(Boolean).join(' · '),
    })),
    videos,
  }
}
