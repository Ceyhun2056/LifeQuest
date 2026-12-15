import { TrailEmptyState } from '../../shared/ui/TrailEmptyState'
import { ApiError } from '../../shared/api/client'
import { useCallback, useEffect, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Route, Routes, useLocation, useNavigate, useParams } from 'react-router-dom'
import { deleteQuest, getQuest, listQuests, saveQuest, type Difficulty, type Quest, type QuestFields, type Repeat } from './questApi'
import { useQuestCompletion, type QuestCompletionControls } from './useQuestCompletion'
import { deadlineLabel, rewards } from './questPresentation'
import { useApiRequest } from '../../shared/hooks/useApiRequest'
import scrollIcon from './quest-scroll.svg'
import './quests.css'

const difficulties: Difficulty[] = ['easy', 'medium', 'hard']
const dateFormat = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'short' })

function errorText(error: unknown, fallback: string) {
  if (error instanceof ApiError) {
    if (error.status === 404) return 'Quest not found.'
    if (error.status === 422) return 'Check the quest fields and try again.'
  }
  return fallback
}

function localDeadline(dueAt: string) {
  const value = new Date(dueAt)
  const local = new Date(value.getTime() - value.getTimezoneOffset() * 60_000)
  return local.toISOString().slice(0, 16)
}

function QuestForm({ quest, token, onUnauthorized }: { quest?: Quest; token: string; onUnauthorized: () => void }) {
  const navigate = useNavigate()
  const canRepeat = quest?.questline_id == null && !quest?.completed_at
  const [repeat, setRepeat] = useState<Repeat | null>(quest?.repeat ?? null)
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
    if (repeat && !due) {
      setError('Choose a deadline for a recurring quest.')
      return
    }
    const milestone = fields.has('milestone')
    const originalDue = quest?.due_at ?? null
    const dueAt = due ? (originalDue && due === localDeadline(originalDue) ? originalDue : new Date(due).toISOString()) : null
    const payload: Partial<QuestFields> = quest
      ? {
          ...(title !== quest.title && { title }),
          ...(description !== quest.description && { description }),
          ...(difficulty !== quest.difficulty && { difficulty }),
          ...(dueAt !== originalDue && { due_at: dueAt }),
          ...(canRepeat && repeat !== (quest.repeat ?? null) && { repeat }),
          ...(quest.questline_id !== null && milestone !== Boolean(quest.milestone) && { milestone }),
        }
      : { title, description, difficulty, due_at: dueAt, repeat }
    setPending(true)
    setError('')
    try {
      await saveQuest(token, payload, quest?.id)
      navigate(quest ? `/quests/${quest.id}` : '/quests', { replace: true, state: { questChanged: true } })
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onUnauthorized()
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
          <label>Deadline<input name="deadline" type="datetime-local" required={Boolean(repeat)} defaultValue={quest?.due_at ? localDeadline(quest.due_at) : ''} /></label>
          <fieldset>
            <legend>Difficulty</legend>
            <div className="quest-actions">
              {difficulties.map((value) => (
                <button key={value} type="button" className={`button quest-difficulty ${difficulty === value ? 'button-primary' : ''}`}
                  aria-pressed={difficulty === value} onClick={() => setDifficulty(value)}>{value}</button>
              ))}
            </div>
          </fieldset>
          {canRepeat && <fieldset>
            <legend>Repeat</legend>
            <div className="quest-actions">
              {([null, 'daily', 'weekly'] as const).map((value) => <button key={value ?? 'none'} type="button"
                className={`button ${repeat === value ? 'button-primary' : ''}`} aria-pressed={repeat === value}
                onClick={() => setRepeat(value)}>{value === 'daily' ? 'Daily' : value === 'weekly' ? 'Weekly' : 'Never'}</button>)}
            </div>
            {repeat && <p>The next occurrence appears when you complete this quest.</p>}
          </fieldset>}
          {quest?.questline_id != null && <label className="milestone-control">
            <input type="checkbox" name="milestone" defaultChecked={quest.milestone} /> Mark as a milestone
          </label>}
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

function QuestDetails({ quest, token, onUnauthorized, completion }: Access & { quest: Quest; completion: QuestCompletionControls }) {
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
      if (cause instanceof ApiError && cause.status === 401) onUnauthorized()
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
        {quest.repeat && <div><dt>Repeat</dt><dd className="quest-difficulty">{quest.repeat}</dd></div>}
        {quest.milestone && <div><dt>Questline step</dt><dd>Milestone</dd></div>}
        <div><dt>Difficulty</dt><dd className="quest-difficulty">{quest.difficulty}</dd></div>
        <div><dt>Reward</dt><dd>+{rewards[quest.difficulty]} XP</dd></div>
      </dl>
      <div className="quest-actions">
        {!quest.completed_at && <CompleteQuestButton quest={quest} completion={completion} />}
        <Link className="button" to={`/quests/${quest.id}/edit`}>Edit quest</Link>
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

function CompleteQuestButton({ quest, completion }: { quest: Quest; completion: QuestCompletionControls }) {
  return (
    <button type="button" className="button button-mint quest-complete-button"
      aria-label={`Mark "${quest.title}" complete`} disabled={completion.pendingId !== undefined}
      onClick={() => completion.complete(quest.id)}>
      {completion.pendingId === quest.id ? 'Saving…' : 'Mark complete'}
    </button>
  )
}

function SelectedQuest({ mode, token, onUnauthorized, revision, completion }: Access & {
  mode: 'view' | 'edit'
  revision: number
  completion: QuestCompletionControls
}) {
  const { questId = '' } = useParams()
  const load = useCallback((signal: AbortSignal) => getQuest(token, questId, signal), [token, questId])
  const { data, error, retry } = useApiRequest(load, onUnauthorized, 'Couldn’t load this quest.', revision, errorText)
  if (error) {
    return <section className="panel quest-editor"><p role="alert">{error}</p><button className="button" onClick={retry}>Try again</button></section>
  }
  if (!data) return <p role="status">Loading quest…</p>
  if (mode === 'edit') return <QuestForm key={data.id} quest={data} token={token} onUnauthorized={onUnauthorized} />
  return <QuestDetails key={data.id} quest={data} token={token} onUnauthorized={onUnauthorized} completion={completion} />
}

function QuestBoard({ token, onUnauthorized, editor, revision, completion }: Access & {
  editor: ReactNode
  revision: number
  completion: ReturnType<typeof useQuestCompletion>
}) {
  const [completed, setCompleted] = useState(false)
  const [sortByDeadline, setSortByDeadline] = useState(false)
  const load = useCallback((signal: AbortSignal) => listQuests(token, signal), [token])
  const { data, error, retry } = useApiRequest(load, onUnauthorized, 'Couldn’t load your quests.', revision, errorText)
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
      <div role="status" className={completion.notice ? 'quest-completion-notice' : 'sr-only'}>{completion.notice}</div>
      {completion.error && <p role="alert" className="quest-error quest-completion-notice">{completion.error}</p>}
      <div className="quest-screen-grid">
        <section className="panel quest-results" aria-labelledby="quest-results-title">
          <div className="quest-results-heading">
            <h2 id="quest-results-title">{completed ? 'Completed quests' : 'Active quests'}</h2>
            <button type="button" className="button" aria-pressed={sortByDeadline} onClick={() => setSortByDeadline((previous) => !previous)}>Sort by deadline</button>
          </div>
          {error && <div className="quest-actions"><p role="alert">{error}</p><button className="button" onClick={retry}>Try again</button></div>}
          {!data && !error && <p role="status">Loading quests…</p>}
          {shown?.length === 0 && <TrailEmptyState>{completed ? 'No completed quests yet.' : 'No active quests yet.'}</TrailEmptyState>}
          <ul className="quest-result-list">
            {shown?.map((quest) => (
              <li key={quest.id} className="quest-result-row">
                <Link className="quest-result" to={`/quests/${quest.id}`}>
                  <span className="quest-marker" aria-hidden="true">{quest.completed_at ? '✓' : ''}</span>
                  <span><strong>{quest.title}</strong><small>{quest.due_at ? dateFormat.format(new Date(quest.due_at)) : 'No deadline'}</small></span>
                  {!quest.completed_at && quest.due_at && <span className={`quest-badge ${deadlineLabel(quest.due_at) === 'Overdue' ? 'quest-late' : ''}`}>{deadlineLabel(quest.due_at)}</span>}
                  <span className="quest-xp">+{rewards[quest.difficulty]} XP</span>
                </Link>
                {!quest.completed_at && <CompleteQuestButton quest={quest} completion={completion} />}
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
  const completion = useQuestCompletion(props.token, props.onUnauthorized, () => setRevision((value) => value + 1))
  // Create, edit, and delete navigate with a flag to refresh the shared quest list.
  const location = useLocation()
  useEffect(() => {
    if (location.state?.questChanged) setRevision((value) => value + 1)
  }, [location.key, location.state])
  return (
    <QuestBoard {...props} revision={revision} completion={completion} editor={
      <Routes>
        <Route index element={null} />
        <Route path="new" element={<QuestForm {...props} key="new" />} />
        <Route path=":questId" element={<SelectedQuest key={location.key} {...props} mode="view" revision={revision} completion={completion} />} />
        <Route path=":questId/edit" element={<SelectedQuest key={location.key} {...props} mode="edit" revision={revision} completion={completion} />} />
        <Route path="*" element={<p role="alert">Quest not found.</p>} />
      </Routes>
    } />
  )
}
