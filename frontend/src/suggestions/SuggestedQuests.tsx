import { useCallback, useEffect, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import type { DraftQuest } from '../drafts/draftApi'
import { getQuestline } from '../questlines/questlineApi'
import { QuestApiError, saveQuest } from '../quests/questApi'
import { rewards } from '../quests/questPresentation'
import { useQuestRequest } from '../quests/useQuestRequest'
import './suggestions.css'

type Suggestion = DraftQuest & { state: 'available' | 'skipped' | 'saved' }

const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'long', day: 'numeric' })

const titleKey = (title: string) => title.trim().toLowerCase().replace(/\s+/g, ' ')

export function SuggestedQuests({ token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const { lineId = '' } = useParams()
  const load = useCallback((signal: AbortSignal) => getQuestline(token, lineId, signal), [token, lineId])
  const line = useQuestRequest(load, onUnauthorized, 'Couldn’t load this questline.')
  const [suggestions, setSuggestions] = useState<Suggestion[]>()
  const [skipped, setSkipped] = useState<number[]>([])
  const [review, setReview] = useState<number>()
  const [operation, setOperation] = useState<"generate" | "save">()
  const busy = operation !== undefined
  const savedTitles = useRef(new Set<string>())
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  useEffect(() => () => request.current?.abort(), [])

  function handleError(exception: unknown, message: string) {
    if (exception instanceof QuestApiError && exception.status === 401) onUnauthorized()
    else setError(message)
  }

  async function generate() {
    if (busy || request.current) return
    const controller = new AbortController()
    request.current = controller
    setOperation('generate')
    setError('')
    try {
      const response = await fetch('/api/ai/quest-recommendations', {
        method: 'POST',
        signal: controller.signal,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({ questline_id: Number(lineId) }),
      })
      if (!response.ok) throw new QuestApiError(response.status)
      const data: { quests: DraftQuest[] } = await response.json()
      if (controller.signal.aborted) return
      setSuggestions(data.quests
        .filter((quest) => !savedTitles.current.has(titleKey(quest.title)))
        .map((quest) => ({ ...quest, state: 'available' })))
      setSkipped([])
      setReview(undefined)
    } catch (exception) {
      if (!controller.signal.aborted) handleError(exception, 'Couldn’t load suggestions. Try again.')
    } finally {
      request.current = null
      if (!controller.signal.aborted) setOperation(undefined)
    }
  }

  function setState(index: number, state: Suggestion['state']) {
    setSuggestions((previous) => previous?.map((quest, i) => i === index ? { ...quest, state } : quest))
  }

  async function keep(index: number, quest: Suggestion) {
    if (busy || quest.state !== 'available') return
    setOperation('save')
    setError('')
    try {
      await saveQuest(token, {
        title: quest.title,
        description: quest.description,
        difficulty: quest.difficulty,
        due_at: new Date(`${quest.due_date}T23:59:00`).toISOString(),
      })
      savedTitles.current.add(titleKey(quest.title))
      setState(index, 'saved')
      setReview(undefined)
    } catch (exception) {
      handleError(exception, 'Couldn’t confirm the save. Check your quests before retrying.')
    } finally {
      setOperation(undefined)
    }
  }

  return (
    <>
      <header className="screen-title suggestion-heading">
        <div><h1>Suggested quests</h1><p>Review each suggestion and choose the ones you want.</p></div>
        <Link className="button" to={`/questlines/${lineId}`}>Back to questline</Link>
      </header>
      {line.error && <div className="quest-actions"><p role="alert">{line.error}</p><button type="button" className="button" onClick={line.retry}>Try again</button></div>}
      {!line.data && !line.error && <p role="status">Loading questline…</p>}
      {line.data && <div className="suggestion-list">
        <div className="quest-actions">
          <p>Suggestions for <strong>{line.data.title}</strong></p>
          <button type="button" className="button button-primary" onClick={generate} disabled={busy}>
            {suggestions ? 'Get new suggestions' : 'Get suggestions'}
          </button>
        </div>
        {busy && <p role="status">{operation === 'generate' ? 'Getting suggestions…' : 'Saving quest…'}</p>}
        {error && <p className="quest-error" role="alert">{error}</p>}
        {skipped.length > 0 && <div className="quest-reward">
          <p role="status">Suggestion skipped.</p>
          <button type="button" className="button" disabled={busy} onClick={() => {
            setState(skipped[skipped.length - 1], 'available')
            setSkipped(skipped.slice(0, -1))
          }}>Undo</button>
        </div>}
        {suggestions?.length === 0 && <p>No new quests were suggested.</p>}
        {suggestions?.map((quest, index) => quest.state !== 'skipped' && (
          <article className="panel suggestion-card" key={index}>
            <div>
              <h2>{quest.title}</h2>
              <p className="suggestion-meta">{quest.difficulty} · +{rewards[quest.difficulty]} XP · <time dateTime={quest.due_date}>{dateFormat.format(new Date(`${quest.due_date}T12:00:00`))}</time></p>
              <div className="suggestion-description"><strong>About this quest</strong><p>{quest.description}</p></div>
            </div>
            <div className="quest-actions suggestion-actions">
              {quest.state === 'saved' ? <p role="status">Saved to Quests</p> : review === index ? <>
                <button type="button" className="button button-primary" disabled={busy} onClick={() => keep(index, quest)}>Keep quest</button>
                <button type="button" className="button" disabled={busy} onClick={() => { setReview(undefined); setError('') }}>Cancel</button>
              </> : <>
                <button type="button" className="button button-primary" disabled={busy} onClick={() => { setReview(index); setError('') }}>Review quest</button>
                <button type="button" className="button" disabled={busy} onClick={() => {
                  setState(index, 'skipped')
                  setSkipped([...skipped, index])
                }}>Skip</button>
              </>}
            </div>
          </article>
        ))}
      </div>}
    </>
  )
}
