import { QuestApiError, type Difficulty } from '../quests/questApi'

export type DraftQuest = {
  title: string
  description: string
  difficulty: Difficulty
  due_date: string
}

export type QuestlineDraft = { title: string; goal: string; quests: DraftQuest[] }

export async function generateDraft(token: string, goal: string, targetDate: string, signal: AbortSignal): Promise<QuestlineDraft> {
  const response = await fetch('/api/ai/questline-drafts', {
    method: 'POST',
    signal,
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ goal, target_date: targetDate || null }),
  })
  if (!response.ok) throw new QuestApiError(response.status)
  return response.json()
}

export function sampleDraft(goal: string): QuestlineDraft {
  const due = new Date()
  due.setDate(due.getDate() + 1)
  const dueDate = [due.getFullYear(), String(due.getMonth() + 1).padStart(2, '0'), String(due.getDate()).padStart(2, '0')].join('-')
  return {
    title: 'Statistics study plan',
    goal: goal.trim() || 'Prepare for my statistics exam',
    quests: [
      { title: 'Review probability distributions', description: 'Summarize the key distributions and their assumptions.', difficulty: 'easy', due_date: dueDate },
      { title: 'Practice confidence intervals', description: 'Work through three practice problems.', difficulty: 'medium', due_date: dueDate },
      { title: 'Complete a timed mock exam', description: 'Review any questions you missed.', difficulty: 'hard', due_date: dueDate },
    ],
  }
}
