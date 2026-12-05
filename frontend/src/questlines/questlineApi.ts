import { QuestApiError, type Quest, type QuestFields } from '../quests/questApi'

export type QuestlineFields = { title: string; goal: string | null }
export type Questline = QuestlineFields & { id: number; total_quests: number; completed_quests: number }
export type QuestlineDetail = Questline & { quests: Quest[] }

async function request(token: string, path = '', options?: RequestInit) {
  const response = await fetch('/api/questlines' + path, {
    ...options,
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}`, ...options?.headers },
  })
  if (!response.ok) throw new QuestApiError(response.status)
  return response
}

export async function listQuestlines(token: string, signal: AbortSignal): Promise<Questline[]> {
  const questlines: Questline[] = []
  const pageSize = 100
  for (let offset = 0; ; offset += pageSize) {
    const response = await request(token, `?limit=${pageSize}&offset=${offset}`, { signal })
    const page: Questline[] = await response.json()
    questlines.push(...page)
    if (page.length < pageSize) return questlines
  }
}

export async function getQuestline(token: string, id: string, signal: AbortSignal): Promise<QuestlineDetail> {
  return (await request(token, `/${id}`, { signal })).json()
}

export async function createQuestline(token: string, fields: QuestlineFields, questIds: number[], quests?: QuestFields[]): Promise<QuestlineDetail> {
  const response = await request(token, '', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ ...fields, quest_ids: questIds, quests }),
  })
  return response.json()
}
