/**
 * Persona Card Component
 */
import { Persona } from '@/types'

interface PersonaCardProps {
  persona: Persona
  onSelect?: (persona: Persona) => void
}

export function PersonaCard({ persona, onSelect }: PersonaCardProps) {
  return (
    <div
      className="border rounded-lg p-4 hover:shadow-lg transition-shadow cursor-pointer"
      onClick={() => onSelect?.(persona)}
    >
      <div className="flex justify-between items-start mb-2">
        <h3 className="text-lg font-semibold">{persona.name}</h3>
        <span className="px-2 py-1 text-xs bg-blue-100 text-blue-800 rounded">
          {persona.disc_type}
        </span>
      </div>
      <p className="text-sm text-muted-foreground mb-2">{persona.industry}</p>
      {persona.background && (
        <p className="text-sm text-muted-foreground line-clamp-2">{persona.background}</p>
      )}
    </div>
  )
}
