import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { deleteQuest, getQuest, listQuests, QuestApiError, saveQuest, type Difficulty, type Quest, type QuestFields } from './questApi'
import scrollIcon from './quest-scroll.svg'
import './quests.css'

const rewards = { easy: 10, medium: 25, hard: 50 }
const difficulties: Difficulty[] = ['easy', 'medium', 'hard']
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function errorText(error: unknown, fallback: string) {
  if (error instanceof QuestApiError) {
    if (error.status === 404) return 'Quest not found.'
    if (error.status === 422) return 'Check the quest fields and try again.'
  }
  return fallback
}

function useQuests<T>(
  load: (signal: AbortSignal) => Promise<T>,
  onUnauthorized: () => void,
  fallback: string,
  revision = 0,
) {
  const [state, setState] = useState<{ data?: T; error?: string }>({})
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    const controller = new AbortController()
    setState({})
    load(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setState({ data }) },
      (error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof QuestApiError && error.status === 401) onUnauthorized()
        else setState({ error: errorText(error, fallback) })
      },
    )
    return () => controller.abort()
  }, [load, onUnauthorized, fallback, attempt, revision])

  const retry = useCallback(() => setAttempt((previous) => previous + 1), [])
  return { ...state, retry }
}

function deadlineLabel(dueAt: string) {
  const due = new Date(dueAt)
  if (due.getTime() < Date.now()) return 'Overdue'
  if (due.toDateString() === new Date().toDateString()) return 'Due today'
  return 'Upcoming'
}

function localDeadline(dueAt: string) {
  const value = new Date(dueAt)
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

function QuestForm({ quest, token, onUnauthorized }: { quest?: Quest; token: string; onUnauthorized: () => void }) {
  const navigate = useNavigate()
  const [difficulty, setDifficulty] = useState<Difficulty>(quest?.difficulty ?? 'medium')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (pending) return
    const fields = new FormData(event.currentTarget)
    const title = String(fields.get('title')).trim()
    if (!title) {
      setError('Enter a quest title.')
      return
    }

    const description = String(fields.get('description')).trim() || null
    const due = String(fields.get('deadline'))
    const originalDue = quest?.due_at ?? null
    const dueAt = due ? (originalDue && due === localDeadline(originalDue) ? originalDue : new Date(due).toISOString()) : null
    const payload: Partial<QuestFields> = quest
      ? {
          ...(title !== quest.title && { title }),
          ...(description !== quest.description && { description }),
          ...(difficulty !== quest.difficulty && { difficulty }),
          ...(dueAt !== originalDue && { due_at: dueAt }),
        }
      : { title, description, difficulty, due_at: dueAt }
    setPending(true)
    setError('')
    try {
      await saveQuest(token, payload, quest?.id)
      navigate(quest ? `/quests/${quest.id}` : '/quests', { replace: true, state: { questChanged: true } })
    } catch (cause) {
      if (cause instanceof QuestApiError && cause.status === 401) onUnauthorized()
      else setError(errorText(cause, 'Couldn’t save this quest. Try again.'))
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="panel quest-editor">
      <h2>{quest ? 'Edit quest' : 'New quest'}</h2>
      <form onSubmit={submit}>
        <fieldset className="quest-fields" disabled={pending}>
          <label>Title<input name="title" required maxLength={200} defaultValue={quest?.title} placeholder="Review Week 9 problems" /></label>
          <label>Description<textarea name="description" rows={3} defaultValue={quest?.description ?? ''} placeholder="Add details about the quest" /></label>
          <label>Deadline<input name="deadline" type="datetime-local" defaultValue={quest?.due_at ? localDeadline(quest.due_at) : ''} /></label>
          <fieldset>
            <legend>Difficulty</legend>
            <div className="quest-actions">
              {difficulties.map((value) => (
                <button key={value} type="button" className={`button quest-difficulty ${difficulty === value ? 'button-primary' : ''}`}
                  aria-pressed={difficulty === value} onClick={() => setDifficulty(value)}>{value}</button>
              ))}
            </div>
          </fieldset>
          <p className="quest-reward"><span>Reward on completion</span><strong>+{rewards[difficulty]} XP</strong></p>
          {error && <p role="alert" className="quest-error">{error}</p>}
          <div className="quest-actions quest-form-actions">
            <Link to={quest ? `/quests/${quest.id}` : '/quests'} className="button">Cancel</Link>
            <button className="button button-primary">{pending ? 'Saving…' : quest ? 'Save changes' : 'Create quest'}</button>
          </div>
        </fieldset>
      </form>
    </section>
  )
}

function QuestDetails({ quest, token, onUnauthorized }: { quest: Quest; token: string; onUnauthorized: () => void }) {
  const navigate = useNavigate()
  const dialog = useRef<HTMLDialogElement>(null)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')

  async function remove() {
    if (pending) return
    setPending(true)
    setError('')
    try {
      await deleteQuest(token, quest.id)
      dialog.current?.close()
      navigate('/quests', { replace: true, state: { questChanged: true } })
    } catch (cause) {
      if (cause instanceof QuestApiError && cause.status === 401) onUnauthorized()
      else setError(errorText(cause, 'Couldn’t delete this quest. Try again.'))
    } finally {
      setPending(false)
    }
  }

  return (
    <section className="panel quest-editor">
      <h2>Quest details</h2>
      <div className="quest-detail-title">
        <span className="quest-detail-icon"><img src={scrollIcon} alt="" width={39} height={39} /></span>
        <h3>{quest.title}</h3>
      </div>
      {quest.description && <p className="quest-description">{quest.description}</p>}
      <dl className="quest-facts">
        <div><dt>Deadline</dt><dd>{quest.due_at ? dateFormat.format(new Date(quest.due_at)) : 'No deadline'}</dd></div>
        <div><dt>Difficulty</dt><dd className="quest-difficulty">{quest.difficulty}</dd></div>
        <div><dt>Reward</dt><dd>+{rewards[quest.difficulty]} XP</dd></div>
      </dl>
      <div className="quest-actions">
        <Link className="button button-primary" to={`/quests/${quest.id}/edit`}>Edit quest</Link>
        <button type="button" className="button" onClick={() => { setError(''); dialog.current?.showModal() }}>Delete quest</button>
      </div>
      <dialog ref={dialog} className="panel quest-dialog" aria-labelledby="delete-quest-title" onCancel={(event) => { if (pending) event.preventDefault() }}>
        <h2 id="delete-quest-title">Delete quest?</h2>
        <div className="quest-dialog-body">
          <p><strong>{quest.title}</strong></p>
          <p>This quest will be removed from your board.</p>
          {error && <p className="quest-error" role="alert">{error}</p>}
          <div className="quest-actions quest-form-actions">
            <button type="button" className="button" autoFocus disabled={pending} onClick={() => dialog.current?.close()}>Keep quest</button>
            <button type="button" className="button quest-danger" disabled={pending} onClick={remove}>{pending ? 'Deleting…' : 'Delete quest'}</button>
          </div>
        </div>
      </dialog>
    </section>
  )
}

type Access = { token: string; onUnauthorized: () => void }

function SelectedQuest({ mode, token, onUnauthorized }: Access & { mode: 'view' | 'edit' }) {
  const { questId = '' } = useParams()
  const load = useCallback((signal: AbortSignal) => getQuest(token, questId, signal), [token, questId])
  const { data, error, retry } = useQuests(load, onUnauthorized, 'Couldn’t load this quest.')
  if (error) {
    return <section className="panel quest-editor"><p role="alert">{error}</p><button className="button" onClick={retry}>Try again</button></section>
  }
  if (!data) return <p role="status">Loading quest…</p>
  if (mode === 'edit') return <QuestForm key={data.id} quest={data} token={token} onUnauthorized={onUnauthorized} />
  return <QuestDetails key={data.id} quest={data} token={token} onUnauthorized={onUnauthorized} />
}

function QuestBoard({ token, onUnauthorized, editor, revision }: Access & { editor?: ReactNode; revision: number }) {
  const [completed, setCompleted] = useState(false)
  const [sortByDeadline, setSortByDeadline] = useState(false)
  const load = useCallback((signal: AbortSignal) => listQuests(token, signal), [token])
  const { data, error, retry } = useQuests(load, onUnauthorized, 'Couldn’t load your quests.', revision)
  const shown = data?.filter((quest) => Boolean(quest.completed_at) === completed)
  if (sortByDeadline) {
    const date = (quest: Quest) => quest.due_at ? Date.parse(quest.due_at) : Infinity
    shown?.sort((first, second) => (date(first) - date(second)) || second.id - first.id)
  }

  return (
    <>
      <header className="screen-title">
        <div><h1>Quests</h1><p>See which quests are due and how much XP they award.</p></div>
        <Link to="/quests/new" className="button button-primary desktop-action">+ New quest</Link>
      </header>
      <div className="quest-actions quest-tabs" role="group" aria-label="Quest status">
        <button type="button" aria-pressed={!completed} className={`button ${completed ? '' : 'button-primary'}`} onClick={() => setCompleted(false)}>Active</button>
        <button type="button" aria-pressed={completed} className={`button ${completed ? 'button-primary' : ''}`} onClick={() => setCompleted(true)}>Completed</button>
      </div>
      <div className="quest-screen-grid">
        <section className="panel quest-results" aria-labelledby="quest-results-title">
          <div className="quest-results-heading">
            <h2 id="quest-results-title">{completed ? 'Completed quests' : 'Active quests'}</h2>
            <button type="button" className="button" aria-pressed={sortByDeadline} onClick={() => setSortByDeadline((previous) => !previous)}>Sort by deadline</button>
          </div>
          {error && <div className="quest-actions"><p role="alert">{error}</p><button className="button" onClick={retry}>Try again</button></div>}
          {!data && !error && <p role="status">Loading quests…</p>}
          {shown?.length === 0 && <p>{completed ? 'No completed quests yet.' : 'No active quests yet.'}</p>}
          <ul className="quest-result-list">
            {shown?.map((quest) => (
              <li key={quest.id}>
                <Link className="quest-result" to={`/quests/${quest.id}`}>
                  <span className="quest-marker" aria-hidden="true">{quest.completed_at ? '✓' : ''}</span>
                  <span><strong>{quest.title}</strong><small>{quest.due_at ? dateFormat.format(new Date(quest.due_at)) : 'No deadline'}</small></span>
                  {!quest.completed_at && quest.due_at && <span className={`quest-badge ${deadlineLabel(quest.due_at) === 'Overdue' ? 'quest-late' : ''}`}>{deadlineLabel(quest.due_at)}</span>}
                  <span className="quest-xp">+{rewards[quest.difficulty]} XP</span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
        {editor}
      </div>
    </>
  )
}

export function QuestScreens(props: Access) {
  const [revision, setRevision] = useState(0)
  // Mutations navigate with a flag to refresh the board even when the editor changes.
  const location = useLocation()
  useEffect(() => {
    if (location.state?.questChanged) setRevision((value) => value + 1)
  }, [location.key, location.state])
  return (
    <QuestBoard {...props} revision={revision} editor={
      <Routes>
        <Route index element={null} />
        <Route path="new" element={<QuestForm {...props} key="new" />} />
        <Route path=":questId" element={<SelectedQuest key={location.key} {...props} mode="view" />} />
        <Route path=":questId/edit" element={<SelectedQuest key={location.key} {...props} mode="edit" />} />
        <Route path="*" element={<p role="alert">Quest not found.</p>} />
      </Routes>
    } />
  )
}
