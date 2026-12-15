import { apiRequest } from '../../shared/api/client'
import type { QuestFields } from '../quests/questApi'

export type QuestlineTemplate = { id: string; title: string; goal: string; quests: QuestFields[] }

export async function getQuestlineTemplates(token: string, signal: AbortSignal): Promise<QuestlineTemplate[]> {
  return (await apiRequest('/api/questline-templates', { signal }, token)).json()
}
