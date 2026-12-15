import type { ReactNode } from 'react'
import campfire from '../../assets/journal/campfire.svg'

export function TrailEmptyState({ children, action }: { children: ReactNode; action?: ReactNode }) {
  return (
    <div className="trail-empty">
      <img src={campfire} alt="" width={64} height={64} />
      <p>{children}</p>
      {action}
    </div>
  )
}
