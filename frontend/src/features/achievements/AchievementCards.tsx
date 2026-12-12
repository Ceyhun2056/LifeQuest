import { useCallback, useState } from 'react'
import scroll from '../../assets/achievements/achievement-scroll.svg'
import sign from '../../assets/achievements/achievement-sign.svg'
import crest from '../../assets/achievements/achievement-crest.svg'
import badge from '../../assets/icons/pixel-icon-badge.svg'
import { useApiRequest } from '../../shared/hooks/useApiRequest'
import { listAchievements } from './achievementApi'
import campfire from '../../assets/journal/campfire.svg'
import pennant from '../../assets/achievements/achievement-pennant.svg'
import compass from '../../assets/achievements/achievement-compass.svg'
import { useAccountPreferences } from '../settings/AccountPreferences'
import { cosmeticNames, type Cosmetic } from '../settings/preferencesApi'
import './achievements.css'

const badgeArt = new Map([
  ['first-quest', scroll],
  ['trailblazer', sign],
  ['questmaster', crest],
  ['campfire-keeper', campfire],
  ['trails-end', pennant],
  ['hard-road', crest],
  ['back-on-the-trail', compass],
])

export function AchievementCards({ token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const settings = useAccountPreferences()
  const [rewardError, setRewardError] = useState('')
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

  async function equip(cosmetic: Cosmetic) {
    setRewardError('')
    if (!await settings.save({ cosmetic })) setRewardError('Couldn’t update your reward. Try again.')
  }

  return (
    <>
      {settings.error && <div className="quest-actions"><p role="alert">{settings.error}</p>
        <button className="button" type="button" onClick={settings.retry}>Retry settings</button></div>}
      {rewardError && <p role="alert">{rewardError}</p>}
      <ul className="achievement-grid" aria-label="Achievement milestones">
        {data.map(({ id, title, description, earned, current, target, cosmetic }) => (
          <li key={id} className="panel achievement-card" data-achievement={id}>
            <span className="achievement-icon"><img src={badgeArt.get(id) ?? badge} alt="" /></span>
            <h2>{title}</h2>
            <p>{description}</p>
            <span className={`achievement-status ${earned ? 'is-earned' : ''}`}>
              {earned ? 'Earned' : 'Locked'}
            </span>
            <div className="badge-progress">
              <progress className="meter" aria-label={`${title} progress`} value={current} max={target} />
              <span>{current} / {target}</span>
            </div>
            {cosmetic && <div className="reward-info">
              <span>{cosmeticNames[cosmetic]}</span>
              {earned && (settings.preferences.cosmetic === cosmetic
                ? <button className="button" type="button" disabled={!settings.ready || settings.saving}
                  aria-label={`Unequip ${cosmeticNames[cosmetic]}`} onClick={() => equip('none')}>Unequip</button>
                : <button className="button button-primary" type="button" disabled={!settings.ready || settings.saving}
                  aria-label={`Equip ${cosmeticNames[cosmetic]}`} onClick={() => equip(cosmetic)}>Equip</button>)}
            </div>}
          </li>
        ))}
      </ul>
    </>
  )
}
