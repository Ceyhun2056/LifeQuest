import { SuggestedQuests } from '../suggestions/SuggestedQuests'
import { useCallback, useState, type FormEvent, type ReactNode } from 'react'
import { Link, Route, Routes, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { listQuests, QuestApiError, type Quest } from '../quests/questApi'
import { useQuestRequest } from '../quests/useQuestRequest'
import { createQuestline, getQuestline, listQuestlines, type Questline, type QuestlineDetail } from './questlineApi'
import willowTrailMap from './willow-trail-map.svg'
import './questlines.css'

type Session = { token: string; onUnauthorized: () => void }
type StepState = 'completed' | 'current' | 'upcoming'

const stepLabels = { completed: 'Completed', current: 'Current quest', upcoming: 'Upcoming' }
const mapPoints = [[9.8, 80.7], [26.3, 67.2], [45, 51.1], [63.2, 39.2], [87.6, 14.6]]
const dateFormat = new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })

function errorText(error: unknown, fallback: string) {
  if (error instanceof QuestApiError) {
    if (error.status === 404) return 'Questline or selected quest not found.'
    if (error.status === 409) return 'A selected quest already belongs to a questline. Reload and choose again.'
    if (error.status === 422) return 'Check the questline fields and try again.'
  }
  return fallback
}

function Heading({ title, description, actions }: { title: string; description?: string; actions?: ReactNode }) {
  return (
    <header className="screen-title questline-heading">
      <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
      {actions && <div className="quest-actions">{actions}</div>}
    </header>
  )
}

function RequestStatus({ error, retry }: { error?: string; retry: () => void }) {
  return error ? (
    <div className="quest-actions">
      <p className="quest-error" role="alert">{error}</p>
      <button type="button" className="button" onClick={retry}>Try again</button>
    </div>
  ) : <p role="status">Loading…</p>
}

function Progress({ questline }: { questline: Questline }) {
  return <p className="line-progress">{questline.completed_quests} of {questline.total_quests} complete</p>
}

function QuestlineOverview({ token, onUnauthorized }: Session) {
  const load = useCallback(async (signal: AbortSignal) => {
    const questlines = await listQuestlines(token, signal)
    const previews = new Map<number, Quest[]>()
    if (questlines.some((line) => line.total_quests > 0)) {
      const quests = await listQuests(token, signal)
      for (const quest of quests) {
        if (quest.questline_id === null) continue
        const group = previews.get(quest.questline_id) ?? []
        group.push(quest)
        previews.set(quest.questline_id, group)
      }
      for (const group of previews.values()) {
        group.sort((a, b) => (a.position ?? 0) - (b.position ?? 0))
      }
    }
    return { questlines, previews }
  }, [token])
  const { data, error, retry } = useQuestRequest(load, onUnauthorized, 'Couldn’t load your questlines.')

  return (
    <>
      <Heading title="Questlines" description="Group related quests around a goal." actions={<>
        <Link className="button" to="/questlines/generate">Generate with AI</Link>
        <Link className="button button-primary" to="/questlines/new">+ New questline</Link>
      </>} />
      {!data && <RequestStatus error={error} retry={retry} />}
      {data?.questlines.length === 0 && <div className="panel line-card"><p>Create a questline to start tracking a goal.</p></div>}
      <div className="line-grid">
        {data?.questlines.map((line) => {
          const preview = data.previews.get(line.id)?.slice(0, 2)
          return (
            <article className="panel line-card" key={line.id}>
              <h2>{line.title}</h2>
              {line.goal && <p className="line-goal">{line.goal}</p>}
              <progress className="meter" aria-label={`${line.title} progress`} value={line.completed_quests} max={line.total_quests || 1} />
              <Progress questline={line} />
              {preview && <ul className="line-preview">
                {preview.map((quest) => <li key={quest.id}><span>{quest.title}</span><small>{quest.completed_at ? 'Done' : 'Active'}</small></li>)}
              </ul>}
              <Link className="button" to={`/questlines/${line.id}`} aria-label={`Open questline: ${line.title}`}>Open questline</Link>
            </article>
          )
        })}
      </div>
    </>
  )
}

function NewQuestline({ token, onUnauthorized }: Session) {
  const navigate = useNavigate()
  const load = useCallback(async (signal: AbortSignal) => (
    (await listQuests(token, signal)).filter((quest) => quest.questline_id === null)
  ), [token])
  const { data: quests, error, retry } = useQuestRequest(load, onUnauthorized, 'Couldn’t load your available quests.')
  const [selected, setSelected] = useState<number[]>([])
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')

  function toggleQuest(id: number) {
    setSelected((ids) => ids.includes(id) ? ids.filter((selectedId) => selectedId !== id) : [...ids, id])
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (saving || !quests) return
    const form = new FormData(event.currentTarget)
    const title = String(form.get('title')).trim()
    if (!title) {
      setSaveError('Enter a title for the questline.')
      return
    }
    setSaving(true)
    setSaveError('')
    try {
      const line = await createQuestline(token, { title, goal: String(form.get('goal')).trim() || null }, selected)
      navigate(`/questlines/${line.id}`, { replace: true })
    } catch (error) {
      if (error instanceof QuestApiError && error.status === 401) onUnauthorized()
      else setSaveError(errorText(error, 'Couldn’t create the questline. Try again.'))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <Heading title="New questline" description="Create a goal and choose its first quests." />
      <form className="panel quest-fields line-form" onSubmit={submit}>
        <label>Title<input name="title" required maxLength={200} placeholder="Prepare for Statistics" /></label>
        <label>Goal description<textarea name="goal" rows={2} placeholder="What do you want to achieve?" /></label>
        <fieldset className="line-picker" disabled={saving}>
          <legend>Add existing quests</legend>
          {!quests && <RequestStatus error={error} retry={retry} />}
          {quests?.length === 0 && <p>No unassigned quests yet. You can create the questline without quests.</p>}
          {quests?.map((quest) => (
            <label key={quest.id}>
              <input type="checkbox" checked={selected.includes(quest.id)} onChange={() => toggleQuest(quest.id)} />
              <span>{quest.title}</span>
              {selected.includes(quest.id) && <small>Step {selected.indexOf(quest.id) + 1}</small>}
            </label>
          ))}
        </fieldset>
        {saveError && <p className="quest-error" role="alert">{saveError}</p>}
        <div className="quest-actions quest-form-actions">
          <Link className="button" to="/questlines">Cancel</Link>
          <button className="button button-primary" disabled={saving || !quests}>
            {saving ? 'Creating…' : 'Create questline'}
          </button>
        </div>
      </form>
    </>
  )
}

function getStepState(quest: Quest, next?: Quest): StepState {
  if (quest.completed_at) return 'completed'
  return quest.id === next?.id ? 'current' : 'upcoming'
}

function TrailMap({ quests, next }: { quests: Quest[]; next?: Quest }) {
  return (
    <figure className="panel line-map">
      <div className="line-map-art">
        <img src={willowTrailMap} alt="" width={682} height={453} />
        <span className="line-map-title">Willow Trail</span>
        <ol aria-hidden="true">
          {quests.map((quest, index) => (
            <li className={`line-marker ${getStepState(quest, next)}`} key={quest.id}
              style={{ left: `${mapPoints[index][0]}%`, top: `${mapPoints[index][1]}%` }}>
              {index + 1}
            </li>
          ))}
        </ol>
      </div>
      <ul className="line-legend">
        {Object.entries(stepLabels).map(([state, label]) => <li key={state} className={state}>{label}</li>)}
      </ul>
    </figure>
  )
}

function QuestlineSteps({ line, next }: { line: QuestlineDetail; next?: Quest }) {
  return (
    <section className="panel line-card" aria-labelledby="line-step-heading">
      <div className="line-steps-heading"><h2 id="line-step-heading">Questline steps</h2><Progress questline={line} /></div>
      {line.quests.length === 0 && <p className="line-goal">This questline doesn’t have any quests yet.</p>}
      <ol className="line-steps">
        {line.quests.map((quest, index) => {
          const state = getStepState(quest, next)
          return (
            <li className={state} key={quest.id}>
              <span className={`line-marker ${state}`} aria-hidden="true">{index + 1}</span>
              <div>
                <strong>{quest.title}</strong>
                {quest.due_at && <time dateTime={quest.due_at}>{dateFormat.format(new Date(quest.due_at))}</time>}
              </div>
              <small className="line-state">{stepLabels[state]}</small>
              {state === 'current' && <Link className="button button-primary" to={`/quests/${quest.id}`}>Open quest</Link>}
            </li>
          )
        })}
      </ol>
    </section>
  )
}

function QuestlineView({ token, onUnauthorized }: Session) {
  const { lineId = '' } = useParams()
  const [params] = useSearchParams()
  const load = useCallback((signal: AbortSignal) => getQuestline(token, lineId, signal), [token, lineId])
  const { data: line, error, retry } = useQuestRequest(load, onUnauthorized, 'Couldn’t load this questline.', 0, errorText)
  const next = line?.quests.find((quest) => !quest.completed_at)
  const canShowMap = !!line?.quests.length && line.quests.length <= mapPoints.length
  const view = params.get('view')
  const map = canShowMap && view !== 'list'

  return (
    <>
      <Heading title={line?.title ?? 'Questline'} description={line?.goal || undefined} actions={<>
        {canShowMap && <>
          <Link className="button line-map-action-desktop" to={map ? '?view=list' : '?view=map'}>{map ? 'List view' : 'Map view'}</Link>
          <Link className="button line-map-action-mobile" to={view === 'map' ? '?view=list' : '?view=map'}>{view === 'map' ? 'List view' : 'Map view'}</Link>
        </>}
        {line && <Link className="button" to={`/questlines/${line.id}/suggestions`}>View suggested quests</Link>}
        <Link className="button" to="/questlines">Back to questlines</Link>
      </>} />
      {line ? <>
        <div className={map ? `line-detail-grid${view === 'map' ? ' line-show-map' : ''}` : undefined}>
          {map && <TrailMap quests={line.quests} next={next} />}
          <QuestlineSteps line={line} next={next} />
        </div>
        {map && next && <section className="panel line-next">
          <div><p className="line-progress">Next step</p><h2>{next.title}</h2></div>
          <Link className="button button-primary" to={`/quests/${next.id}`}>Open quest</Link>
        </section>}
      </> : <RequestStatus error={error} retry={retry} />}
    </>
  )
}

export function QuestlineScreens(props: Session) {
  return (
    <Routes>
      <Route index element={<QuestlineOverview {...props} />} />
      <Route path="new" element={<NewQuestline {...props} />} />
      <Route path=":lineId" element={<QuestlineView {...props} />} />
      <Route path=":lineId/suggestions" element={<SuggestedQuests {...props} />} />
      <Route path="*" element={<Heading title="Questline not found" actions={<Link className="button" to="/questlines">Back to questlines</Link>} />} />
    </Routes>
  )
}
