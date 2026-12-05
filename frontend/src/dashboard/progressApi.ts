import { QuestApiError } from '../quests/questApi'

export type Progress = { total_xp: number; level: number; next_level_xp: number }

export async function getProgress(token: string, signal: AbortSignal): Promise<Progress> {
  const response = await fetch('/api/progress', {
    signal,
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}` },
  })
  if (!response.ok) throw new QuestApiError(response.status)
  return response.json()
}
