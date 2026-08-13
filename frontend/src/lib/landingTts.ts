const EVENT = 'salesnest:landing-tts'

let generation = 0
let current: HTMLAudioElement | null = null
let currentUrl: string | null = null
const blobCache = new Map<string, Blob>()
const prefetchInflight = new Map<string, Promise<void>>()

function releaseAudio() {
  current?.pause()
  current = null
  if (currentUrl) {
    URL.revokeObjectURL(currentUrl)
    currentUrl = null
  }
}

export function stopLandingTts() {
  generation += 1
  releaseAudio()
}

async function playBlob(blob: Blob, my: number): Promise<HTMLAudioElement> {
  if (blob.size < 1000) {
    throw new Error('Voice audio was empty')
  }
  const url = URL.createObjectURL(blob)
  if (my !== generation) {
    URL.revokeObjectURL(url)
    throw new DOMException('Superseded', 'AbortError')
  }

  currentUrl = url
  const audio = new Audio(url)
  current = audio
  audio.onended = () => {
    if (current === audio) releaseAudio()
  }
  await audio.play()
  if (my !== generation) {
    audio.pause()
    throw new DOMException('Superseded', 'AbortError')
  }
  return audio
}

export async function playLandingTtsResponse(res: Response): Promise<HTMLAudioElement> {
  const my = ++generation
  window.dispatchEvent(new CustomEvent(EVENT))
  releaseAudio()
  if (my !== generation) {
    throw new DOMException('Superseded', 'AbortError')
  }
  if (!res.ok) {
    throw new Error(`Voice unavailable (${res.status})`)
  }
  return playBlob(await res.blob(), my)
}

export function hasLandingTtsCache(path: string): boolean {
  return blobCache.has(path)
}

export async function prefetchLandingTts(path: string): Promise<void> {
  if (blobCache.has(path)) return
  const existing = prefetchInflight.get(path)
  if (existing) {
    await existing
    return
  }
  const pending = (async () => {
    const res = await fetch(path, { cache: 'force-cache' })
    if (!res.ok) return
    const blob = await res.blob()
    if (blob.size >= 1000) blobCache.set(path, blob)
  })().finally(() => {
    prefetchInflight.delete(path)
  })
  prefetchInflight.set(path, pending)
  await pending
}

export async function playLandingTts(
  path: string,
  init?: RequestInit,
): Promise<HTMLAudioElement> {
  const my = ++generation
  window.dispatchEvent(new CustomEvent(EVENT))
  releaseAudio()

  const cached = !init && blobCache.get(path)
  if (cached) {
    return playBlob(cached, my)
  }

  const pending = prefetchInflight.get(path)
  if (!init && pending) {
    await pending
    if (my !== generation) {
      throw new DOMException('Superseded', 'AbortError')
    }
    const warmed = blobCache.get(path)
    if (warmed) return playBlob(warmed, my)
  }

  const mutating = Boolean(init?.method && init.method !== 'GET')
  const res = await fetch(path, { cache: mutating ? 'no-store' : 'force-cache', ...init })
  if (my !== generation) {
    throw new DOMException('Superseded', 'AbortError')
  }
  if (!res.ok) {
    throw new Error(`Voice unavailable (${res.status})`)
  }
  const blob = await res.blob()
  if (!init && blob.size >= 1000) blobCache.set(path, blob)
  return playBlob(blob, my)
}

export function onLandingTtsStart(handler: () => void) {
  window.addEventListener(EVENT, handler)
  return () => window.removeEventListener(EVENT, handler)
}
