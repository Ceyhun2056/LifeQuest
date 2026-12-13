import { ApiError } from '../../shared/api/client'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { createQuestline } from '../questlines/questlineApi'
import { type Difficulty } from '../quests/questApi'
import { generateDraft, sampleDraft, type DraftQuest, type QuestlineDraft } from './draftApi'
import type { QuestlineTemplate } from '../questlines/templatesApi'
import './drafts.css'

declare const __LIVE_DRAFTS__: boolean
type EditableQuest = DraftQuest & { key: number }
type EditableDraft = Omit<QuestlineDraft, 'quests'> & { quests: EditableQuest[]; source: 'ai' | 'sample' | 'template' }

const goals = ['Prepare for my statistics exam', 'Finish my programming project', 'Build a weekly study routine']
const emptyQuest: DraftQuest = { title: '', due_date: '', description: '', difficulty: 'medium' }

function templateDraft(template: QuestlineTemplate): EditableDraft {
  return {
    title: template.title,
    goal: template.goal,
    source: 'template',
    quests: template.quests.map((quest, key) => ({
      ...quest, key, description: quest.description ?? '', due_date: quest.due_at?.slice(0, 10) ?? '',
    })),
  }
}

export function DraftEditor({ token, onUnauthorized, template }: {
  token: string
  onUnauthorized: () => void
  template?: QuestlineTemplate
}) {
  const navigate = useNavigate()
  const [goal, setGoal] = useState('')
  const [targetDate, setTargetDate] = useState('')
  const [draft, setDraft] = useState(() => template ? templateDraft(template) : undefined)
  const [generating, setGenerating] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const request = useRef<AbortController | null>(null)
  const nextKey = useRef(template?.quests.length ?? 0)
  const heading = useRef<HTMLHeadingElement>(null)
  const reviewing = Boolean(draft)

  useEffect(() => () => request.current?.abort(), [])
  useEffect(() => { heading.current?.focus() }, [reviewing])

  function review(result: QuestlineDraft, sample = false) {
    setError('')
    setDraft({ ...result, source: sample ? 'sample' : 'ai', quests: result.quests.map((quest) => ({ ...quest, key: nextKey.current++ })) })
  }

  function cancelGeneration() {
    request.current?.abort()
    request.current = null
    setGenerating(false)
  }

  async function generate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!__LIVE_DRAFTS__ || request.current) return
    const cleanGoal = goal.trim()
    if (!cleanGoal) {
      setError('Enter a goal to generate a draft.')
      return
    }
    const controller = new AbortController()
    request.current = controller
    setError('')
    setGenerating(true)
    try {
      const result = await generateDraft(token, cleanGoal, targetDate, controller.signal)
      if (!controller.signal.aborted) review(result)
    } catch (exception) {
      if (controller.signal.aborted) return
      if (exception instanceof ApiError && exception.status === 401) onUnauthorized()
      else if (exception instanceof ApiError && exception.status === 422) {
        setError('Check your goal and choose a target date of today or later.')
      } else {
        setError('The draft request failed. Try again or open the sample draft.')
      }
    } finally {
      if (request.current === controller) {
        request.current = null
        setGenerating(false)
      }
    }
  }

  function updateQuest(key: number, fields: Partial<DraftQuest>) {
    setDraft((previous) => previous && ({
      ...previous,
      quests: previous.quests.map((quest) => quest.key === key ? { ...quest, ...fields } : quest),
    }))
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!draft || saving) return
    setError('')
    if (!draft.title.trim() || !draft.quests.length || draft.quests.some((quest) => !quest.title.trim())) {
      setError('Enter a questline title and a title for each quest.')
      return
    }
    const quests = draft.quests.map(({ title, description, difficulty, due_date, milestone }) => ({
      title: title.trim(),
      description: description.trim() || null,
      difficulty,
      milestone: milestone ?? false,
      due_at: due_date ? new Date(`${due_date}T23:59:00`).toISOString() : null,
    }))
    setSaving(true)
    try {
      const saved = await createQuestline(token, { title: draft.title.trim(), goal: draft.goal }, [], quests)
      navigate(`/questlines/${saved.id}`, { replace: true })
    } catch (exception) {
      if (exception instanceof ApiError && exception.status === 401) onUnauthorized()
      else setError('Couldn’t confirm the save. Check your questlines before retrying.')
    } finally {
      setSaving(false)
    }
  }

  if (draft) return (
    <>
      <header className="screen-title draft-heading">
        <div>
          <h1 ref={heading} tabIndex={-1}>{template ? 'Review questline template' : draft.source === 'sample' ? 'Review sample draft' : 'Review AI draft'}</h1>
          <p>Edit the suggestions before saving them as active quests.</p>
        </div>
        <button className="button button-primary" type="submit" form="draft-review" disabled={saving || !draft.quests.length}>
          {saving ? 'Saving…' : `Save questline · ${draft.quests.length} ${draft.quests.length === 1 ? 'quest' : 'quests'}`}
        </button>
      </header>
      <form id="draft-review" className="quest-fields" onSubmit={save}>
        {error && <p className="draft-error" role="alert">{error}</p>}
        <fieldset className={`draft-review-fields${draft.source === 'ai' ? ' draft-live-result' : ''}`} disabled={saving}>
          <label className="draft-title-field">Questline title
            <input required maxLength={200} value={draft.title}
              onChange={(event) => setDraft({ ...draft, title: event.target.value })} />
          </label>
          {template && <label className="draft-title-field">Goal description
            <textarea maxLength={1500} value={draft.goal} onChange={(event) => setDraft({ ...draft, goal: event.target.value })} />
          </label>}
          {draft.quests.map((quest, index) => (
            <section className="panel draft-step" aria-label={`Quest ${index + 1}`} key={quest.key}>
              <span className="draft-number" aria-hidden="true">{index + 1}</span>
              <label>Quest title<input required maxLength={200} value={quest.title}
                onChange={(event) => updateQuest(quest.key, { title: event.target.value })} /></label>
              <label>Deadline<input type="date" max="9999-12-31" value={quest.due_date}
                onChange={(event) => updateQuest(quest.key, { due_date: event.target.value })} /></label>
              <label>Difficulty<select value={quest.difficulty}
                onChange={(event) => updateQuest(quest.key, { difficulty: event.target.value as Difficulty })}>
                <option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option>
              </select></label>
              <button type="button" className="button" aria-label={`Remove quest ${index + 1}`}
                onClick={() => setDraft({ ...draft, quests: draft.quests.filter(({ key }) => key !== quest.key) })}>Remove</button>
              {template && <label className="draft-description milestone-control">
                <input type="checkbox" checked={Boolean(quest.milestone)}
                  onChange={(event) => updateQuest(quest.key, { milestone: event.target.checked })} /> Mark as a milestone
              </label>}
              <details className="draft-description">
                <summary>Description</summary>
                <label>Quest description<textarea rows={2} value={quest.description} maxLength={1000}
                  onChange={(event) => updateQuest(quest.key, { description: event.target.value })} /></label>
              </details>
            </section>
          ))}
          {!draft.quests.length && <p>Add a quest to save this questline.</p>}
          <div className="quest-actions">
            <button type="button" className="button" onClick={() => setDraft({
              ...draft, quests: [...draft.quests, { ...emptyQuest, key: nextKey.current++ }],
            })}>+ Add quest</button>
            {template ? <Link className="button" to="/questlines/templates">Back to templates</Link>
              : <button type="button" className="button" onClick={() => { setDraft(undefined); setError('') }}>Back to goal</button>}
          </div>
        </fieldset>
      </form>
    </>
  )

  return (
    <>
      <header className="screen-title draft-heading">
        <div>
          <h1 ref={heading} tabIndex={-1}>Generate questline</h1>
          <p>{__LIVE_DRAFTS__ ? 'Describe a goal to get an editable draft.' : 'Try the editor with an editable sample draft.'}</p>
        </div>
      </header>
      <div className="draft-grid">
        <form className="panel draft-card quest-fields" onSubmit={generate}>
          <h2>{generating ? 'Creating your draft…' : error ? 'Couldn’t create the draft' : 'What is your goal?'}</h2>
          <fieldset className="draft-goal-fields" disabled={generating}>
            <label>Goal<textarea rows={3} name="goal" required={__LIVE_DRAFTS__} maxLength={1500} value={goal}
              onChange={(event) => setGoal(event.target.value)} /></label>
            {__LIVE_DRAFTS__ && <label className="draft-date-field">Target date (optional)
              <input type="date" value={targetDate} min={new Date().toISOString().slice(0, 10)}
                onChange={(event) => setTargetDate(event.target.value)} />
            </label>}
          </fieldset>
          {error && <p className="draft-error" role="alert">{error}</p>}
          {generating && <p className="draft-status draft-pending" role="status">
            <svg className="draft-quill" viewBox="0 0 24 24" aria-hidden="true" shapeRendering="crispEdges">
              <path fill="currentColor" d="M22 2h-5v2h-4v2h-3v3H8v4H6v5H4v2H2v2h2v-2h3v-2h4v-3h4v-4h4V7h3z" />
              <path fill="var(--color-card)" d="M16 7h2V5h-2zm-3 4h2V9h-2zm-3 4h2v-2h-2z" />
            </svg>
            <span>Creating your draft…</span>
          </p>}
          <div className="quest-actions">
            {generating ? <button type="button" className="button" onClick={cancelGeneration}>Cancel</button> : <>
              {__LIVE_DRAFTS__ && <button type="submit" className="button button-primary">{error ? 'Try again' : 'Generate draft'}</button>}
              <button type="button" className={`button${__LIVE_DRAFTS__ ? '' : ' button-primary'}`}
                onClick={() => review(sampleDraft(goal), true)}>Open sample draft</button>
              <Link className="button" to="/questlines">Back to questlines</Link>
            </>}
          </div>
        </form>
        <aside className="panel draft-examples">
          <h2>Example goals</h2>
          <p>Start with one and edit it to fit.</p>
          {goals.map((example) => <button key={example} type="button" className="button" disabled={generating}
            onClick={() => setGoal(example)}>{example}</button>)}
        </aside>
      </div>
    </>
  )
}
