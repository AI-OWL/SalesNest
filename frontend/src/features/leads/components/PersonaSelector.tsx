'use client'

import { useState, useEffect } from 'react'
import { Persona } from '@/types'
import { Card, CardContent } from '@/components/ui/card'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Avatar, AvatarFallback } from '@/components/ui/avatar'
import { X, Bot, Loader2, ChevronRight } from 'lucide-react'
import { getPersonas } from '@/features/personas/api'
import { cn } from '@/lib/utils'

interface PersonaSelectorProps {
  isOpen: boolean
  leadName: string
  token: string
  onClose: () => void
  onSelectPersona: (persona: Persona, difficulty: Difficulty) => void
}

type Difficulty = 'Beginner' | 'Intermediate' | 'Professional'

const DIFFICULTIES: Difficulty[] = [
  'Beginner',
  'Intermediate',
  'Professional',
]

// DISC styling
const discStyles: Record<string, { bg: string; text: string }> = {
  D: { bg: 'bg-red-500', text: 'text-white' },
  I: { bg: 'bg-amber-500', text: 'text-white' },
  S: { bg: 'bg-green-500', text: 'text-white' },
  C: { bg: 'bg-blue-500', text: 'text-white' },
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
  const [selectedDifficulty, setSelectedDifficulty] =
    useState<Difficulty>('Beginner')

  // Lock scroll
  useEffect(() => {
    document.body.style.overflow = isOpen ? 'hidden' : ''
    return () => {
      document.body.style.overflow = ''
    }
  }, [isOpen])

  // Fetch personas
  useEffect(() => {
    if (!isOpen || !token) return
    setLoading(true)
    getPersonas({ token })
      .then(setPersonas)
      .finally(() => setLoading(false))
  }, [isOpen, token])

  if (!isOpen) return null

  return (
    <>
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/30 z-[60]"
        onClick={onClose}
      />

      {/* Drawer */}
      <div className="fixed top-0 left-0 h-full w-[380px] bg-white z-[70] shadow-xl flex flex-col">
        {/* Header */}
        <div className="p-4 border-b flex items-center justify-between">
          <div>
            <h2 className="text-lg font-bold">Start Practice Call</h2>
            <p className="text-sm text-muted-foreground">
              Practice with {leadName}
            </p>
          </div>
          <Button variant="ghost" size="icon" onClick={onClose}>
            <X className="w-5 h-5" />
          </Button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">

          {/* Difficulty */}
          <div>
            <h3 className="font-semibold mb-3">Select Difficulty</h3>
            <div className="grid grid-cols-3 gap-2">
              {DIFFICULTIES.map((level) => (
                <button
                  key={level}
                  onClick={() => setSelectedDifficulty(level)}
                  className={cn(
                    'py-2 rounded-lg border text-sm font-medium transition',
                    selectedDifficulty === level
                      ? 'border-rose-600 bg-rose-50 text-rose-700'
                      : 'border-neutral-200 hover:border-neutral-300'
                  )}
                >
                  {level}
                </button>
              ))}
            </div>
          </div>

          {/* Divider */}
          <div className="h-px bg-neutral-200" />

          {/* Personas */}
          <div>
            <h3 className="font-semibold mb-3">Select Persona</h3>

            {loading && (
              <div className="flex justify-center py-10">
                <Loader2 className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            )}

            {!loading &&
              personas.map((persona) => {
                const disc = discStyles[persona.disc_type]
                return (
                  <Card
                    key={persona.id}
                    onClick={() =>
                      onSelectPersona(persona, selectedDifficulty)
                    }
                    className="mb-3 cursor-pointer hover:border-rose-500 transition"
                  >
                    <CardContent className="p-3 flex items-center gap-3">
                      <Avatar
                        className={cn('w-10 h-10', disc?.bg)}
                      >
                        <AvatarFallback className={disc?.text}>
                          {persona.name[0]}
                        </AvatarFallback>
                      </Avatar>

                      <div className="flex-1 min-w-0">
                        <p className="font-semibold truncate">
                          {persona.name}
                        </p>
                        <p className="text-xs text-muted-foreground truncate">
                          {persona.industry}
                        </p>
                        <Badge
                          variant="outline"
                          className="mt-1 text-xs"
                        >
                          DISC {persona.disc_type}
                        </Badge>
                      </div>

                      <ChevronRight className="w-4 h-4 text-muted-foreground" />
                    </CardContent>
                  </Card>
                )
              })}
          </div>
        </div>
      </div>
    </>
  )
}
