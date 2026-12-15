import type { ReactNode } from 'react'

export function ScreenTitle({ title, description, action }: { title: string; description?: string; action?: ReactNode }) {
  return (
    <header className="screen-title">
      <div><h1>{title}</h1>{description && <p>{description}</p>}</div>
      {action}
    </header>
  )
}
