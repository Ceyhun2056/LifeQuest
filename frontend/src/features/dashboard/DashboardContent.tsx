import { TrailScene } from './TrailScene'
import { TrailEmptyState } from '../../shared/ui/TrailEmptyState'
import { ApiError } from '../../shared/api/client'
import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import spark from '../../assets/icons/pixel-icon-spark.svg'
import type { Avatar } from '../character/avatar'
import { characters } from '../character/characters'
import { listQuestlines, type Questline } from '../questlines/questlineApi'
import { completeQuest, listQuests, type Quest } from '../quests/questApi'
import { deadlineLabel, rewards } from '../quests/questPresentation'
import { useApiRequest } from '../../shared/hooks/useApiRequest'
import { getProgress, type Progress } from '../progress/progressApi'

import { LevelUpPostcard } from '../progress/LevelUpPostcard'
import { UnlockNotice } from '../achievements/UnlockNotice'
import type { Achievement } from '../achievements/achievementApi'
import './questCompletion.css'

type Session = { avatar: Avatar; token: string; onUnauthorized: () => void }
type DashboardData = { progress: Progress; quests: Quest[]; questline?: Questline }

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
const timeFormat = new Intl.DateTimeFormat(undefined, { hour: 'numeric', minute: '2-digit' })

function QuestDeadline({ dueAt }: { dueAt: string | null }) {
  if (!dueAt) return <>No deadline</>
  const due = new Date(dueAt)
  const status = deadlineLabel(dueAt)
  const date = dateFormat.format(due)
  const label = status === 'Due today' ? `Today · ${timeFormat.format(due)}`
    : status === 'Overdue' ? `Overdue · ${date}` : date
  return <time dateTime={dueAt}>{label}</time>
}

function CharacterProgress({ progress, avatar }: { progress: Progress; avatar: Avatar }) {
  const character = characters[avatar]
  const nextLevel = progress.level + 1
  return (
    <section className="hero panel" aria-label="Character progress">
      <div className="hero-stats">
        <h2>Level {progress.level}</h2>
        <p className="character-name">{character.name}</p>
        <p className="hero-xp" aria-live="polite">{progress.total_xp} / {progress.next_level_xp} XP</p>
        <div className="meter hero-xp-meter" role="progressbar" aria-label={`XP toward level ${nextLevel}`}
          aria-valuemin={0} aria-valuenow={progress.total_xp} aria-valuemax={progress.next_level_xp}>
          <span style={{ width: `${progress.total_xp / progress.next_level_xp * 100}%` }} />
        </div>
        <p className="hero-caption">{progress.next_level_xp - progress.total_xp} XP to Level {nextLevel}</p>
      </div>
      <TrailScene avatar={avatar} />
    </section>
  )
}

function QuestlineProgress({ questline }: { questline?: Questline }) {
  return (
    <Link to={questline ? `/questlines/${questline.id}` : '/questlines'} className="panel questline-panel">
      <span className="questline-kicker">Questline progress</span>
      {questline ? <>
        <h2>{questline.title}</h2>
        <progress className="meter" aria-label="Quests complete" value={questline.completed_quests} max={questline.total_quests || 1} />
        <p>{questline.completed_quests} of {questline.total_quests} quests complete</p>
      </> : <h2>View questlines</h2>}
    </Link>
  )
}

function LiveDashboard({ initial, token, avatar, onUnauthorized }: Session & { initial: DashboardData }) {
  const [data, setData] = useState(initial)
  const [pending, setPending] = useState<number>()
  const [error, setError] = useState('')
  const [celebration, setCelebration] = useState<Progress>()
  const [completedHere, setCompletedHere] = useState<number[]>([])
  const [completion, setCompletion] = useState<{ id: number; xp: number }>()
  const [badges, setBadges] = useState<Achievement[]>([])
  const activeCount = data.quests.filter((quest) => !quest.completed_at).length
  const shown = data.quests.filter((quest) => !quest.completed_at || completedHere.includes(quest.id)).slice(0, 3)
  const completedQuest = completion && data.quests.find(({ id }) => id === completion.id)
  const board = completedQuest && !shown.some(({ id }) => id === completedQuest.id)
    ? [...shown.slice(0, 2), completedQuest] : shown

  async function markComplete(quest: Quest) {
    if (pending !== undefined || quest.completed_at) return
    setPending(quest.id)
    setError('')
    try {
      const result = await completeQuest(token, quest.id)
      setData((previous) => {
        const line = previous.questline
        const belongsToLine = line && result.quest.questline_id === line.id
        return {
          progress: result.progress,
          quests: [
            ...(result.next_quest && !previous.quests.some((item) => item.id === result.next_quest?.id)
              ? [result.next_quest] : []),
            ...previous.quests.map((item) => item.id === quest.id ? result.quest : item),
          ],
          questline: belongsToLine ? {
            ...line,
            completed_quests: Math.min(line.total_quests, line.completed_quests + 1),
          } : line,
        }
      })
      if (result.leveled_up) setCelebration(result.progress)
      setCompletedHere((ids) => [...ids, quest.id])
      if (result.xp_awarded > 0) {
        setCompletion({ id: quest.id, xp: result.xp_awarded })
        setBadges((current) => [...current, ...result.unlocked_achievements])
      }
    } catch (error) {
      if (error instanceof ApiError && error.status === 401) onUnauthorized()
      else setError('Couldn’t complete the quest. Try again or refresh the dashboard.')
    } finally {
      setPending(undefined)
    }
  }

  return (
    <>
      <CharacterProgress progress={data.progress} avatar={avatar} />
      <UnlockNotice badges={badges} onDismiss={(id) => setBadges((current) => current.filter((badge) => badge.id !== id))} />
      <span className="sr-only" role="status">{completion && `Quest completed. Earned ${completion.xp} XP.`}</span>
      {celebration && <LevelUpPostcard progress={celebration} avatar={avatar} onClose={() => setCelebration(undefined)} />}
      <div className="dashboard-grid">
        <section className="panel quest-board" aria-labelledby="quest-board-title">
          <div className="board-heading"><h2 id="quest-board-title">Quest board</h2><Link className="button" to="/quests">View all</Link></div>
          {!board.length && <TrailEmptyState action={<Link className="button" to="/quests/new">Create a quest</Link>}>
            No active quests.
          </TrailEmptyState>}
          {error && <p className="quest-error" role="alert">{error}</p>}
          <ul className="quest-list">
            {board.map((quest) => {
              const reward = completion?.id === quest.id ? completion.xp : undefined
              return (
                <li key={quest.id} className={`quest-row${quest.completed_at ? ' done' : ''}${reward ? ' quest-just-completed' : ''}`}>
                  <input type="checkbox" checked={Boolean(quest.completed_at)} disabled={pending !== undefined || Boolean(quest.completed_at)}
                    aria-label={quest.completed_at ? `${quest.title} completed` : `Mark "${quest.title}" complete`}
                    onChange={() => markComplete(quest)} />
                  <div>
                    <Link className="dashboard-quest-title" to={`/quests/${quest.id}`}><strong>{quest.title}</strong></Link>
                    <span className="quest-meta">
                      {pending === quest.id ? 'Saving…' : quest.completed_at ? 'Completed' : <QuestDeadline dueAt={quest.due_at} />}
                      <span className="mobile-difficulty"> · {quest.difficulty}</span>
                    </span>
                  </div>
                  <span className="difficulty">{quest.difficulty}</span>
                  {reward ? <span className="quest-xp quest-awarded-xp">+{reward} XP</span>
                    : !quest.completed_at && <span className="quest-xp">+{rewards[quest.difficulty]} XP</span>}
                </li>
              )
            })}
          </ul>
          <p className="active-count">{activeCount} active {activeCount === 1 ? 'quest' : 'quests'}</p>
        </section>
        <div className="dash-side">
          <section className="panel ai-panel">
            <span className="emblem"><img src={spark} alt="" /></span>
            <h2>Plan a goal with AI</h2>
            <p>Turn a goal into steps and deadlines you can edit.</p>
            <Link className="button button-primary" to="/questlines/generate">Generate questline</Link>
          </section>
          <QuestlineProgress questline={data.questline} />
        </div>
      </div>
      <Link className="button journal-link" to="/journal">Open adventure journal</Link>
    </>
  )
}

export function DashboardContent({ token, avatar, onUnauthorized }: Session) {
  const load = useCallback(async (signal: AbortSignal): Promise<DashboardData> => {
    const [progress, quests, questlines] = await Promise.all([
      getProgress(token, signal),
      listQuests(token, signal),
      listQuestlines(token, signal),
    ])
    return { progress, quests, questline: questlines[0] }
  }, [token])

  const { data, error, retry } = useApiRequest(load, onUnauthorized, 'Couldn’t load the dashboard.')
  if (error) return <div className="quest-actions"><p className="quest-error" role="alert">{error}</p><button className="button" type="button" onClick={retry}>Try again</button></div>
  if (!data) return <p role="status">Loading dashboard…</p>
  return <LiveDashboard initial={data} avatar={avatar} token={token} onUnauthorized={onUnauthorized} />
}
