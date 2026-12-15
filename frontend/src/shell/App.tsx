import { Link, Navigate, Route, Routes, useLocation } from 'react-router-dom'
import type { Avatar } from '../features/character/avatar'
import { AppLayout } from './AppLayout'
import { ScreenTitle } from '../shared/ui/ScreenTitle'
import { CharacterScreen } from '../features/character/CharacterScreen'
import { Journal } from '../features/journal/Journal'

import { AchievementCards } from '../features/achievements/AchievementCards'
import { AuthScreen } from '../features/auth/AuthScreen'
import { useAccountSession } from '../features/auth/useAccountSession'
import { QuestScreens } from '../features/quests/QuestScreens'
import { DraftEditor } from '../features/drafts/DraftEditor'
import { QuestlineScreens } from '../features/questlines/QuestlineScreens'
import { AccountPreferences } from '../features/settings/AccountPreferences'
import { SettingsScreen } from '../features/settings/SettingsScreen'
import { WeeklyPlanner } from '../features/planner/WeeklyPlanner'
import { DashboardContent } from '../features/dashboard/DashboardContent'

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

// Assemble routes here. Feature screens keep their own data loading and actions.
export function App() {
  const { session, setSession, clearSession, saveAvatar } = useAccountSession()
  const location = useLocation()

  const requestedPath = location.state?.from
  const signedInPath = typeof requestedPath === 'string' && /^\/(?![\\/])/.test(requestedPath) ? requestedPath : '/'
  const signInRedirect = <Navigate to="/sign-in" replace state={{ from: location.pathname + location.search }} />
  const routes = (
    <Routes>
      <Route path="sign-in" element={session ? <Navigate to={signedInPath} replace /> : <AuthScreen key="sign-in" onSignIn={setSession} />} />
      <Route path="register" element={session ? <Navigate to="/" replace /> : <AuthScreen key="register" registration onSignIn={setSession} />} />
      <Route path="character" element={session
        ? <CharacterScreen key={session.token} session={session} onSave={saveAvatar} onUnauthorized={clearSession} />
        : signInRedirect} />
      <Route element={session ? <AppLayout session={session} onSignOut={clearSession} /> : signInRedirect}>
        <Route index element={session && <Dashboard token={session.token} avatar={session.account.avatar} onUnauthorized={clearSession} />} />
        <Route path="settings" element={session && <SettingsScreen avatar={session.account.avatar} />} />
        <Route path="planner" element={session && <WeeklyPlanner token={session.token} onUnauthorized={clearSession} />} />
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
  return session
    ? <AccountPreferences key={session.token} token={session.token} onUnauthorized={clearSession}>{routes}</AccountPreferences>
    : routes
}
