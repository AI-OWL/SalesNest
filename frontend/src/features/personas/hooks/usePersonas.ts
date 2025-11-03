/**
 * Personas React Hooks
 */
import { useState, useEffect } from 'react'
import { Persona } from '@/types'
import { getPersonas } from '../api'

export function usePersonas() {
  const [personas, setPersonas] = useState<Persona[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    async function fetchPersonas() {
      try {
        setLoading(true)
        const data = await getPersonas()
        setPersonas(data)
      } catch (err) {
        setError(err as Error)
      } finally {
        setLoading(false)
      }
    }

    fetchPersonas()
  }, [])

  return { personas, loading, error }
}
