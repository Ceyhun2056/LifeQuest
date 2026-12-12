import { useCallback } from 'react'
import scroll from '../../assets/achievements/achievement-scroll.svg'
import sign from '../../assets/achievements/achievement-sign.svg'
import crest from '../../assets/achievements/achievement-crest.svg'
import badge from '../../assets/icons/pixel-icon-badge.svg'
import { useApiRequest } from '../../shared/hooks/useApiRequest'
import { listAchievements } from './achievementApi'
import './achievements.css'

const badgeArt = new Map([
  ['first-quest', scroll],
  ['trailblazer', sign],
  ['questmaster', crest],
])

export function AchievementCards({ token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const load = useCallback((signal: AbortSignal) => listAchievements(token, signal), [token])

  const { data, error, retry } = useApiRequest(load, onUnauthorized, 'Couldn’t load achievements.')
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
