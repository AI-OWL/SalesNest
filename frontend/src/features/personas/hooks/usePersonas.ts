/**
 * Personas React Hooks
 */
import { useState, useEffect } from 'react'
import { Persona } from '@/types'
import { getPersonas } from '../api'

interface UsePersonasOptions {
  token?: string
}

export function usePersonas(options: UsePersonasOptions = {}) {
  const { token } = options
  const [personas, setPersonas] = useState<Persona[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<Error | null>(null)

  useEffect(() => {
    async function fetchPersonas() {
      if (!token) {
        setLoading(false)
        return
      }
      try {
        setLoading(true)
        const data = await getPersonas({ token })
        setPersonas(data)
      } catch (err) {
        setError(err as Error)
      } finally {
        setLoading(false)
      }
    }

    fetchPersonas()
  }, [token])

  return { personas, loading, error }
}
