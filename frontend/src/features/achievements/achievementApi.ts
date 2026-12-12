import { apiRequest } from '../../shared/api/client'

type Achievement = { id: string; title: string; description: string; earned: boolean }

export async function listAchievements(token: string, signal: AbortSignal): Promise<Achievement[]> {
  return (await apiRequest('/api/achievements', { signal }, token)).json()
}
