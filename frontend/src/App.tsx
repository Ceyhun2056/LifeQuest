import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import badge from './assets/pixel-icon-badge.svg'
import dashboard from './assets/pixel-icon-dashboard.svg'
import map from './assets/pixel-icon-map.svg'
import quest from './assets/pixel-icon-quest.svg'
import spark from './assets/pixel-icon-spark.svg'
import { characters, type Avatar } from './character/characters'
import { CharacterScreen } from './character/CharacterScreen'
import { Journal } from './journal/Journal'

import { AchievementCards } from './achievements/AchievementCards'
import { AuthScreen } from './auth/AuthScreen'
import { signOut, type AccountSession } from './auth/accountApi'
import { QuestScreens } from './quests/QuestScreens'
import { DraftEditor } from './drafts/DraftEditor'
import { QuestlineScreens } from './questlines/QuestlineScreens'
import { DashboardContent } from './dashboard/DashboardContent'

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

function Layout({ session, onSignOut }: { session: AccountSession; onSignOut: () => void }) {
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

function ScreenTitle({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="screen-title">
      <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
      {action}
    </header>
  )
}

function Dashboard({ token, avatar, onUnauthorized }: { token: string; avatar: Avatar; onUnauthorized: () => void }) {
  return (
    <>
      <ScreenTitle title="Dashboard" description="Keep track of your quests and character progress."
        action={<Link className="button button-primary desktop-action" to="/quests/new">+ New quest</Link>} />
      <DashboardContent token={token} avatar={avatar} onUnauthorized={onUnauthorized} />
    </>
  )
}

function RoutePreview({ title }: { title: string }) {
  return (
    <>
      <ScreenTitle title={title} />
      <section className="panel route-preview"><p>This screen is planned for a later LifeQuest commit.</p>
        <Link to="/" className="button">Back to dashboard</Link>
      </section>
    </>
  )
}

export function App() {
  const [session, setSession] = useState<AccountSession | null>(null)
  const location = useLocation()

  useEffect(() => {
    if (!session) return
    const timeout = window.setTimeout(() => setSession(null), Math.max(0, session.expiresAt - Date.now()))
    return () => window.clearTimeout(timeout)
  }, [session])

  const clearSession = useCallback(() => setSession(null), [])
  function saveAvatar(avatar: Avatar) {
    setSession((current) => current && { ...current, account: { ...current.account, avatar } })
  }

  const requestedPath = location.state?.from
  const signedInPath = typeof requestedPath === 'string' && /^\/(?![\\/])/.test(requestedPath) ? requestedPath : '/'
  const signInRedirect = <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />
  return (
    <Routes>
      <Route path="sign-in" element={session ? <Navigate to={signedInPath} replace /> : <AuthScreen key="sign-in" onSignIn={setSession} />} />
      <Route path="register" element={session ? <Navigate to="/" replace /> : <AuthScreen key="register" registration onSignIn={setSession} />} />
      <Route path="character" element={session
        ? <CharacterScreen key={session.token} session={session} onSave={saveAvatar} onUnauthorized={clearSession} />
        : signInRedirect} />
      <Route element={session ? <Layout session={session} onSignOut={clearSession} /> : signInRedirect}>
        <Route index element={session && <Dashboard token={session.token} avatar={session.account.avatar} onUnauthorized={clearSession} />} />
        <Route path="quests/*" element={session && <QuestScreens token={session.token} onUnauthorized={clearSession} />} />
        <Route path="questlines/*" element={session && <QuestlineScreens token={session.token} onUnauthorized={clearSession} />} />
        <Route path="questlines/generate" element={session && <DraftEditor token={session.token} onUnauthorized={clearSession} />} />
        <Route path="achievements" element={session && <>
          <ScreenTitle title="Achievements" description="Milestones unlocked by completing quests and earning XP." />
          <AchievementCards token={session.token} onUnauthorized={clearSession} />
        </>} />
        <Route path="journal" element={session && <>
          <ScreenTitle title="Adventure journal" description="See completed quests and the XP you earned along the way." />
          <Journal token={session.token} onUnauthorized={clearSession} />
        </>} />
        <Route path="*" element={<RoutePreview title="Page not found" />} />
      </Route>
    </Routes>
  )
}
