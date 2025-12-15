'use client'

/**
 * PersonaSelector Component
 *
 * A drawer that slides out showing available AI personas to practice with
 */

import { useState, useEffect, useRef } from 'react'
import { Persona } from '@/types'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import {
  X,
  Bot,
  Loader2,
  ChevronRight,
  Phone,
} from 'lucide-react'
import { getPersonas } from '@/features/personas/api'
import { cn } from '@/lib/utils'

interface PersonaSelectorProps {
  isOpen: boolean
  leadName: string
  token: string
  onClose: () => void
  onSelectPersona: (persona: Persona) => void
}

// DISC type styling
const discStyles: Record<string, { bg: string; text: string; label: string }> = {
  D: { bg: 'bg-red-500', text: 'text-white', label: 'Dominant' },
  I: { bg: 'bg-amber-500', text: 'text-white', label: 'Influential' },
  S: { bg: 'bg-green-500', text: 'text-white', label: 'Steady' },
  C: { bg: 'bg-blue-500', text: 'text-white', label: 'Conscientious' },
}

export function PersonaSelector({
  isOpen,
  leadName,
  token,
  onClose,
  onSelectPersona,
}: PersonaSelectorProps) {
  const [personas, setPersonas] = useState<Persona[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [selectedId, setSelectedId] = useState<string | null>(null)

  // Lock body scroll when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = 'hidden'
    } else {
      document.body.style.overflow = ''
    }
    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen])

  // Fetch personas when drawer opens
  useEffect(() => {
    if (!isOpen || !token) return

    const fetchPersonas = async () => {
      setLoading(true)
      setError(null)
      try {
        const data = await getPersonas({ token })
        setPersonas(data)
      } catch (err) {
        setError('Failed to load personas')
        console.error('Error fetching personas:', err)
      } finally {
        setLoading(false)
      }
    }

    fetchPersonas()
  }, [isOpen, token])

  const handleSelect = (persona: Persona) => {
    setSelectedId(persona.id)
    onSelectPersona(persona)
  }

  if (!isOpen) return null

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 z-[60]"
        onClick={onClose}
      />

      {/* Drawer */}
      <div
        className={cn(
          'fixed top-0 left-0 h-full w-80 bg-background border-r border-border shadow-elevated z-[70]',
          'transform transition-transform duration-300 ease-out',
          'flex flex-col',
          isOpen ? 'translate-x-0' : '-translate-x-full'
        )}
      >
        {/* Header */}
        <div className="flex-shrink-0 flex items-center justify-between p-4 border-b border-border bg-surface">
          <div>
            <h2 className="font-bold text-lg text-foreground">Select Persona</h2>
            <p className="text-sm text-muted-foreground">
              Practice call with {leadName}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Content - scrollable */}
        <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain p-4 space-y-3">
          {/* Loading */}
          {loading && (
            <div className="flex flex-col items-center justify-center py-12">
              <Loader2 className="w-8 h-8 text-primary animate-spin mb-3" />
              <p className="text-sm text-muted-foreground">Loading personas...</p>
            </div>
          )}

          {/* Error */}
          {error && !loading && (
            <div className="text-center py-12">
              <p className="text-destructive">{error}</p>
              <Button
                variant="outline"
                size="sm"
                className="mt-3"
                onClick={() => {
                  setLoading(true)
                  getPersonas({ token })
                    .then(setPersonas)
                    .catch(() => setError('Failed to load personas'))
                    .finally(() => setLoading(false))
                }}
              >
                Retry
              </Button>
            </div>
          )}

          {/* Personas List */}
          {!loading && !error && personas.length === 0 && (
            <div className="text-center py-12">
              <Bot className="w-12 h-12 text-muted-foreground mx-auto mb-3" />
              <p className="text-muted-foreground">No personas available</p>
            </div>
          )}

          {!loading && !error && personas.map((persona) => {
            const discInfo = discStyles[persona.disc_type]

            return (
              <Card
                key={persona.id}
                className={cn(
                  'cursor-pointer transition-all hover:shadow-md hover:border-primary/50',
                  selectedId === persona.id && 'border-primary bg-primary/5'
                )}
                onClick={() => handleSelect(persona)}
              >
                <CardContent className="p-3">
                  <div className="flex items-center gap-3">
                    {/* Avatar */}
                    <Avatar className={cn('w-12 h-12', discInfo?.bg || 'bg-gradient-primary')}>
                      <AvatarFallback className={cn('font-bold', discInfo?.text || 'text-white')}>
                        {persona.name.split(' ').map(n => n[0]).join('').slice(0, 2)}
                      </AvatarFallback>
                    </Avatar>

                    {/* Info */}
                    <div className="flex-1 min-w-0">
                      <p className="font-semibold text-foreground truncate">
                        {persona.name}
                      </p>
                      <p className="text-xs text-muted-foreground truncate">
                        {persona.industry}
                      </p>
                      <div className="flex items-center gap-2 mt-1">
                        {discInfo && (
                          <Badge
                            variant="outline"
                            size="sm"
                            className={cn(
                              'text-xs',
                              discInfo.bg,
                              discInfo.text,
                              'border-transparent'
                            )}
                          >
                            {persona.disc_type}
                          </Badge>
                        )}
                        {persona.tone && (
                          <span className="text-xs text-muted-foreground">
                            {persona.tone}
                          </span>
                        )}
                      </div>
                    </div>

                    {/* Arrow */}
                    <ChevronRight className="w-5 h-5 text-muted-foreground" />
                  </div>

                  {/* Background snippet */}
                  {persona.background && (
                    <p className="text-xs text-muted-foreground mt-2 line-clamp-2">
                      {persona.background}
                    </p>
                  )}
                </CardContent>
              </Card>
            )
          })}
        </div>

        {/* Footer */}
        <div className="flex-shrink-0 p-4 border-t border-border bg-surface">
          <p className="text-xs text-muted-foreground text-center">
            Select a persona to start your practice call
          </p>
        </div>
      </div>
    </>
  )
}
