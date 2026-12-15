import { useCallback } from 'react'
import { Link, useParams } from 'react-router-dom'
import { useApiRequest } from '../../shared/hooks/useApiRequest'
import { ScreenTitle } from '../../shared/ui/ScreenTitle'
import { DraftEditor } from '../drafts/DraftEditor'
import { getQuestlineTemplates } from './templatesApi'

export function QuestlineTemplates({ token, onUnauthorized }: { token: string; onUnauthorized: () => void }) {
  const { templateId } = useParams()
  const load = useCallback((signal: AbortSignal) => getQuestlineTemplates(token, signal), [token])
  const { data, error, retry } = useApiRequest(load, onUnauthorized, 'Couldn’t load questline templates.')
  const template = data?.find(({ id }) => id === templateId)
  if (template) return <DraftEditor key={template.id} token={token} onUnauthorized={onUnauthorized} template={template} />

  return (
    <>
      <ScreenTitle title="Questline templates" description="Start with a plan you can edit before saving."
        action={<Link className="button" to="/questlines">Back to questlines</Link>} />
      {error ? <div className="quest-actions"><p role="alert">{error}</p><button className="button" onClick={retry}>Try again</button></div>
        : !data && <p role="status">Loading templates…</p>}
      {data && templateId && <p role="alert">That template is unavailable. Choose a template below.</p>}
      <div className="line-template-grid">
        {data?.map((entry) => (
          <article className="panel line-card line-template" key={entry.id}>
            <h2>{entry.title}</h2><p className="line-goal">{entry.goal}</p>
            <ol>{entry.quests.map((quest) => <li key={quest.title}>{quest.title}{quest.milestone && <small>Milestone</small>}</li>)}</ol>
            <Link className="button button-primary" to={`/questlines/templates/${entry.id}`}
              aria-label={`Use template: ${entry.title}`}>Use template</Link>
          </article>
        ))}
      </div>
    </>
  )
}
