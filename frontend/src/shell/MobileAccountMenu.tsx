import { useEffect, useId, useRef, useState } from 'react'
import { Link } from 'react-router-dom'

type Props = {
  portrait: string
  signingOut: boolean
  onSignOut: () => Promise<void>
}

export function MobileAccountMenu({ portrait, signingOut, onSignOut }: Props) {
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const container = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)

  useEffect(() => {
    if (!open) return

    function dismissOnOutsidePress(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) setOpen(false)
    }

    document.addEventListener('pointerdown', dismissOnOutsidePress)
    return () => document.removeEventListener('pointerdown', dismissOnOutsidePress)
  }, [open])

  return (
    <div className="mobile-account-menu" ref={container}
      onBlur={(event) => {
        if (event.relatedTarget instanceof Node && !event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !open) return
        event.stopPropagation()
        setOpen(false)
        trigger.current?.focus()
      }}>
      <button type="button" ref={trigger} className="avatar mobile-account-trigger"
        aria-label="Account menu" aria-expanded={open} aria-controls={panelId}
        onClick={() => setOpen((previous) => !previous)}>
        <img src={portrait} alt="" />
      </button>
      {/* A disclosure keeps the links and button in the browser's normal tab order. */}
      <div id={panelId} hidden={!open} className="panel mobile-account-panel">
        <Link className="button" to="/settings" onClick={() => setOpen(false)}>Settings</Link>
        <Link className="button" to="/character" onClick={() => setOpen(false)}>Choose character</Link>
        <button type="button" className="button account-sign-out" disabled={signingOut} onClick={onSignOut}>
          {signingOut ? 'Signing out…' : 'Sign out'}
        </button>
      </div>
    </div>
  )
}
