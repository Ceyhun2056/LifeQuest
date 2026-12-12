import { apiRequest } from '../../shared/api/client'
import type { DraftQuest } from '../drafts/draftApi'

export async function generateSuggestions(token: string, questlineId: number, signal: AbortSignal): Promise<{ quests: DraftQuest[] }> {
  const response = await apiRequest('/api/ai/quest-recommendations', {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ questline_id: questlineId }),
  }, token)
  return response.json()
}
