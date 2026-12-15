import { ApiError } from '../../shared/api/client'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { updateAvatar, type AccountSession } from '../auth/accountApi'
import type { Avatar } from './avatar'
import { characters } from './characters'
import './character.css'

type Props = {
  session: AccountSession
  onSave: (avatar: Avatar) => void
  onUnauthorized: () => void
}

export function CharacterScreen({ session, onSave, onUnauthorized }: Props) {
  const [selected, setSelected] = useState(session.account.avatar)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const navigate = useNavigate()
  const character = characters[selected]

  async function save() {
    setSaving(true)
    setError('')
    try {
      const account = await updateAvatar(session.token, selected)
      onSave(account.avatar)
      navigate('/')
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onUnauthorized()
      else setError('Couldn’t save your character. Try again.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="character-page">
      <header className="character-header">
        <Link className="brand" to="/">LifeQuest</Link>
        <Link className="button" to="/">Back to dashboard</Link>
      </header>
      <main className="character-content">
        <h1>Choose your character</h1>
        <p>Pick the look you want to bring on your quests. You can change it later.</p>
        <div className="character-grid">
          <fieldset className="panel character-roster" aria-labelledby="roster-heading" disabled={saving}>
            <h2 id="roster-heading">Starter characters</h2>
            <div className="character-options">
              {(Object.keys(characters) as Avatar[]).map((id) => (
                <label key={id} className="character-option">
                  <input className="sr-only" type="radio" name="avatar" value={id}
                    checked={selected === id} onChange={() => setSelected(id)} />
                  <img src={characters[id].portrait} alt="" />
                  <span><strong>{characters[id].name}</strong>{selected === id && <small>Selected</small>}</span>
                  <span className="character-description">{characters[id].description}</span>
                </label>
              ))}
            </div>
          </fieldset>
          <section className="panel character-preview">
            <h2>Willow Trail preview</h2>
            <img className="character-scene" src={character.scene} alt={`${character.name} on Willow Trail`} />
            <div className="character-preview-footer">
              <div><h3>{character.name}</h3><p>{character.description}</p></div>
              <button type="button" className="button button-primary" disabled={saving} onClick={save}>
                {saving ? 'Saving…' : `Choose ${character.name}`}
              </button>
            </div>
            {error && <p className="auth-feedback auth-error" role="alert">{error}</p>}
          </section>
        </div>
        <section className="panel character-actual">
          <h2>Actual-size preview</h2>
          <div className="account">
            <span className="avatar"><img src={character.portrait} alt="" /></span>
            <span><strong>Sidebar avatar</strong><small>36 × 36 px</small></span>
          </div>
        </section>
      </main>
    </div>
  )
}
