import { useCallback, useState } from 'react'
import campfire from '../assets/campfire.svg'
import { QuestApiError } from '../quests/questApi'
import { useQuestRequest } from '../quests/useQuestRequest'
import './journal.css'

type JournalDay = { date: string; xp: number }
type JournalPage = {
  completed_count: number
  current_streak: number
  week: JournalDay[]
  entries: { id: number; title: string; completed_at: string; xp: number }[]
  has_more: boolean
}

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short', timeZone: 'UTC' })
const dayOfMonth = new Intl.DateTimeFormat(undefined, { day: 'numeric', timeZone: 'UTC' })
const shortDate = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric', timeZone: 'UTC' })
const historyDate = new Intl.DateTimeFormat(undefined, {
  weekday: 'long', month: 'short', day: 'numeric', year: 'numeric', timeZone: 'UTC',
})

function WeeklyActivity({ week, currentStreak }: { week: JournalDay[]; currentStreak: number }) {
  const total = week.reduce((sum, day) => sum + day.xp, 0)
  const max = Math.max(1, ...week.map((day) => day.xp))
  return (
    <div className="journal-grid">
      <section className="panel journal-panel">
        <div className="journal-heading"><h2>Weekly XP</h2><strong>{total} XP</strong></div>
        <p className="journal-week">{shortDate.format(new Date(week[0].date))}–{shortDate.format(new Date(week[6].date))} · UTC</p>
        <ul className="journal-days journal-chart" aria-label="Experience earned over the last seven days">
          {week.map(({ date, xp }) => <li key={date}>
            <span className="journal-bar-area">
              <span className="journal-bar" style={{ height: `${xp / max * 100}%` }}><small>{xp}</small></span>
            </span>
            <time dateTime={date}>{weekday.format(new Date(date))}<strong>{dayOfMonth.format(new Date(date))}</strong></time>
          </li>)}
        </ul>
      </section>
      <section className="panel journal-panel journal-streak">
        <h2>Daily streak</h2>
        <p className="journal-streak-value">{currentStreak} {currentStreak === 1 ? 'day' : 'days'}</p>
        <p>A campfire marks a day with a completed quest.</p>
        <ul className="journal-days">
          {week.map(({ date, xp }) => <li key={date} className={xp > 0 ? 'journal-day-active' : ''}>
            <time dateTime={date}>{weekday.format(new Date(date))}</time>
            {xp > 0 ? <img src={campfire} alt="Quest completed" /> : <span aria-label="No completed quests">–</span>}
            <strong>{dayOfMonth.format(new Date(date))}</strong>
          </li>)}
        </ul>
      </section>
    </div>
  )
}

export function Journal({ token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const [cursors, setCursors] = useState<number[]>([])
  const before = cursors.at(-1)
  const load = useCallback(async (signal: AbortSignal): Promise<JournalPage> => {
    const response = await fetch(before === undefined ? '/api/journal' : `/api/journal?before=${before}`, {
      signal, cache: 'no-store', headers: { Authorization: `Bearer ${token}` },
    })
    if (!response.ok) throw new QuestApiError(response.status)
    return response.json()
  }, [token, before])
  const { data, error, retry } = useQuestRequest(load, onUnauthorized, 'Couldn’t load the adventure journal.')
  if (error) return <div className="quest-actions"><p role="alert">{error}</p><button className="button" onClick={retry}>Try again</button></div>
  if (!data) return <p role="status">Loading adventure journal…</p>
  const lastEntry = data.entries.at(-1)
  return (
    <>
      <WeeklyActivity week={data.week} currentStreak={data.current_streak} />
      <section className="panel journal-panel journal-history">
        <div className="journal-heading"><h2>Completed quests</h2><strong>{data.completed_count} completed</strong></div>
        {data.entries.length === 0 && <p className="journal-empty">Your completed quests will appear here.</p>}
        <ul>
          {data.entries.map((entry) => <li key={entry.id}>
            <time dateTime={entry.completed_at}>{historyDate.format(new Date(entry.completed_at))}</time>
            <span>{entry.title}</span>
            <strong>+{entry.xp} XP</strong>
          </li>)}
        </ul>
        {(cursors.length > 0 || data.has_more) && <div className="journal-pagination">
          {cursors.length > 0 && <button className="button" onClick={() => setCursors(cursors.slice(0, -1))}>Newer quests</button>}
          {data.has_more && lastEntry && <button className="button" onClick={() => setCursors([...cursors, lastEntry.id])}>Older quests</button>}
        </div>}
      </section>
    </>
  )
}
