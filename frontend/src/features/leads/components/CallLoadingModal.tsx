'use client'

/**
 * CallLoadingModal - FIXED VERSION
 * - Proper microphone cleanup on close
 * - Async handleClose with delays for cleanup
 * - Enhanced logging for debugging
 */

import { useState, useEffect, useCallback } from 'react'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { Mic, Phone, X } from 'lucide-react'
import { useVoiceSessionStore } from '@/store/voiceSessionStore'
import { useAudioRecorder } from '@/lib/audio/useAudioRecorder'
import { useAudioPlayback } from '@/lib/audio/useAudioPlayback'
import { cn } from '@/lib/utils'

interface CallLoadingModalProps {
  isOpen: boolean
  sessionId: string
  token: string
  leadName: string
  leadRole: string
  leadCompany: string
  onClose: () => void
}

export function CallLoadingModal({
  isOpen,
  sessionId,
  token,
  leadName,
  leadRole,
  leadCompany,
  onClose,
}: CallLoadingModalProps) {
  const [callDuration, setCallDuration] = useState(0)
  const [isMuted, setIsMuted] = useState(false)

  const {
    isConnected,
    isAISpeaking,
    connect,
    disconnect,
    sendAudio,
  } = useVoiceSessionStore()

  const initials = leadName
    .split(' ')
    .filter(Boolean)
    .map((n) => n[0])
    .join('')
    .slice(0, 2)
    .toUpperCase()

  // 1. Connect WS when modal opens
  useEffect(() => {
    if (!isOpen) return

    console.log('🔌 [CallModal] Modal opened. Initializing connection...')

    if (sessionId && token) {
      console.log('🔗 [CallModal] Connecting to WebSocket with Session ID:', sessionId)
      connect(sessionId, token)
    } else {
      console.error('❌ [CallModal] Missing Session ID or Token!')
    }

    return () => {
      console.log('🔌 [CallModal] Modal closing. Disconnecting...')
      if (isRecording) {
        console.log('🛑 [CallModal] Stopping recording on modal close')
        stopRecording()
      }
      disconnect()
    }
  }, [isOpen, sessionId, token, connect, disconnect])

  // Call timer
  useEffect(() => {
    if (!isOpen) {
      setCallDuration(0)
      return
    }

    const timer = setInterval(() => {
      setCallDuration((prev) => prev + 1)
    }, 1000)

    return () => clearInterval(timer)
  }, [isOpen])

  // Format time as MM:SS
  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`
  }

  // 2. Audio recording callback
  const handleAudioData = useCallback(
    (base64Audio: string) => {
      // Log every ~5 seconds to avoid spamming
      if (Math.random() < 0.05) { 
          console.log(`🎤 [CallModal] Audio chunk captured (${base64Audio.length} bytes)`) 
      }

      if (!isMuted && isConnected) {
        sendAudio(base64Audio)
      } else if (isMuted) {
        console.log('🔇 [CallModal] Audio ignored (Muted)')
      }
    },
    [isMuted, isConnected, sendAudio]
  )

  // Audio hooks
  const { isRecording, startRecording, stopRecording } = useAudioRecorder({
    sampleRate: 24000,
    chunkDuration: 250,
    onAudioData: handleAudioData,
  })

  const { queueAudio } = useAudioPlayback({
    sampleRate: 24000,
  })

  // Listen for AI audio events
  useEffect(() => {
    const handleAIAudio = (event: CustomEvent) => {
      console.log('🤖 [CallModal] Received AI Audio chunk')
      queueAudio(event.detail.data)
    }

    window.addEventListener('ai-audio', handleAIAudio as EventListener)
    return () => window.removeEventListener('ai-audio', handleAIAudio as EventListener)
  }, [queueAudio])

  // 3. Start recording when connected
  useEffect(() => {
    if (isOpen && isConnected && !isRecording) {
      console.log('✅ [CallModal] WebSocket Connected! Starting Microphone...')
      startRecording()
    }
  }, [isOpen, isConnected, isRecording, startRecording])

  // Stop recording when disconnected or modal closed
  useEffect(() => {
    if ((!isOpen || !isConnected) && isRecording) {
      console.log('🛑 [CallModal] Connection lost or closed. Stopping Microphone.')
      stopRecording()
    }
  }, [isOpen, isConnected, isRecording, stopRecording])

  // Cleanup on unmount (CRITICAL)
  useEffect(() => {
    return () => {
      console.log('🧹 [CallModal] Component unmounting - final cleanup')
      if (isRecording) {
        console.log('🛑 [CallModal] Force stopping microphone on unmount')
        stopRecording()
      }
      disconnect()
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  // FIXED: Async handleClose with proper cleanup delays
  const handleClose = async () => {
    console.log('👋 [CallModal] User clicked Hang Up')
    
    // 1. Stop recording IMMEDIATELY
    if (isRecording) {
      console.log('🛑 [CallModal] Stopping microphone')
      stopRecording()
    }
    
    // 2. Wait for recording to fully stop (critical!)
    await new Promise(resolve => setTimeout(resolve, 200))
    console.log('⏱️ [CallModal] Waited 200ms for recording cleanup')
    
    // 3. Disconnect WebSocket
    console.log('🔌 [CallModal] Disconnecting WebSocket')
    disconnect()
    
    // 4. Wait for WebSocket cleanup
    await new Promise(resolve => setTimeout(resolve, 100))
    console.log('⏱️ [CallModal] Waited 100ms for WebSocket cleanup')
    
    // 5. Call parent's onClose
    console.log('✅ [CallModal] Cleanup complete, calling onClose()')
    onClose()
  }

  const toggleMute = () => {
    console.log(isMuted ? '🎙️ [CallModal] Unmuting' : '🔇 [CallModal] Muting')
    setIsMuted((v) => !v)
  }

  if (!isOpen) return null

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/40 backdrop-blur-sm" />

      {/* Modal */}
      <div className="relative bg-white rounded-[24px] shadow-2xl w-full max-w-lg mx-4 p-10">
        {/* Close Button */}
        <button
          onClick={handleClose}
          className="absolute top-6 right-6 p-2 hover:bg-gray-100 rounded-full transition-colors"
        >
          <X className="w-5 h-5 text-gray-400" />
        </button>

        {/* Customer Info */}
        <div className="flex items-center gap-4 mb-8">
          <Avatar className="w-16 h-16 bg-gray-300">
            <AvatarFallback className="bg-gray-300 text-gray-600 font-semibold text-lg">
              {initials}
            </AvatarFallback>
          </Avatar>
          <div>
            <h2 className="text-2xl font-bold text-gray-900">{leadName}</h2>
            <p className="text-sm text-gray-600">
              {leadRole} at {leadCompany}
            </p>
          </div>
        </div>

        {/* Call Status */}
        <div className="text-center mb-6">
          <div className="flex items-center justify-center gap-2 mb-2">
            <div className={cn("w-2 h-2 rounded-full animate-pulse", isConnected ? "bg-green-500" : "bg-yellow-500")} />
            <p className="text-sm text-gray-600">
              {isConnected ? 'Call in progress' : 'Connecting...'}
            </p>
          </div>

          <p className="text-5xl font-bold text-gray-900 tracking-tight">
            {formatTime(callDuration)}
          </p>
        </div>

        {/* Waveform Animation */}
        <div className="flex items-center justify-center gap-1 h-24 mb-8">
          {Array.from({ length: 40 }).map((_, i) => (
            <div
              key={i}
              className={cn(
                'w-1.5 rounded-full animate-wave',
                isAISpeaking ? 'bg-green-500' : 'bg-[#8B5CF6]'
              )}
              style={{
                animationDelay: `${i * 0.05}s`,
                animationDuration: '1.2s',
              }}
            />
          ))}
        </div>

        {/* Action Buttons */}
        <div className="flex items-center justify-center gap-6 mb-6">
          {/* Mute/Unmute Button */}
          <button
            onClick={toggleMute}
            className={cn(
              'w-16 h-16 rounded-full flex items-center justify-center transition-colors',
              isMuted
                ? 'bg-gray-200 hover:bg-gray-300'
                : 'bg-white hover:bg-gray-50 border-2 border-gray-200'
            )}
          >
            <Mic className={cn('w-7 h-7', isMuted ? 'text-gray-400' : 'text-gray-600')} />
          </button>

          {/* End Call Button */}
          <button
            onClick={handleClose}
            className="w-16 h-16 rounded-full bg-[#8B5CF6] hover:bg-[#7C3AED] flex items-center justify-center transition-colors shadow-lg"
          >
            <Phone className="w-7 h-7 text-white" />
          </button>
        </div>

        <p className="text-center text-sm text-gray-500">
          Speak naturally — AI is listening
        </p>

        <style jsx>{`
          @keyframes wave {
            0%,
            100% {
              height: 8px;
            }
            50% {
              height: 64px;
            }
          }
          .animate-wave {
            animation: wave 1.2s ease-in-out infinite;
          }
        `}</style>
      </div>
    </div>
  )
}