import { useCallback, useEffect, useState } from 'react'
import type { Avatar } from '../character/avatar'
import type { AccountSession } from './accountApi'

export function useAccountSession() {
  const [session, setSession] = useState<AccountSession | null>(null)

  // Keep expiration tied to the in-memory session used by protected views.
  useEffect(() => {
    if (!session) return
    const timeout = window.setTimeout(() => setSession(null), Math.max(0, session.expiresAt - Date.now()))
    return () => window.clearTimeout(timeout)
  }, [session])

  const clearSession = useCallback(() => setSession(null), [])
  function saveAvatar(avatar: Avatar) {
    setSession((current) => current && { ...current, account: { ...current.account, avatar } })
  }

  return { session, setSession, clearSession, saveAvatar }
}
