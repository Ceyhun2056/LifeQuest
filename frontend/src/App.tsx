import { useCallback, useEffect, useState, type ReactNode } from 'react'
import { Link, NavLink, Navigate, Outlet, Route, Routes, useLocation } from 'react-router-dom'
import badge from './assets/pixel-icon-badge.svg'
import dashboard from './assets/pixel-icon-dashboard.svg'
import map from './assets/pixel-icon-map.svg'
import quest from './assets/pixel-icon-quest.svg'
import spark from './assets/pixel-icon-spark.svg'
import trailkeeper from './assets/original-sprite-trailkeeper.svg'
import willowTrail from './assets/original-pixel-artwork-willow-trail.svg'

import { AuthScreen } from './auth/AuthScreen'
import { signOut, type AccountSession } from './auth/accountApi'
import { QuestScreens } from './quests/QuestScreens'
import { QuestlineScreens } from './questlines/QuestlineScreens'

const navigation = [
  { label: 'Dashboard', path: '/', icon: dashboard },
  { label: 'Quests', path: '/quests', icon: quest },
  { label: 'Questlines', path: '/questlines', icon: map },
  { label: 'Achievements', path: '/achievements', icon: badge },
]

const previewQuests = [
  { id: 'report', title: 'Outline the software engineering report', due: 'Today · 6:00 PM', difficulty: 'Medium', xp: 25 },
  { id: 'practice', title: 'Solve mixed practice problems', due: 'Overdue · Nov 23', difficulty: 'Easy', xp: 10 },
  { id: 'schema', title: 'Build the database schema', due: 'Nov 26', difficulty: 'Hard', xp: 50 },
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
          <span className="avatar"><img src={trailkeeper} alt="" /></span>
          <span className="account-details"><strong>{session.account.email}</strong>{signOutButton}</span>
        </div>
      </aside>
      <header className="mobile-header"><Brand /><Link className="button button-mint" to="/quests/new">+ New quest</Link></header>
      <main id="main-content" className="main" tabIndex={-1}>
        <div className="mobile-account">{signOutButton}</div>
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

function Meter({ label, value, max }: { label: string; value: number; max: number }) {
  return <progress className="meter" aria-label={label} value={value} max={max} />
}

function Dashboard() {
  const [completed, setCompleted] = useState<string[]>([])
  const earnedXp = previewQuests.filter(({ id }) => completed.includes(id)).reduce((sum, { xp }) => sum + xp, 0)
  const xp = 320 + earnedXp

  function toggleQuest(id: string) {
    setCompleted((previous) => previous.includes(id) ? previous.filter((item) => item !== id) : [...previous, id])
  }

  return (
    <>
      <ScreenTitle title="Dashboard" description="Keep track of your quests and character progress."
        action={<Link className="button button-primary desktop-action" to="/quests/new">+ New quest</Link>} />
      <section className="hero panel" aria-label="Character progress">
        <div className="hero-stats">
          <h2>Level 4</h2>
          <p className="character-name">Trailkeeper</p>
          <p className="hero-xp" aria-live="polite">{xp} / 450 XP</p>
          <Meter label="XP toward level 5" value={xp} max={450} />
          <p className="hero-caption">{450 - xp} XP to Level 5</p>
        </div>
        <figure className="trail-scene">
          <img src={willowTrail} alt="Trailkeeper and a companion on a pixel-art forest trail" />
          <figcaption>Willow Trail</figcaption>
        </figure>
      </section>
      <div className="dashboard-grid">
        <section className="panel quest-board" aria-labelledby="quest-board-title">
          <div className="board-heading"><h2 id="quest-board-title">Quest board</h2><Link className="button" to="/quests">View all</Link></div>
          <ul className="quest-list">
            {previewQuests.map(({ id, title, due, difficulty, xp }) => (
              <li key={id} className={completed.includes(id) ? 'quest-row done' : 'quest-row'}>
                <input aria-label={`Mark "${title}" complete`} type="checkbox" checked={completed.includes(id)} onChange={() => toggleQuest(id)} />
                <div><strong>{title}</strong><span className="quest-meta">{due}<span className="mobile-difficulty"> · {difficulty}</span></span></div>
                <span className="difficulty">{difficulty}</span><span className="quest-xp">+{xp} XP</span>
              </li>
            ))}
          </ul>
          <p className="active-count">{previewQuests.length - completed.length} active quests</p>
        </section>
        <div className="dash-side">
          <section className="panel ai-panel">
            <span className="emblem"><img src={spark} alt="" /></span>
            <h2>Plan a goal with AI</h2>
            <p>Turn a goal into steps and deadlines you can edit.</p>
            <Link className="button button-primary" to="/questlines/generate">Generate questline</Link>
          </section>
          <Link to="/questlines" className="panel questline-panel">
            <span className="questline-kicker">Questline progress</span>
            <h2>Prepare for Statistics</h2>
            <Meter label="Questline progress" value={3} max={5} />
            <p>3 of 5 quests complete</p>
          </Link>
        </div>
      </div>
      <Link className="button journal-link" to="/journal">Open adventure journal</Link>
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
  const requestedPath = location.state?.from
  const signedInPath = typeof requestedPath === 'string' && /^\/(?![\\/])/.test(requestedPath) ? requestedPath : '/'
  const signInRedirect = <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />
  return (
    <Routes>
      <Route path="sign-in" element={session ? <Navigate to={signedInPath} replace /> : <AuthScreen key="sign-in" onSignIn={setSession} />} />
      <Route path="register" element={session ? <Navigate to="/" replace /> : <AuthScreen key="register" registration onSignIn={setSession} />} />
      <Route element={session ? <Layout session={session} onSignOut={clearSession} /> : signInRedirect}>
        <Route index element={<Dashboard />} />
        <Route path="quests/*" element={session && <QuestScreens token={session.token} onUnauthorized={clearSession} />} />
        <Route path="questlines/*" element={session && <QuestlineScreens token={session.token} onUnauthorized={clearSession} />} />
        <Route path="questlines/generate" element={<RoutePreview title="Generate questline" />} />
        <Route path="achievements" element={<RoutePreview title="Achievements" />} />
        <Route path="journal" element={<RoutePreview title="Adventure journal" />} />
        <Route path="*" element={<RoutePreview title="Page not found" />} />
      </Route>
    </Routes>
  )
}
