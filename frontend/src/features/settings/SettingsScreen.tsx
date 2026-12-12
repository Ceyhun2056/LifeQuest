import { useState } from 'react'
import { Link, useOutletContext } from 'react-router-dom'
import { ScreenTitle } from '../../shared/ui/ScreenTitle'
import { characters } from '../character/characters'
import type { Avatar } from '../character/avatar'
import daylight from '../../assets/scenes/willow-trail-daylight.webp'
import goldenHour from '../../assets/scenes/willow-trail-golden-hour.webp'
import moonlit from '../../assets/scenes/willow-trail-moonlit.svg'
import { useAccountPreferences } from './AccountPreferences'
import { cosmeticNames, type Preferences, type Theme } from './preferencesApi'
import type { AccountLayoutActions } from '../../shell/AppLayout'
import './settings.css'

const themes: { id: Theme; name: string; image: string }[] = [
  { id: 'classic', name: 'Classic', image: daylight },
  { id: 'golden-hour', name: 'Golden Hour', image: goldenHour },
  { id: 'moonlit', name: 'Moonlit Trail', image: moonlit },
]

export function SettingsScreen({ avatar }: { avatar: Avatar }) {
  const { preferences, save, ready, saving, error, retry } = useAccountPreferences()
  const { endSession, signingOut } = useOutletContext<AccountLayoutActions>()
  const [feedback, setFeedback] = useState('')
  const character = characters[avatar]

  async function change(changes: Partial<Preferences>) {
    setFeedback('')
    setFeedback(await save(changes) ? 'Settings saved.' : 'Couldn’t save settings. Try again.')
  }

  return (
    <>
      <ScreenTitle title="Settings" />
      <div className="settings-grid">
        <section className="panel settings-card" aria-label="Appearance and motion">
          {error ? <><p role="alert">{error}</p><button type="button" className="button" onClick={retry}>Try again</button></>
            : !ready && <p role="status">Loading settings…</p>}
          <fieldset disabled={!ready || saving}>
            <legend>Appearance</legend>
            <div className="theme-options">
              {themes.map(({ id, name, image }) => (
                <button className="theme-option" type="button" key={id} aria-pressed={preferences.theme === id}
                  onClick={() => change({ theme: id })}>
                  <img src={image} alt="" /><span>{name}</span>
                </button>
              ))}
            </div>
          </fieldset>
          <fieldset disabled={!ready || saving}>
            <legend>Motion</legend>
            <div className="quest-actions">
              <button className="button" type="button" aria-pressed={preferences.motion === 'system'}
                onClick={() => change({ motion: 'system' })}>Follow device</button>
              <button className="button" type="button" aria-pressed={preferences.motion === 'reduced'}
                onClick={() => change({ motion: 'reduced' })}>Reduce animations</button>
            </div>
          </fieldset>
          <p role="status">{feedback}</p>
        </section>
        <section className="panel settings-card settings-account" aria-labelledby="settings-account-title">
          <div className="settings-profile">
            <span className="avatar"><img src={character.portrait} alt="" /></span>
            <div><h2 id="settings-account-title">Your character</h2><p>{character.name}</p></div>
          </div>
          <Link to="/character" className="button button-primary">Change character</Link>
          <Link to="/achievements" className="button">Achievement rewards</Link>
          {preferences.cosmetic !== 'none' && <p>Equipped: {cosmeticNames[preferences.cosmetic]}</p>}
          <button type="button" className="button" disabled={signingOut} onClick={endSession}>
            {signingOut ? 'Signing out…' : 'Sign out'}
          </button>
        </section>
      </div>
    </>
  )
}
