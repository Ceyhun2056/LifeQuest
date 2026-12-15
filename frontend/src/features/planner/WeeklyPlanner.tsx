import { useCallback, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../../shared/api/client'
import { useApiRequest } from '../../shared/hooks/useApiRequest'
import { ScreenTitle } from '../../shared/ui/ScreenTitle'
import { TrailEmptyState } from '../../shared/ui/TrailEmptyState'
import { saveQuest } from '../quests/questApi'
import { dayKey, tomorrowDeadline, upcomingDays } from './calendar'
import { getWeeklyPlan } from './plannerApi'
import './planner.css'

const weekday = new Intl.DateTimeFormat(undefined, { weekday: 'short' })
const fullDate = new Intl.DateTimeFormat(undefined, { dateStyle: 'full' })
const time = new Intl.DateTimeFormat(undefined, { timeStyle: 'short' })

export function WeeklyPlanner({ token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const timeZone = Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC'
  const load = useCallback((signal: AbortSignal) => getWeeklyPlan(token, timeZone, signal), [token, timeZone])
  const { data, error, retry } = useApiRequest(load, onUnauthorized, 'Couldn’t load your weekly planner.')
  const [selected, setSelected] = useState<string>()
  const [moving, setMoving] = useState<number>()
  const [notice, setNotice] = useState('')
  const [moveError, setMoveError] = useState('')
  const today = new Date()
  const days = upcomingDays(today)
  const selectedDay = days.find((day) => dayKey(day) === selected) ?? days[0]
  const deadlines = (data?.quests ?? []).flatMap((quest) =>
    quest.due_at ? [{ quest, date: new Date(quest.due_at) }] : [])
  const forDay = (day: Date) => deadlines.filter(({ date }) => dayKey(date) === dayKey(day))

  async function move(id: number, deadline: Date) {
    if (moving !== undefined) return
    const due = tomorrowDeadline(deadline, new Date())
    setMoving(id)
    setMoveError('')
    setNotice('')
    try {
      await saveQuest(token, { due_at: due.toISOString() }, id)
      setNotice(`Moved to ${fullDate.format(due)}.`)
      retry()
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onUnauthorized()
      else setMoveError('Couldn’t move the deadline. Try again.')
    } finally {
      setMoving(undefined)
    }
  }

  return (
    <>
      <ScreenTitle title="Weekly planner" description="See the next seven days and move a deadline in one click." />
      {error && <div className="quest-actions"><p role="alert">{error}</p><button className="button" onClick={retry}>Try again</button></div>}
      {!error && !data && <p role="status">Loading your planner…</p>}
      {notice && <p className="planner-feedback" role="status">{notice}</p>}
      {moveError && <p className="planner-feedback" role="alert">{moveError}</p>}
      {data && <>
        <section className="panel planner-card" aria-labelledby="planner-deadlines-title">
          <h2 id="planner-deadlines-title">Upcoming deadlines</h2>
          <div className="planner-days">
            {days.map((day) => {
              const count = forDay(day).length
              return (
                <button key={dayKey(day)} type="button" aria-pressed={dayKey(selectedDay) === dayKey(day)}
                  aria-label={fullDate.format(day)} className="planner-day" onClick={() => setSelected(dayKey(day))}>
                  <strong>{weekday.format(day)}</strong><span>{day.getDate()}</span><small>{count ? `${count} due` : 'No quests'}</small>
                </button>
              )
            })}
          </div>
        </section>
        <div className="planner-grid">
          <section className="panel planner-card" aria-labelledby="planner-day-title">
            <h2 id="planner-day-title">{fullDate.format(selectedDay)}</h2>
            {forDay(selectedDay).length === 0 && <TrailEmptyState
              action={<Link className="button" to="/quests/new">Create a quest</Link>}>No quests due on this day.</TrailEmptyState>}
            <ul className="planner-quests">
              {forDay(selectedDay).map(({ quest, date }) => (
                <li key={quest.id}>
                  <div>
                    <Link to={`/quests/${quest.id}`}><strong>{quest.title}</strong></Link>
                    <small><time dateTime={quest.due_at ?? undefined}>{time.format(date)}</time> · {quest.repeat ?? quest.difficulty}</small>
                  </div>
                  {dayKey(date) !== dayKey(days[1]) && <button className="button" type="button" disabled={moving !== undefined}
                    aria-label={`Move ${quest.title} to tomorrow`} onClick={() => move(quest.id, date)}>
                    {moving === quest.id ? 'Moving…' : 'Move to tomorrow'}
                  </button>}
                </li>
              ))}
            </ul>
          </section>
          <section className="panel planner-card planner-recap" aria-labelledby="planner-recap-title">
            <h2 id="planner-recap-title">Weekly recap</h2>
            <p>Today and the previous six days</p>
            <dl>
              <div><dt>Quests completed</dt><dd>{data.recap.quests_completed}</dd></div>
              <div><dt>XP earned</dt><dd>{data.recap.xp_earned}</dd></div>
              <div><dt>Questlines advanced</dt><dd>{data.recap.questlines_advanced}</dd></div>
              <div><dt>Questlines finished</dt><dd>{data.recap.questlines_finished}</dd></div>
            </dl>
          </section>
        </div>
      </>}
    </>
  )
}
