/**
 * Global TypeScript Types
 */

// Persona Types
export interface Persona {
  id: string
  name: string
  industry: string
  disc_type: 'D' | 'I' | 'S' | 'C'
  gender?: 'male' | 'female' | 'non-binary'
  age_range?: string
  tone?: string
  objection_patterns: string[]
  background?: string
  created_at: string
  updated_at: string
}

export interface CreatePersonaInput {
  name: string
  industry: string
  disc_type: 'D' | 'I' | 'S' | 'C'
  gender?: 'male' | 'female' | 'non-binary'
  age_range?: string
  tone?: string
  objection_patterns?: string[]
  background?: string
}

// Training Session Types
export interface TrainingSession {
  id: string
  user_id: string
  persona_id: string
  session_type: 'voice' | 'text'
  transcript: TranscriptEntry[]
  scores?: SessionScores
  duration_seconds?: number
  status: 'in_progress' | 'completed' | 'abandoned'
  started_at: string
  completed_at?: string
}

export interface TranscriptEntry {
  speaker: 'user' | 'ai'
  message: string
  timestamp: string
}

export interface SessionScores {
  tonality: number
  pacing: number
  objection_handling: number
  talk_listen_ratio: number
  overall: number
}

export interface CreateTrainingSessionInput {
  user_id: string
  persona_id: string
  session_type: 'voice' | 'text'
}

// User Types
export interface User {
  id: string
  email: string
  full_name: string
  organization_id: string
  role: 'rep' | 'manager' | 'admin'
  created_at: string
  updated_at: string
}
