export type PodcastSpeed = 1 | 1.25 | 1.5

export type PodcastPlayer = {
  play: () => void
  pause: () => void
  seek: (seconds: number) => void
  setSpeed: (speed: PodcastSpeed) => void
  stop: () => void
  usingSpeech: boolean
}

type Options = {
  audioUrl?: string | null
  scriptSegments: string[]
  onSegment?: (index: number) => void
  onTime?: (current: number, duration: number) => void
  onEnded?: () => void
}

export function createPodcastPlayer(options: Options): PodcastPlayer {
  const audio = typeof Audio !== 'undefined' && options.audioUrl ? new Audio(options.audioUrl) : null
  let speechIndex = 0
  let speaking = false
  let speed: PodcastSpeed = 1
  let cancelled = false

  const stopSpeech = () => {
    speaking = false
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel()
    }
  }

  const speakFrom = (index: number) => {
    if (cancelled || typeof window === 'undefined' || !window.speechSynthesis) return
    const segments = options.scriptSegments
    if (index >= segments.length) {
      speaking = false
      options.onEnded?.()
      return
    }
    speechIndex = index
    options.onSegment?.(index)
    const utter = new SpeechSynthesisUtterance(segments[index])
    utter.rate = speed
    utter.onend = () => {
      if (!cancelled && speaking) speakFrom(index + 1)
    }
    speaking = true
    window.speechSynthesis.speak(utter)
  }

  if (audio) {
    audio.addEventListener('timeupdate', () => {
      options.onTime?.(audio.currentTime, audio.duration || 0)
    })
    audio.addEventListener('ended', () => options.onEnded?.())
    audio.addEventListener('error', () => {
      speakFrom(0)
    })
  }

  return {
    usingSpeech: !audio,
    play() {
      cancelled = false
      if (audio && !audio.error) {
        void audio.play().catch(() => speakFrom(speechIndex))
        return
      }
      speakFrom(speechIndex)
    },
    pause() {
      audio?.pause()
      if (typeof window !== 'undefined') window.speechSynthesis?.pause()
      speaking = false
    },
    seek(seconds: number) {
      if (audio) audio.currentTime = seconds
    },
    setSpeed(next: PodcastSpeed) {
      speed = next
      if (audio) audio.playbackRate = next
    },
    stop() {
      cancelled = true
      speaking = false
      if (audio) {
        audio.pause()
        audio.removeAttribute('src')
        audio.load()
      }
      stopSpeech()
    },
  }
}
