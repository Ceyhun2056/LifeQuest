import { Link } from 'react-router-dom'
import type { Achievement } from './achievementApi'
import { achievementArt } from './badgeArt'
import './unlockNotice.css'

export function UnlockNotice({ badges, onDismiss }: {
  badges: Achievement[]
  onDismiss: (id: string) => void
}) {
  return (
    <>
      <span className="sr-only" role="status">
        {badges.map(({ title }) => `Achievement unlocked: ${title}.`).join(' ')}
      </span>
      {badges.length > 0 && <aside className="unlock-notices" aria-label="Achievement notifications">
        {badges.map(({ id, title }) => (
          <article className="panel unlock-notice" key={id}>
            <span className="unlock-art">
              <img src={achievementArt(id)} width={44} height={44} alt="" />
              <span aria-hidden="true">✦</span>
            </span>
            <div>
              <p>Achievement unlocked</p>
              <strong>{title}</strong>
              <Link to={`/achievements?badge=${encodeURIComponent(id)}`} aria-label={`View badge ${title}`}>View badge</Link>
            </div>
            <button type="button" className="unlock-dismiss" aria-label={`Dismiss ${title} notification`}
              onClick={() => onDismiss(id)}>×</button>
          </article>
        ))}
      </aside>}
    </>
  )
}
