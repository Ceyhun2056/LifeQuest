import { useState } from 'react'
import { Link, NavLink, Outlet } from 'react-router-dom'
import badge from '../assets/icons/pixel-icon-badge.svg'
import dashboard from '../assets/icons/pixel-icon-dashboard.svg'
import map from '../assets/icons/pixel-icon-map.svg'
import quest from '../assets/icons/pixel-icon-quest.svg'
import spark from '../assets/icons/pixel-icon-spark.svg'
import { characters } from '../features/character/characters'
import { signOut, type AccountSession } from '../features/auth/accountApi'

const navigation = [
  { label: 'Dashboard', path: '/', icon: dashboard },
  { label: 'Quests', path: '/quests', icon: quest },
  { label: 'Questlines', path: '/questlines', icon: map },
  { label: 'Achievements', path: '/achievements', icon: badge },
]

function Brand() {
  return (
    <Link to="/" className="brand">
      <span className="emblem"><img src={spark} alt="" /></span>
      LifeQuest
    </Link>
  )
}

export function AppLayout({ session, onSignOut }: { session: AccountSession; onSignOut: () => void }) {
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState(false)

  async function endSession() {
    setSignOutError(false)
    setSigningOut(true)
    try {
      await signOut(session.token)
      onSignOut()
    } catch {
      setSignOutError(true)
    } finally {
      setSigningOut(false)
    }
  }

  const signOutButton = (
    <button type="button" className="account-sign-out" disabled={signingOut} onClick={endSession}>
      {signingOut ? 'Signing out…' : 'Sign out'}
    </button>
  )

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Main navigation" className="nav">
          {navigation.map(({ label, path, icon }) => (
            <NavLink key={path} to={path} end={path === '/'}>
              <img src={icon} alt="" /><span>{label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="account">
          <Link to="/character" className="avatar" aria-label="Choose your character"><img src={characters[session.account.avatar].portrait} alt="" /></Link>
          <span className="account-details"><strong>{session.account.email}</strong>{signOutButton}</span>
        </div>
      </aside>
      <header className="mobile-header"><Brand /><Link className="button button-mint" to="/quests/new">+ New quest</Link></header>
      <main id="main-content" className="main" tabIndex={-1}>
        <div className="mobile-account"><Link className="mobile-character" to="/character">Choose character</Link>{signOutButton}</div>
        {signOutError && <p className="auth-feedback auth-error" role="alert">Couldn’t sign out. Try again.</p>}
        <Outlet />
      </main>
    </div>
  )
}
