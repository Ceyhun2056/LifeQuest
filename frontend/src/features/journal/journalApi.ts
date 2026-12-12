import { apiRequest } from '../../shared/api/client'

export type JournalDay = { date: string; xp: number }
type JournalPage = {
  completed_count: number
  current_streak: number
  week: JournalDay[]
  entries: { id: number; title: string; completed_at: string; xp: number }[]
  has_more: boolean
}

export async function loadJournal(token: string, before: number | undefined, signal: AbortSignal): Promise<JournalPage> {
  // An empty cursor loads the newest page. Later pages use the last visible completion ID.
  const path = before === undefined ? '/api/journal' : `/api/journal?before=${before}`
  return (await apiRequest(path, { signal }, token)).json()
}
