import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'
import { ApiError } from '../../shared/api/client'
import { useApiRequest } from '../../shared/hooks/useApiRequest'
import { getPreferences, putPreferences, type Preferences } from './preferencesApi'
import './appearance.css'

const defaults: Preferences = { theme: 'classic', motion: 'system', cosmetic: 'none' }

type PreferenceActions = {
  preferences: Preferences
  ready: boolean
  saving: boolean
  error?: string
  retry: () => void
  save: (changes: Partial<Preferences>) => Promise<boolean>
}

const Context = createContext<PreferenceActions | null>(null)

export function useAccountPreferences() {
  const context = useContext(Context)
  if (!context) throw new Error('AccountPreferences must wrap signed-in screens.')
  return context
}

export function AccountPreferences({ token, onUnauthorized, children }: {
  token: string
  onUnauthorized: () => void
  children: ReactNode
}) {
  const load = useCallback((signal: AbortSignal) => getPreferences(token, signal), [token])
  const { data, error, retry } = useApiRequest(load, onUnauthorized, 'Couldn’t load settings.')
  const [saved, setSaved] = useState<Preferences>()
  const [saving, setSaving] = useState(false)
  const pending = useRef(false)
  const preferences = saved ?? data ?? defaults

  async function save(changes: Partial<Preferences>) {
    if (!data || pending.current) return false
    // Serialize writes because the API saves the entire preferences record.
    pending.current = true
    setSaving(true)
    try {
      setSaved(await putPreferences(token, { ...preferences, ...changes }))
      return true
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 401) onUnauthorized()
      return false
    } finally {
      pending.current = false
      setSaving(false)
    }
  }

  return (
    <Context.Provider value={{ preferences, ready: Boolean(data), saving, error, retry, save }}>
      <div className="account-appearance" data-theme={preferences.theme} data-motion={preferences.motion}
        data-cosmetic={preferences.cosmetic}>
        {children}
      </div>
    </Context.Provider>
  )
}
