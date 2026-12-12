import { apiRequest } from '../../shared/api/client'
import type { Quest } from '../quests/questApi'

export type WeeklyRecap = {
  quests_completed: number
  xp_earned: number
  questlines_advanced: number
  questlines_finished: number
}

type WeeklyPlan = { time_zone: string; quests: Quest[]; recap: WeeklyRecap }

export async function getWeeklyPlan(token: string, timeZone: string, signal: AbortSignal): Promise<WeeklyPlan> {
  const params = new URLSearchParams({ time_zone: timeZone })
  return (await apiRequest(`/api/planner?${params}`, { signal }, token)).json()
}
