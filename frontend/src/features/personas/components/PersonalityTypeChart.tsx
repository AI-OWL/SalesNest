/**
 * Personality Type Chart Component
 * 
 * Visual chart showing distribution of 16 personality types
 */

import { Persona } from '@/types'
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card'
import { Badge } from '@/components/ui/badge'
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell, PieChart, Pie, Legend } from 'recharts'

interface PersonalityTypeChartProps {
  personas: Persona[]
}

// Color palette for personality types
const PERSONALITY_COLORS = {
  // Analysts (NT) — indigo tones
  'INTJ': '#4F46E5', // Indigo
  'INTP': '#4338CA', // Indigo darker
  'ENTJ': '#6366F1', // Indigo lighter
  'ENTP': '#818CF8', // Indigo lightest

  // Diplomats (NF) — green tones (keep as-is)
  'INFJ': '#10B981', // Green
  'INFP': '#059669', // Green darker
  'ENFJ': '#14B8A6', // Teal
  'ENFP': '#06B6D4', // Cyan

  // Sentinels (SJ) — warm tones (keep as-is)
  'ISTJ': '#F59E0B', // Amber
  'ISFJ': '#F97316', // Orange
  'ESTJ': '#EF4444', // Red
  'ESFJ': '#F472B6', // Pink

  // Explorers (SP) — rose tones
  'ISTP': '#64748B', // Slate
  'ISFP': '#F43F5E', // Rose
  'ESTP': '#E11D48', // Rose darker
  'ESFP': '#FB7185', // Rose lighter
}

const PERSONALITY_NAMES = {
  'INTJ': 'Architect',
  'INTP': 'Logician',
  'ENTJ': 'Commander',
  'ENTP': 'Debater',
  'INFJ': 'Advocate',
  'INFP': 'Mediator',
  'ENFJ': 'Protagonist',
  'ENFP': 'Campaigner',
  'ISTJ': 'Logistician',
  'ISFP': 'Adventurer',
  'ESTP': 'Entrepreneur',
  'ESFP': 'Entertainer',
  'ISFJ': 'Defender',
  'ESTJ': 'Executive',
  'ESFJ': 'Consul',
  'ISTP': 'Virtuoso',
} as const

export function PersonalityTypeChart({ personas }: PersonalityTypeChartProps) {
  // Count personas by personality type (base type, ignoring -A/-T modifier)
  const typeCounts = personas.reduce((acc, persona) => {
    if (!persona.personality_type_16) return acc
    
    // Extract base type (e.g., "ENTJ-A" -> "ENTJ")
    const baseType = persona.personality_type_16.split('-')[0]
    acc[baseType] = (acc[baseType] || 0) + 1
    return acc
  }, {} as Record<string, number>)

  // Convert to chart data
  const chartData = Object.entries(typeCounts)
    .map(([type, count]) => ({
      type,
      name: PERSONALITY_NAMES[type as keyof typeof PERSONALITY_NAMES] || type,
      count,
      color: PERSONALITY_COLORS[type as keyof typeof PERSONALITY_COLORS] || '#94A3B8',
    }))
    .sort((a, b) => b.count - a.count) // Sort by count descending

  // Group by category for pie chart
  const categoryCounts = personas.reduce((acc, persona) => {
    if (!persona.personality_type_16) {
      acc['Unknown'] = (acc['Unknown'] || 0) + 1
      return acc
    }
    
    const baseType = persona.personality_type_16.split('-')[0]
    let category = 'Unknown'
    
    // Analysts (NT)
    if (['INTJ', 'INTP', 'ENTJ', 'ENTP'].includes(baseType)) {
      category = 'Analyst'
    }
    // Diplomats (NF)
    else if (['INFJ', 'INFP', 'ENFJ', 'ENFP'].includes(baseType)) {
      category = 'Diplomat'
    }
    // Sentinels (SJ)
    else if (['ISTJ', 'ISFJ', 'ESTJ', 'ESFJ'].includes(baseType)) {
      category = 'Sentinel'
    }
    // Explorers (SP)
    else if (['ISTP', 'ISFP', 'ESTP', 'ESFP'].includes(baseType)) {
      category = 'Explorer'
    }
    
    acc[category] = (acc[category] || 0) + 1
    return acc
  }, {} as Record<string, number>)

  const pieData = Object.entries(categoryCounts).map(([name, value]) => ({
    name,
    value,
  }))

  const categoryColors = {
    'Analyst': '#6366F1',
    'Diplomat': '#10B981',
    'Sentinel': '#F59E0B',
    'Explorer': '#F43F5E',
    'Unknown': '#94A3B8',
  }

  if (chartData.length === 0) {
    return (
      <Card>
        <CardHeader>
          <CardTitle>Personality Type Distribution</CardTitle>
          <CardDescription>No personality data available</CardDescription>
        </CardHeader>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      {/* Bar Chart - Individual Types */}
      <Card>
        <CardHeader>
          <CardTitle>Personality Types Distribution</CardTitle>
          <CardDescription>Count of personas by 16 personality type</CardDescription>
        </CardHeader>
        <CardContent>
          <ResponsiveContainer width="100%" height={400}>
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
              <CartesianGrid strokeDasharray="3 3" />
              <XAxis 
                dataKey="type" 
                angle={-45}
                textAnchor="end"
                height={100}
                tick={{ fontSize: 12 }}
              />
              <YAxis />
              <Tooltip 
                formatter={(value: number, name: string, props: any) => [
                  `${value} persona${value !== 1 ? 's' : ''}`,
                  props.payload.name
                ]}
              />
              <Bar dataKey="count" radius={[8, 8, 0, 0]}>
                {chartData.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </CardContent>
      </Card>

      {/* Pie Chart - Categories */}
      {pieData.length > 0 && (
        <Card>
          <CardHeader>
            <CardTitle>Personality Categories</CardTitle>
            <CardDescription>Distribution by personality category</CardDescription>
          </CardHeader>
          <CardContent>
            <ResponsiveContainer width="100%" height={300}>
              <PieChart>
                <Pie
                  data={pieData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(0)}%`}
                  outerRadius={100}
                  fill="hsl(var(--primary))"
                  dataKey="value"
                >
                  {pieData.map((entry, index) => (
                    <Cell 
                      key={`cell-${index}`} 
                      fill={categoryColors[entry.name as keyof typeof categoryColors] || '#94A3B8'} 
                    />
                  ))}
                </Pie>
                <Tooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </CardContent>
        </Card>
      )}

      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {Object.entries(categoryCounts).map(([category, count]) => (
          <Card key={category}>
            <CardContent className="pt-6">
              <div className="text-2xl font-bold">{count}</div>
              <p className="text-xs text-muted-foreground mt-1">{category}</p>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  )
}

