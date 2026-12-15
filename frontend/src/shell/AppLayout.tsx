import { useState } from 'react'
import { Link, NavLink, Outlet, useMatch } from 'react-router-dom'
import badge from '../assets/icons/pixel-icon-badge.svg'
import dashboard from '../assets/icons/pixel-icon-dashboard.svg'
import map from '../assets/icons/pixel-icon-map.svg'
import quest from '../assets/icons/pixel-icon-quest.svg'
import spark from '../assets/icons/pixel-icon-spark.svg'
import { characters } from '../features/character/characters'
import { signOut, type AccountSession } from '../features/auth/accountApi'
import { MobileAccountMenu } from './MobileAccountMenu'

const navigation = [
  { label: 'Dashboard', path: '/', icon: dashboard },
  { label: 'Quests', path: '/quests', icon: quest },
  { label: 'Questlines', path: '/questlines', icon: map },
  { label: 'Achievements', mobileLabel: 'Badges', path: '/achievements', icon: badge },
  { label: 'Weekly planner', mobileLabel: 'Planner', path: '/planner', icon: quest },
  { label: 'Settings', path: '/settings', icon: spark, desktopOnly: true },
]

function Brand() {
  return (
    <Link to="/" className="brand">
      <span className="emblem"><img src={spark} alt="" /></span>
      LifeQuest
    </Link>
  )
}

export type AccountLayoutActions = { endSession: () => Promise<void>; signingOut: boolean }

export function AppLayout({ session, onSignOut }: { session: AccountSession; onSignOut: () => void }) {
  const settingsOpen = useMatch("/settings") !== null
  const [signingOut, setSigningOut] = useState(false)
  const [signOutError, setSignOutError] = useState(false)
  const portrait = characters[session.account.avatar].portrait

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
    <button type="button" className="button account-sign-out" disabled={signingOut} onClick={endSession}>
      {signingOut ? 'Signing out…' : 'Sign out'}
    </button>
  )

  return (
    <div className="app-shell">
      <a className="skip-link" href="#main-content">Skip to content</a>
      <header className="mobile-header">
        <Brand />
        <div className="mobile-header-actions">
          <Link className="button button-mint" to="/quests/new">+ New quest</Link>
          <MobileAccountMenu portrait={portrait} signingOut={signingOut} onSignOut={endSession} />
        </div>
      </header>
      <aside className="sidebar">
        <Brand />
        <nav aria-label="Main navigation" className="nav">
          {navigation.map(({ label, mobileLabel, path, icon, desktopOnly }) => (
            <NavLink key={path} to={path} end={path === '/'} aria-label={label} className={desktopOnly ? 'nav-desktop-only' : undefined}>
              <img src={icon} alt="" />
              <span className={mobileLabel ? 'nav-desktop-label' : undefined}>{label}</span>
              {mobileLabel && <span className="nav-mobile-label">{mobileLabel}</span>}
            </NavLink>
          ))}
        </nav>
        <div className="account">
          <Link to="/character" className="avatar" aria-label="Choose your character"><img src={portrait} alt="" /></Link>
          <span className="account-details"><strong>{session.account.email}</strong>{!settingsOpen && signOutButton}</span>
        </div>
      </aside>
      <main id="main-content" className="main" tabIndex={-1}>
        {signOutError && <p className="auth-feedback auth-error" role="alert">Couldn’t sign out. Try again.</p>}
        <Outlet context={{ endSession, signingOut } satisfies AccountLayoutActions} />
      </main>
    </div>
  )
}
