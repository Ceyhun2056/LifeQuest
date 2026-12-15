import { apiRequest } from '../../shared/api/client'

export type Progress = { total_xp: number; level: number; next_level_xp: number }

export async function getProgress(token: string, signal: AbortSignal): Promise<Progress> {
  return (await apiRequest('/api/progress', { signal }, token)).json()
}
