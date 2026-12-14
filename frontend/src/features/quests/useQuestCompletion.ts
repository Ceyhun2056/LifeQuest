import { useRef, useState } from 'react'
import { ApiError } from '../../shared/api/client'
import { completeQuest } from './questApi'

export function useQuestCompletion(token: string, onUnauthorized: () => void, refreshQuests: () => void) {
  const inFlight = useRef(false)
  const [pendingId, setPendingId] = useState<number>()
  const [notice, setNotice] = useState('')
  const [error, setError] = useState('')

  async function complete(id: number) {
    if (inFlight.current) return
    inFlight.current = true
    setPendingId(id)
    setNotice('')
    setError('')
    try {
      const result = await completeQuest(token, id)
      setNotice(`${result.quest.title} completed. Earned ${result.xp_awarded} XP.`)
      // Reload both views so recurring quests and server-side changes appear together.
      refreshQuests()
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onUnauthorized()
      else setError('Couldn’t complete this quest. Try again.')
    } finally {
      inFlight.current = false
      setPendingId(undefined)
    }
  }

  return { complete, pendingId, notice, error }
}

export type QuestCompletionControls = Pick<ReturnType<typeof useQuestCompletion>, 'complete' | 'pendingId'>
