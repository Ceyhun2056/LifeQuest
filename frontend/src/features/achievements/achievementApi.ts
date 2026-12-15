import { apiRequest } from '../../shared/api/client'

import type { Cosmetic } from '../settings/preferencesApi'

export type Achievement = {
  id: string
  title: string
  description: string
  earned: boolean
  current: number
  target: number
  cosmetic: Exclude<Cosmetic, 'none'> | null
}

export async function listAchievements(token: string, signal: AbortSignal): Promise<Achievement[]> {
  return (await apiRequest('/api/achievements', { signal }, token)).json()
}
