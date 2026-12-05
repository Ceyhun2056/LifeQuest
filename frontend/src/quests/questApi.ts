import type { Progress } from '../dashboard/progressApi'

export type Difficulty = 'easy' | 'medium' | 'hard'

export type QuestFields = {
  title: string
  description: string | null
  due_at: string | null
  difficulty: Difficulty
}

export type Quest = QuestFields & { id: number; completed_at: string | null; questline_id: number | null; position: number | null }

export class QuestApiError extends Error {
  constructor(public readonly status: number) {
    super('Quest request failed.')
  }
}

async function request(token: string, path = '', options?: RequestInit) {
  const response = await fetch(`/api/quests${path}`, {
    ...options,
    cache: 'no-store',
    headers: { Authorization: `Bearer ${token}`, ...options?.headers },
  })
  if (!response.ok) throw new QuestApiError(response.status)
  return response
}

export async function listQuests(token: string, signal: AbortSignal): Promise<Quest[]> {
  const quests: Quest[] = []
  const pageSize = 100
  for (let offset = 0; ; offset += pageSize) {
    const response = await request(token, `?limit=${pageSize}&offset=${offset}`, { signal })
    const page: Quest[] = await response.json()
    quests.push(...page)
    if (page.length < pageSize) return quests
  }
}

export async function getQuest(token: string, id: string, signal: AbortSignal): Promise<Quest> {
  return (await request(token, `/${id}`, { signal })).json()
}

export async function saveQuest(token: string, fields: QuestFields | Partial<QuestFields>, id?: number): Promise<void> {
  await request(token, id === undefined ? '' : `/${id}`, {
    method: id === undefined ? 'POST' : 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(fields),
  })
}

export async function deleteQuest(token: string, id: number): Promise<void> {
  await request(token, `/${id}`, { method: 'DELETE' })
}

export async function completeQuest(token: string, id: number): Promise<{ quest: Quest; progress: Progress }> {
  return (await request(token, `/${id}/complete`, { method: 'POST' })).json()
}
