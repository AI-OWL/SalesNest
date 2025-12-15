'use client'

/**
 * CallInterface Component
 *
 * In-panel call UI that shows alongside the scouting report
 */

import { useState, useEffect, useCallback } from 'react'
import { Lead, ScoutingReport, Persona } from '@/types'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import {
  Phone,
  PhoneOff,
  Mic,
  MicOff,
  Volume2,
  VolumeX,
  Clock,
  User,
  Bot,
  Sparkles,
  AlertTriangle,
} from 'lucide-react'
import { useVoiceSessionStore } from '@/store/voiceSessionStore'
import { useAuthStore } from '@/store/authStore'
import { cn } from '@/lib/utils'

interface CallInterfaceProps {
  lead: Lead
  report: ScoutingReport | null
  onEndCall: () => void
}

// Mock personas for now - in production would fetch from API
const MOCK_PERSONAS: Partial<Persona>[] = [
  { id: '1', name: 'Sarah (Coach)', disc_type: 'I' },
  { id: '2', name: 'Michael (Challenger)', disc_type: 'D' },
  { id: '3', name: 'Emily (Supportive)', disc_type: 'S' },
]

export function CallInterface({ lead, report, onEndCall }: CallInterfaceProps) {
  const { getToken } = useAuthStore()
  const {
    isConnected,
    isConnecting,
    connectionError,
    isAIThinking,
    isAISpeaking,
    connect,
    disconnect,
    sendAudio,
    endSession,
  } = useVoiceSessionStore()

  const [selectedPersona, setSelectedPersona] = useState<string>(MOCK_PERSONAS[0]?.id || '')
  const [callDuration, setCallDuration] = useState(0)
  const [isMuted, setIsMuted] = useState(false)
  const [callStarted, setCallStarted] = useState(false)

  // Call timer
  useEffect(() => {
    if (callStarted && isConnected) {
      const interval = setInterval(() => {
        setCallDuration(prev => prev + 1)
      }, 1000)
      return () => clearInterval(interval)
    }
  }, [callStarted, isConnected])

  // Format duration
  const formatDuration = (seconds: number) => {
    const mins = Math.floor(seconds / 60)
    const secs = seconds % 60
    return `${mins}:${secs.toString().padStart(2, '0')}`
  }

  // Start call
  const handleStartCall = async () => {
    const token = await getToken()
    if (!token) return

    setCallStarted(true)
    setCallDuration(0)

    // In a real implementation, this would create a training session
    // and connect to the WebSocket with the lead context
    // For now, we'll just mark it as connected
    // connect(sessionId, token)
  }

  // End call
  const handleEndCall = useCallback(() => {
    setCallStarted(false)
    setCallDuration(0)
    disconnect()
    onEndCall()
  }, [disconnect, onEndCall])

  // Toggle mute
  const toggleMute = () => {
    setIsMuted(prev => !prev)
  }

  const persona = MOCK_PERSONAS.find(p => p.id === selectedPersona)

  return (
    <div className="h-full flex flex-col">
      {/* Call Header */}
      <div className="p-4 border-b border-border bg-surface">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className={cn(
              'w-10 h-10 rounded-full flex items-center justify-center',
              callStarted ? 'bg-success animate-pulse' : 'bg-surface'
            )}>
              <Phone className={cn('w-5 h-5', callStarted ? 'text-white' : 'text-muted-foreground')} />
            </div>
            <div>
              <h3 className="font-semibold text-foreground">
                {callStarted ? 'Call in Progress' : 'Practice Call'}
              </h3>
              <p className="text-sm text-muted-foreground">
                with {lead.full_name}
              </p>
            </div>
          </div>

          {callStarted && (
            <Badge variant="destructive" className="gap-1 animate-pulse">
              <span className="w-2 h-2 bg-white rounded-full" />
              LIVE
            </Badge>
          )}
        </div>
      </div>

      {/* Pre-call Setup */}
      {!callStarted && (
        <div className="flex-1 p-6 flex flex-col">
          {/* Lead Context */}
          <Card className="mb-4">
            <CardContent className="p-4">
              <div className="flex items-center gap-3">
                <Avatar className="w-12 h-12 bg-gradient-primary">
                  <AvatarFallback className="text-white font-bold">
                    {lead.full_name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                  </AvatarFallback>
                </Avatar>
                <div className="flex-1">
                  <p className="font-semibold text-foreground">{lead.full_name}</p>
                  {lead.job_title && lead.company_name && (
                    <p className="text-sm text-muted-foreground">
                      {lead.job_title} at {lead.company_name}
                    </p>
                  )}
                </div>
                {report?.personality.predicted_disc_type && (
                  <Badge variant="outline">
                    DISC: {report.personality.predicted_disc_type}
                  </Badge>
                )}
              </div>
            </CardContent>
          </Card>

          {/* Persona Selection */}
          <div className="mb-6">
            <label className="text-sm font-medium text-foreground mb-2 block">
              Select AI Persona
            </label>
            <Select
              value={selectedPersona}
              onValueChange={setSelectedPersona}
            >
              <SelectTrigger>
                <SelectValue placeholder="Choose a persona" />
              </SelectTrigger>
              <SelectContent>
                {MOCK_PERSONAS.map(p => (
                  <SelectItem key={p.id} value={p.id!}>
                    <div className="flex items-center gap-2">
                      <Bot className="w-4 h-4" />
                      {p.name}
                      <Badge variant="outline" size="sm">{p.disc_type}</Badge>
                    </div>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground mt-1">
              The AI will roleplay as {persona?.name || 'your prospect'} based on their DISC profile
            </p>
          </div>

          {/* Quick Tips */}
          {report && (
            <Card className="mb-6 border-primary/30 bg-primary/5">
              <CardHeader className="pb-2">
                <CardTitle className="text-sm flex items-center gap-2 text-primary">
                  <Sparkles className="w-4 h-4" />
                  Quick Tips for This Call
                </CardTitle>
              </CardHeader>
              <CardContent className="text-sm space-y-2">
                {report.communication_tips.slice(0, 3).map((tip, idx) => (
                  <div key={idx} className="flex items-start gap-2">
                    <span className="text-primary">•</span>
                    <span className="text-foreground">{tip}</span>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <div className="flex-1" />

          {/* Start Call Button */}
          <Button
            variant="gradient"
            size="lg"
            onClick={handleStartCall}
            className="w-full gap-2"
          >
            <Phone className="w-5 h-5" />
            Start Practice Call
          </Button>
        </div>
      )}

      {/* Active Call UI */}
      {callStarted && (
        <div className="flex-1 flex flex-col">
          {/* Call Display */}
          <div className="flex-1 flex flex-col items-center justify-center p-6">
            {/* AI Avatar with status */}
            <div className="relative mb-6">
              {isAISpeaking && (
                <>
                  <div className="absolute -inset-4 rounded-full bg-gradient-primary opacity-20 animate-ping" />
                  <div className="absolute -inset-2 rounded-full bg-gradient-primary opacity-30 animate-pulse" />
                </>
              )}
              {isAIThinking && !isAISpeaking && (
                <div className="absolute -inset-2">
                  <div className="w-full h-full rounded-full border-4 border-primary/50 animate-spin border-t-primary" />
                </div>
              )}

              <Avatar className={cn(
                'w-32 h-32 border-4 transition-all duration-300',
                isAISpeaking ? 'border-primary shadow-glow' : 'border-border'
              )}>
                <AvatarFallback className="bg-gradient-primary text-white text-3xl font-bold">
                  {persona?.name?.split(' ').map(n => n[0]).join('') || 'AI'}
                </AvatarFallback>
              </Avatar>
            </div>

            {/* Persona Name */}
            <h2 className="text-2xl font-bold text-foreground mb-2">
              {persona?.name || 'AI Coach'}
            </h2>

            {/* Status */}
            <div className="flex items-center gap-2 mb-6">
              {isAIThinking && !isAISpeaking && (
                <div className="flex items-center gap-2 text-primary">
                  <div className="flex gap-1">
                    <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '0ms' }} />
                    <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '150ms' }} />
                    <span className="w-2 h-2 bg-primary rounded-full animate-bounce" style={{ animationDelay: '300ms' }} />
                  </div>
                  <span className="text-sm font-medium">Thinking...</span>
                </div>
              )}
              {isAISpeaking && (
                <div className="flex items-center gap-2 text-primary">
                  <div className="flex items-end gap-0.5 h-5">
                    {[1, 2, 3, 4, 3].map((height, i) => (
                      <div
                        key={i}
                        className="w-1 bg-primary rounded-full animate-pulse"
                        style={{
                          height: `${height * 4}px`,
                          animationDelay: `${i * 100}ms`,
                        }}
                      />
                    ))}
                  </div>
                  <span className="text-sm font-medium">Speaking...</span>
                </div>
              )}
              {!isAIThinking && !isAISpeaking && (
                <div className="flex items-center gap-2 text-muted-foreground">
                  <Mic className="w-4 h-4" />
                  <span className="text-sm">Listening...</span>
                </div>
              )}
            </div>

            {/* Duration */}
            <Badge variant="outline" className="text-lg font-mono gap-2">
              <Clock className="w-4 h-4" />
              {formatDuration(callDuration)}
            </Badge>
          </div>

          {/* Call Controls */}
          <div className="p-6 bg-surface border-t border-border">
            <div className="flex items-center justify-center gap-4">
              {/* Mute Button */}
              <Button
                variant={isMuted ? 'destructive' : 'outline'}
                size="icon-lg"
                onClick={toggleMute}
                className="rounded-full"
              >
                {isMuted ? (
                  <MicOff className="w-6 h-6" />
                ) : (
                  <Mic className="w-6 h-6" />
                )}
              </Button>

              {/* End Call Button */}
              <Button
                variant="destructive"
                size="lg"
                onClick={handleEndCall}
                className="gap-2 px-8"
              >
                <PhoneOff className="w-5 h-5" />
                End Call
              </Button>
            </div>

            {isMuted && (
              <p className="text-center text-sm text-muted-foreground mt-3">
                Your microphone is muted
              </p>
            )}
          </div>
        </div>
      )}

      {/* Connection Error */}
      {connectionError && (
        <div className="p-4 bg-destructive/10 border-t border-destructive/30">
          <div className="flex items-center gap-2 text-destructive">
            <AlertTriangle className="w-5 h-5" />
            <span className="font-medium">Connection Error</span>
          </div>
          <p className="text-sm text-destructive/80 mt-1">{connectionError}</p>
        </div>
      )}
    </div>
  )
}
