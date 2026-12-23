'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Pause, Play } from 'lucide-react'
import { createPodcastPlayer, type PodcastSpeed } from '@/services/podcast-player'
import type { PodcastBrief } from '@/types/course-blueprint'
import { cn } from '@/lib/utils'

const SPEEDS: PodcastSpeed[] = [1, 1.25, 1.5]

export function PodcastTab({ brief, lessonKey }: { brief: PodcastBrief; lessonKey: string }) {
  const playerRef = useRef<ReturnType<typeof createPodcastPlayer> | null>(null)
  const [playing, setPlaying] = useState(false)
  const [speed, setSpeed] = useState<PodcastSpeed>(1)
  const [active, setActive] = useState(0)
  const [time, setTime] = useState({ current: 0, duration: 0 })
  const segments = useMemo(() => brief.scriptSegments ?? [], [brief.scriptSegments])

  useEffect(() => {
    const player = createPodcastPlayer({
      audioUrl: brief.audioUrl,
      scriptSegments: segments,
      onSegment: setActive,
      onTime: (current, duration) => setTime({ current, duration }),
      onEnded: () => setPlaying(false),
    })
    playerRef.current = player
    return () => {
      player.stop()
      playerRef.current = null
    }
  }, [brief.audioUrl, lessonKey, segments])

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => {
            const player = playerRef.current
            if (!player) return
            if (playing) {
              player.pause()
              setPlaying(false)
            } else {
              player.play()
              setPlaying(true)
            }
          }}
          className="inline-flex h-9 items-center gap-2 rounded-lg bg-[color:var(--blue)] px-3.5 text-sn-sm font-semibold text-white hover:opacity-90"
        >
          {playing ? <Pause className="size-3.5" /> : <Play className="size-3.5" />}
          {playing ? 'Pause' : 'Play'}
        </button>
        {SPEEDS.map((value) => (
          <button
            key={value}
            type="button"
            onClick={() => {
              setSpeed(value)
              playerRef.current?.setSpeed(value)
            }}
            className={cn(
              'h-8 rounded-md px-2.5 text-sn-xs font-semibold',
              speed === value
                ? 'bg-[color:var(--bt)] text-[color:var(--blue)]'
                : 'text-[color:var(--t2)] hover:bg-[color:var(--s3)]',
            )}
          >
            {value}x
          </button>
        ))}
      </div>
      {brief.audioUrl ? (
        <input
          type="range"
          min={0}
          max={Math.max(1, time.duration)}
          value={time.current}
          onChange={(e) => playerRef.current?.seek(Number(e.target.value))}
          className="w-full"
          aria-label="Seek podcast"
        />
      ) : (
        <p className="text-sn-xs text-[color:var(--t3)]">Playing the lesson script with device speech.</p>
      )}
      <ol className="space-y-2">
        {segments.map((line, index) => (
          <li
            key={`${lessonKey}-${index}`}
            className={cn(
              'rounded-lg px-3 py-2 text-sn-sm leading-relaxed',
              index === active
                ? 'bg-[color:var(--bt)] text-[color:var(--t1)]'
                : 'text-[color:var(--t2)]',
            )}
          >
            {line}
          </li>
        ))}
      </ol>
    </div>
  )
}
