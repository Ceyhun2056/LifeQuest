import type { Quest } from '../quests/questApi'

type StepState = 'completed' | 'current' | 'upcoming'

export const stepLabels = { completed: 'Completed', current: 'Current quest', upcoming: 'Upcoming' }
// The same status rules drive both the trail markers and the step list.
export function getStepState(quest: Quest, next?: Quest): StepState {
  if (quest.completed_at) return 'completed'
  return quest.id === next?.id ? 'current' : 'upcoming'
}
