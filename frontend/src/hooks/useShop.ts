'use client'

import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { authFetch } from '@/lib/api/authFetch'
import { useGamificationStore } from '@/store/gamificationStore'

export interface PowerUpItem {
  id: string
  name: string
  description: string
  category: 'protection' | 'training' | 'boost' | 'social' | 'cosmetic'
  xp_cost: number
  max_holdable: number
  is_permanent: boolean
  requires_streak: number
  icon_emoji: string
  badge_label: string | null
  badge_color: string | null
  owned: number
  can_afford: boolean
  is_maxed: boolean
  is_locked: boolean
  sort_order: number
}

export interface ActiveEffect {
  powerup_id: string
  effect_type: string
  effect_value: Record<string, unknown>
  expires_at: string
  seconds_remaining: number
}

export interface ShopData {
  xp: number
  streak: number
  items: PowerUpItem[]
  active_effects: ActiveEffect[]
}

export type ShopFilter = 'all' | 'protection' | 'training' | 'boost' | 'social' | 'cosmetic'

export interface PurchaseSuccess {
  success: boolean
  new_xp: number
  new_inventory_count: number
  item: { id: string; name: string; icon_emoji: string }
}

export interface UseSuccess {
  success: boolean
  effect: { type: string; expires_at?: string; data?: Record<string, unknown>; seconds_remaining?: number }
  new_inventory_count: number
}

export function useShop() {
  const queryClient = useQueryClient()
  const { refresh: refreshGamification } = useGamificationStore()

  const { data, isLoading, isError, error, refetch } = useQuery<ShopData>({
    queryKey: ['shop', 'catalog'],
    queryFn: async () => {
      const r = await authFetch<ShopData>('/api/shop/catalog')
      if (r.error) throw new Error(r.error)
      return r.data!
    },
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  })

  const purchase = useMutation<PurchaseSuccess, { error: string; message?: string }, string, { prev: ShopData | undefined }>({
    mutationFn: async (powerup_id: string) => {
      const r = await authFetch<PurchaseSuccess>('/api/shop/purchase', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ powerup_id }),
      })
      if (r.error) {
        // Try to parse structured backend error
        let parsed: { error?: string; message?: string } = {}
        try { parsed = JSON.parse(r.error) } catch { parsed = { message: r.error } }
        throw parsed
      }
      return r.data!
    },

    // Optimistic update
    onMutate: async (powerup_id) => {
      await queryClient.cancelQueries({ queryKey: ['shop', 'catalog'] })
      const prev = queryClient.getQueryData<ShopData>(['shop', 'catalog'])
      queryClient.setQueryData<ShopData>(['shop', 'catalog'], (old) => {
        if (!old) return old
        const item = old.items.find((i) => i.id === powerup_id)
        if (!item) return old
        const newXp = old.xp - item.xp_cost
        return {
          ...old,
          xp: newXp,
          items: old.items.map((i) =>
            i.id === powerup_id
              ? { ...i, owned: i.owned + 1, is_maxed: i.owned + 1 >= i.max_holdable, can_afford: newXp >= i.xp_cost }
              : { ...i, can_afford: newXp >= i.xp_cost }
          ),
        }
      })
      return { prev }
    },

    onError: (_err, _vars, ctx) => {
      if (ctx?.prev) queryClient.setQueryData(['shop', 'catalog'], ctx.prev)
    },

    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['shop', 'catalog'] })
      // Refresh global gamification (updates XP in sidebar/header)
      refreshGamification().catch(() => {})
    },
  })

  const useItem = useMutation<UseSuccess, { message?: string }, { powerup_id: string; context?: Record<string, unknown> }>({
    mutationFn: async (payload) => {
      const r = await authFetch<UseSuccess>('/api/shop/use', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      })
      if (r.error) throw { message: r.error }
      return r.data!
    },
    onSettled: () => {
      queryClient.invalidateQueries({ queryKey: ['shop', 'catalog'] })
    },
  })

  return { data, isLoading, isError, error, refetch, purchase, useItem }
}
