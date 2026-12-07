import { useCallback } from 'react'
import scroll from '../assets/achievement-scroll.svg'
import sign from '../assets/achievement-sign.svg'
import crest from '../assets/achievement-crest.svg'
import badge from '../assets/pixel-icon-badge.svg'
import { QuestApiError } from '../quests/questApi'
import { useQuestRequest } from '../quests/useQuestRequest'
import './achievements.css'

type Achievement = { id: string; title: string; description: string; earned: boolean }

const badgeArt = new Map([
  ['first-quest', scroll],
  ['trailblazer', sign],
  ['questmaster', crest],
])

export function AchievementCards({ token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const load = useCallback(async (signal: AbortSignal): Promise<Achievement[]> => {
    const response = await fetch('/api/achievements', {
      signal,
      cache: 'no-store',
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!response.ok) throw new QuestApiError(response.status)
    return response.json()
  }, [token])

  const { data, error, retry } = useQuestRequest(load, onUnauthorized, 'Couldn’t load achievements.')
  if (error) return (
    <div className="quest-actions">
      <p className="quest-error" role="alert">{error}</p>
      <button type="button" className="button" onClick={retry}>Try again</button>
    </div>
  )
  if (!data) return <p role="status">Loading achievements…</p>
  if (!data.length) return <p>No achievements are available yet.</p>

  return (
    <ul className="achievement-grid" aria-label="Achievement milestones">
      {data.map(({ id, title, description, earned }) => (
        <li key={id} className="panel achievement-card" data-achievement={id}>
          <span className="achievement-icon"><img src={badgeArt.get(id) ?? badge} alt="" /></span>
          <h2>{title}</h2>
          <p>{description}</p>
          <span className={`achievement-status ${earned ? 'is-earned' : ''}`}>
            {earned ? 'Earned' : 'Locked'}
          </span>
        </li>
      ))}
    </ul>
  )
}
