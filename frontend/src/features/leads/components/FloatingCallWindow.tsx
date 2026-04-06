'use client'

/**
 * FloatingCallWindow Component
 *
 * A draggable floating window for voice calls
 * Shows AI status, mute/end call controls, and call timer
 */

import { useState, useRef, useEffect, useCallback, useMemo } from 'react'
import { Persona, Lead, ScoutingReport } from '@/types'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  PhoneOff,
  Mic,
  MicOff,
  Minus,
  Square,
  X,
  GripVertical,
  Clock,
  Loader2,
} from 'lucide-react'
import { useVoiceSessionStore } from '@/store/voiceSessionStore'
import { useAudioRecorder } from '@/lib/audio/useAudioRecorder'
import { useAudioPlayback } from '@/lib/audio/useAudioPlayback'
import { cn } from '@/lib/utils'

interface FloatingCallWindowProps {
  lead: Lead
  persona: Persona
  report: ScoutingReport | null
  sessionId: string
  onClose: () => void
}

export function FloatingCallWindow({
  lead,
  persona,
  report,
  sessionId,
  onClose,
}: FloatingCallWindowProps) {
  const {
    isConnected,
    isConnecting,
    connectionError,
    isAIThinking,
    isAISpeaking,
    sendAudio,
    sendInterrupt,
    endSession,
    disconnect,
  } = useVoiceSessionStore()

  // Window state
  const [isMinimized, setIsMinimized] = useState(false)
  const [position, setPosition] = useState({ x: 20, y: 100 })
  const [isDragging, setIsDragging] = useState(false)
  const dragOffsetRef = useRef({ x: 0, y: 0 })
  const windowRef = useRef<HTMLDivElement>(null)

  // Call state
  const [isMuted, setIsMuted] = useState(false)
  const [callDuration, setCallDuration] = useState(0)
  const bargeInCooldownRef = useRef(0)

  // Memoize audio callback to prevent recreating hooks
  const playbackBargeInGuardUntilRef = useRef(0)

  const { queueAudio, clearQueue, playbackBusyRef } = useAudioPlayback({
    sampleRate: 24000,
    onPlaybackStart: () => {
      playbackBargeInGuardUntilRef.current = Date.now() + 1300
    },
  })

  const handleAudioData = useCallback(
    (base64Audio: string) => {
      if (!isMuted && isConnected && !playbackBusyRef.current) {
        sendAudio(base64Audio)
      }
    },
    [isMuted, isConnected, sendAudio, playbackBusyRef],
  )

  const { isRecording, startRecording, stopRecording } = useAudioRecorder({
    sampleRate: 24000,
    chunkDuration: 48,
    speechStartThreshold: 0.034,
    onAudioData: handleAudioData,
    onSpeechStart: (maxAmplitude) => {
      if (isMuted) return
      if (Date.now() < playbackBargeInGuardUntilRef.current) return
      if (!isAISpeaking && !playbackBusyRef.current) return
      if (playbackBusyRef.current && maxAmplitude < 0.082) return
      const now = Date.now()
      if (now < bargeInCooldownRef.current) return
      bargeInCooldownRef.current = now + 600
      sendInterrupt()
      clearQueue()
    },
  })

  // Listen for AI audio events
  useEffect(() => {
    const handleAIAudio = (event: CustomEvent) => {
      queueAudio(event.detail.data)
    }

    window.addEventListener('ai-audio', handleAIAudio as EventListener)
    return () => {
      window.removeEventListener('ai-audio', handleAIAudio as EventListener)
    }
  }, [queueAudio])

  // Barge-in: stop AI playback immediately when backend signals interruption
  useEffect(() => {
    const handleInterrupt = () => {
      clearQueue()
    }
    window.addEventListener('ai-interrupt', handleInterrupt as EventListener)
    return () => window.removeEventListener('ai-interrupt', handleInterrupt as EventListener)
  }, [clearQueue])

  // Start recording when connected (only once)
  useEffect(() => {
    if (isConnected && !isRecording) {
      startRecording()
    }
  }, [isConnected]) // eslint-disable-line react-hooks/exhaustive-deps

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      stopRecording()
    }
  }, []) // eslint-disable-line react-hooks/exhaustive-deps

  // Call timer
  useEffect(() => {
    if (!isConnected) return

    const interval = setInterval(() => {
      setCallDuration(prev => prev + 1)
    }, 1000)

    return () => clearInterval(interval)
  }, [isConnected])

  // Format duration as MM:SS
  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  // Dragging handlers - optimized for performance
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    const target = e.target as HTMLElement
    if (target.closest('button')) return

    e.preventDefault()
    setIsDragging(true)

    const rect = windowRef.current?.getBoundingClientRect()
    if (rect) {
      dragOffsetRef.current = {
        x: e.clientX - rect.left,
        y: e.clientY - rect.top,
      }
    }
  }, [])

  useEffect(() => {
    if (!isDragging) return

    const handleMouseMove = (e: MouseEvent) => {
      // Use requestAnimationFrame for smooth dragging
      requestAnimationFrame(() => {
        const newX = e.clientX - dragOffsetRef.current.x
        const newY = e.clientY - dragOffsetRef.current.y

        const maxX = window.innerWidth - (windowRef.current?.offsetWidth || 300)
        const maxY = window.innerHeight - (windowRef.current?.offsetHeight || 200)

        setPosition({
          x: Math.max(0, Math.min(newX, maxX)),
          y: Math.max(0, Math.min(newY, maxY)),
        })
      })
    }

    const handleMouseUp = () => {
      setIsDragging(false)
    }

    document.addEventListener('mousemove', handleMouseMove)
    document.addEventListener('mouseup', handleMouseUp)

    return () => {
      document.removeEventListener('mousemove', handleMouseMove)
      document.removeEventListener('mouseup', handleMouseUp)
    }
  }, [isDragging])

  // Toggle mute
  const toggleMute = useCallback(() => {
    setIsMuted(prev => {
      if (!prev) {
        // Muting - interrupt AI
        sendInterrupt()
        clearQueue()
      }
      return !prev
    })
  }, [sendInterrupt, clearQueue])

  // End call
  const handleEndCall = useCallback(() => {
    stopRecording()
    clearQueue()
    endSession()
    disconnect()
    onClose()
  }, [stopRecording, clearQueue, endSession, disconnect, onClose])

  // Toggle minimize
  const toggleMinimize = useCallback(() => {
    setIsMinimized(prev => !prev)
  }, [])

  return (
    <div
      ref={windowRef}
      className={cn(
        'fixed z-[100] bg-background border border-border rounded-xl shadow-elevated',
        isMinimized ? 'w-64' : 'w-80',
        isDragging ? 'cursor-grabbing' : '',
        // Only apply transition when NOT dragging
        !isDragging && 'transition-[width] duration-200'
      )}
      style={{ top: position.y, left: position.x }}
    >
      {/* Header / Drag Handle */}
      <div
        className={cn(
          'flex items-center justify-between px-3 py-2 border-b border-border bg-surface rounded-t-xl',
          'cursor-grab select-none',
          isDragging && 'cursor-grabbing'
        )}
        onMouseDown={handleMouseDown}
      >
        <div className="flex items-center gap-2">
          <GripVertical className="w-4 h-4 text-muted-foreground" />

          {/* Status indicator */}
          {isConnecting && (
            <Badge variant="outline" className="gap-1 text-xs">
              <Loader2 className="w-3 h-3 animate-spin" />
              Connecting...
            </Badge>
          )}
          {isConnected && (
            <Badge variant="destructive" className="gap-1 text-xs">
              <span className="w-1.5 h-1.5 bg-card rounded-full animate-pulse" />
              LIVE
            </Badge>
          )}
          {connectionError && (
            <Badge variant="destructive" className="text-xs">Error</Badge>
          )}
        </div>

        <div className="flex items-center gap-1">
          {/* Single toggle button */}
          <Button
            variant="ghost"
            size="icon"
            className="w-7 h-7"
            onClick={toggleMinimize}
            title={isMinimized ? 'Expand' : 'Minimize'}
          >
            {isMinimized ? <Square className="w-3 h-3" /> : <Minus className="w-3.5 h-3.5" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            className="w-7 h-7 hover:bg-destructive/10 hover:text-destructive"
            onClick={handleEndCall}
            title="End call"
          >
            <X className="w-3.5 h-3.5" />
          </Button>
        </div>
      </div>

      {/* Content (hidden when minimized) */}
      {!isMinimized && (
        <div className="flex flex-col">
          {/* Call Display */}
          <div className="flex flex-col items-center justify-center p-4">
            {/* AI Avatar with status */}
            <div className="relative mb-3">
              {isAISpeaking && (
                <div className="absolute -inset-1.5 rounded-full bg-primary/30 animate-pulse" />
              )}
              {isAIThinking && !isAISpeaking && (
                <div className="absolute -inset-1.5">
                  <div className="w-full h-full rounded-full border-2 border-primary/50 animate-spin border-t-primary" />
                </div>
              )}

              <Avatar className={cn(
                'w-16 h-16 border-2',
                isAISpeaking ? 'border-primary' : 'border-border'
              )}>
                <AvatarFallback className="bg-cyan-700 text-white text-lg font-bold">
                  {persona.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                </AvatarFallback>
              </Avatar>
            </div>

            {/* Persona Name */}
            <h3 className="font-bold text-foreground mb-1 text-base">
              {persona.name}
            </h3>

            {/* Lead info */}
            <p className="text-xs text-muted-foreground mb-2">
              Practice with {lead.full_name}
            </p>

            {/* Status */}
            <div className="flex items-center gap-2 mb-3 h-5">
              {isAISpeaking && (
                <div className="flex items-center gap-1.5 text-primary">
                  <div className="flex items-end gap-0.5 h-4">
                    {[1, 2, 3, 2, 1].map((height, i) => (
                      <div
                        key={i}
                        className="w-0.5 bg-primary rounded-full animate-pulse"
                        style={{
                          height: `${height * 4}px`,
                          animationDelay: `${i * 100}ms`,
                        }}
                      />
                    ))}
                  </div>
                  <span className="text-xs font-medium">Speaking...</span>
                </div>
              )}
              {!isAISpeaking && isConnected && (
                <div className="flex items-center gap-1.5 text-muted-foreground">
                  <Mic className="w-3 h-3" />
                  <span className="text-xs">Listening...</span>
                </div>
              )}
            </div>

            {/* Duration */}
            <Badge variant="outline" className="font-mono gap-1 text-xs">
              <Clock className="w-3 h-3" />
              {formatDuration(callDuration)}
            </Badge>
          </div>

          {/* Controls */}
          <div className="p-3 border-t border-border bg-surface/50 rounded-b-xl">
            <div className="flex items-center justify-center gap-3">
              {/* Mute Button */}
              <Button
                variant={isMuted ? 'destructive' : 'outline'}
                size="icon"
                onClick={toggleMute}
                className="rounded-full w-10 h-10"
              >
                {isMuted ? (
                  <MicOff className="w-4 h-4" />
                ) : (
                  <Mic className="w-4 h-4" />
                )}
              </Button>

              {/* End Call Button */}
              <Button
                variant="destructive"
                size="sm"
                onClick={handleEndCall}
                className="gap-1.5 px-4"
              >
                <PhoneOff className="w-4 h-4" />
                End
              </Button>
            </div>

            {isMuted && (
              <p className="text-center text-xs text-muted-foreground mt-2">
                Microphone muted
              </p>
            )}
          </div>
        </div>
      )}

      {/* Minimized View */}
      {isMinimized && (
        <div className="flex items-center justify-between px-3 py-2">
          <div className="flex items-center gap-2">
            <Avatar className="w-8 h-8">
              <AvatarFallback className="bg-cyan-700 text-white text-xs font-bold">
                {persona.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
              </AvatarFallback>
            </Avatar>
            <div>
              <p className="text-xs font-medium text-foreground">{persona.name}</p>
              <p className="text-xs text-muted-foreground">{formatDuration(callDuration)}</p>
            </div>
          </div>
          <div className="flex items-center gap-1">
            <Button
              variant={isMuted ? 'destructive' : 'ghost'}
              size="icon"
              className="w-7 h-7"
              onClick={toggleMute}
            >
              {isMuted ? <MicOff className="w-3 h-3" /> : <Mic className="w-3 h-3" />}
            </Button>
            <Button
              variant="destructive"
              size="icon"
              className="w-7 h-7"
              onClick={handleEndCall}
            >
              <PhoneOff className="w-3 h-3" />
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
