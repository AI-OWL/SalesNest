/**
 * Persona Cluster Filter Component
 * 
 * Displays personas grouped by persona cluster (Strategist, Explorer, Supporter, Doer)
 */

import { Persona } from '@/types'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs'
import { Brain, Rocket, Heart, Zap } from 'lucide-react'

interface PersonaClusterFilterProps {
  personas: Persona[]
  onSelectPersona?: (persona: Persona) => void
  selectedPersonaId?: string
}

const CLUSTER_CONFIG = {
  Strategist: {
    label: 'Strategist',
    description: 'Logic-driven, results-focused, authority-oriented',
    icon: Brain,
    color: 'bg-blue-500',
    textColor: 'text-blue-700',
    bgColor: 'bg-blue-50',
    borderColor: 'border-blue-200',
  },
  Explorer: {
    label: 'Explorer',
    description: 'Creative, vision-focused, flexible',
    icon: Rocket,
    color: 'bg-rose-500',
    textColor: 'text-rose-700',
    bgColor: 'bg-rose-50',
    borderColor: 'border-rose-200',
  },
  Supporter: {
    label: 'Supporter',
    description: 'Trust-building, community-oriented, values-driven',
    icon: Heart,
    color: 'bg-green-500',
    textColor: 'text-green-700',
    bgColor: 'bg-green-50',
    borderColor: 'border-green-200',
  },
  Doer: {
    label: 'Doer',
    description: 'Action-oriented, results-focused, practical',
    icon: Zap,
    color: 'bg-orange-500',
    textColor: 'text-orange-700',
    bgColor: 'bg-orange-50',
    borderColor: 'border-orange-200',
  },
} as const

type ClusterType = keyof typeof CLUSTER_CONFIG

export function PersonaClusterFilter({ personas, onSelectPersona, selectedPersonaId }: PersonaClusterFilterProps) {
  // Group personas by cluster
  const personasByCluster = personas.reduce((acc, persona) => {
    const cluster = persona.persona_cluster || 'Other'
    if (!acc[cluster]) {
      acc[cluster] = []
    }
    acc[cluster].push(persona)
    return acc
  }, {} as Record<string, Persona[]>)

  // Get predefined clusters (those with personas)
  const activeClusters = Object.keys(CLUSTER_CONFIG).filter(
    (cluster) => personasByCluster[cluster]?.length > 0
  ) as ClusterType[]

  // Get custom clusters (not in CLUSTER_CONFIG)
  const customClusters = Object.keys(personasByCluster).filter(
    (cluster) => cluster !== 'Other' && !(cluster in CLUSTER_CONFIG)
  )

  // Handle personas without cluster
  const otherPersonas = personasByCluster['Other'] || []

  return (
    <Tabs defaultValue={activeClusters[0] || 'all'} className="w-full">
      <TabsList className="grid w-full grid-cols-2 md:grid-cols-4 lg:grid-cols-6 gap-2">
        <TabsTrigger value="all" className="text-xs sm:text-sm">
          All ({personas.length})
        </TabsTrigger>
        {activeClusters.map((cluster) => {
          const config = CLUSTER_CONFIG[cluster]
          const Icon = config.icon
          const count = personasByCluster[cluster]?.length || 0
          return (
            <TabsTrigger key={cluster} value={cluster} className="text-xs sm:text-sm">
              <Icon className="w-4 h-4 mr-1" />
              {config.label} ({count})
            </TabsTrigger>
          )
        })}
        {customClusters.map((cluster) => {
          const count = personasByCluster[cluster]?.length || 0
          return (
            <TabsTrigger key={cluster} value={cluster} className="text-xs sm:text-sm">
              {cluster} ({count})
            </TabsTrigger>
          )
        })}
      </TabsList>

      {/* All Personas Tab */}
      <TabsContent value="all" className="mt-4">
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {personas.map((persona) => (
            <PersonaCard
              key={persona.id}
              persona={persona}
              onSelect={onSelectPersona}
              selected={selectedPersonaId === persona.id}
            />
          ))}
        </div>
      </TabsContent>

      {/* Predefined Cluster Tabs */}
      {activeClusters.map((cluster) => {
        const config = CLUSTER_CONFIG[cluster]
        const clusterPersonas = personasByCluster[cluster] || []
        const Icon = config.icon

        return (
          <TabsContent key={cluster} value={cluster} className="mt-4">
            <div className={`mb-4 p-4 rounded-lg ${config.bgColor} ${config.borderColor} border`}>
              <div className="flex items-center gap-2 mb-2">
                <Icon className={`w-5 h-5 ${config.textColor}`} />
                <h3 className={`font-semibold ${config.textColor}`}>{config.label}</h3>
              </div>
              <p className="text-sm text-muted-foreground">{config.description}</p>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {clusterPersonas.map((persona) => (
                <PersonaCard
                  key={persona.id}
                  persona={persona}
                  onSelect={onSelectPersona}
                  selected={selectedPersonaId === persona.id}
                />
              ))}
            </div>
          </TabsContent>
        )
      })}

      {/* Custom Cluster Tabs */}
      {customClusters.map((cluster) => {
        const clusterPersonas = personasByCluster[cluster] || []
        return (
          <TabsContent key={cluster} value={cluster} className="mt-4">
            <div className="mb-4 p-4 rounded-lg bg-muted border-border border">
              <h3 className="font-semibold text-foreground">{cluster}</h3>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
              {clusterPersonas.map((persona) => (
                <PersonaCard
                  key={persona.id}
                  persona={persona}
                  onSelect={onSelectPersona}
                  selected={selectedPersonaId === persona.id}
                />
              ))}
            </div>
          </TabsContent>
        )
      })}

      {/* Other personas (no cluster) */}
      {otherPersonas.length > 0 && (
        <TabsContent value="other" className="mt-4">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {otherPersonas.map((persona) => (
              <PersonaCard
                key={persona.id}
                persona={persona}
                onSelect={onSelectPersona}
                selected={selectedPersonaId === persona.id}
              />
            ))}
          </div>
        </TabsContent>
      )}
    </Tabs>
  )
}

function PersonaCard({
  persona,
  onSelect,
  selected,
}: {
  persona: Persona
  onSelect?: (persona: Persona) => void
  selected?: boolean
}) {
  const cluster = persona.persona_cluster
  const config = cluster && cluster in CLUSTER_CONFIG ? CLUSTER_CONFIG[cluster as ClusterType] : null

  return (
    <Card
      className={`cursor-pointer transition-all hover:shadow-lg ${
        selected ? 'ring-2 ring-primary' : ''
      }`}
      onClick={() => onSelect?.(persona)}
    >
      <CardHeader>
        <div className="flex items-start justify-between">
          <CardTitle className="text-lg">{persona.name}</CardTitle>
          <div className="flex gap-2">
            {persona.persona_cluster && (
              <Badge variant="outline" className={config?.textColor}>
                {persona.persona_cluster}
              </Badge>
            )}
            {persona.personality_type_16 && (
              <Badge variant="secondary">{persona.personality_type_16}</Badge>
            )}
          </div>
        </div>
        <CardDescription>{persona.industry}</CardDescription>
      </CardHeader>
      <CardContent>
        {persona.background && (
          <p className="text-sm text-muted-foreground line-clamp-2 mb-3">{persona.background}</p>
        )}
        {persona.big5_traits && (
          <div className="mt-3 pt-3 border-t">
            <p className="text-xs font-semibold text-muted-foreground mb-2">Big 5 Traits</p>
            <div className="space-y-1">
              {Object.entries(persona.big5_traits).map(([trait, score]) => (
                <div key={trait} className="flex items-center justify-between text-xs">
                  <span className="text-muted-foreground capitalize">{trait}</span>
                  <span className="font-medium">{Math.round(score)}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </CardContent>
    </Card>
  )
}

