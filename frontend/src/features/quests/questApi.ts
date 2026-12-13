import { apiRequest } from '../../shared/api/client'
import type { Achievement } from '../achievements/achievementApi'
import type { Progress } from '../progress/progressApi'

export type Repeat = 'daily' | 'weekly'
export type Difficulty = 'easy' | 'medium' | 'hard'

export type QuestFields = {
  title: string
  description: string | null
  due_at: string | null
  difficulty: Difficulty
  repeat?: Repeat | null
  milestone?: boolean
}

export type Quest = QuestFields & { id: number; completed_at: string | null; questline_id: number | null; position: number | null }

function request(token: string, path = '', options?: RequestInit) {
  return apiRequest('/api/quests' + path, options, token)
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

type QuestCompletion = {
  quest: Quest
  progress: Progress
  leveled_up: boolean
  next_quest: Quest | null
  xp_awarded: number
  unlocked_achievements: Achievement[]
}

export async function completeQuest(token: string, id: number): Promise<QuestCompletion> {
  return (await request(token, `/${id}/complete`, { method: 'POST' })).json()
}
