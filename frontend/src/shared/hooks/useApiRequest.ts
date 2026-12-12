import { useCallback, useEffect, useState } from 'react'
import { ApiError } from '../api/client'

const fallbackError = (_error: unknown, message: string) => message

export function useApiRequest<T>(
  load: (signal: AbortSignal) => Promise<T>,
  onUnauthorized: () => void,
  fallback: string,
  revision = 0,
  describeError: (error: unknown, fallback: string) => string = fallbackError,
) {
  const [state, setState] = useState<{ data?: T; error?: string }>({})
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    // Abort on navigation and retries so a stale response cannot update this view.
    const controller = new AbortController()
    setState({})
    load(controller.signal).then(
      (data) => { if (!controller.signal.aborted) setState({ data }) },
      (error: unknown) => {
        if (controller.signal.aborted) return
        if (error instanceof ApiError && error.status === 401) onUnauthorized()
        else setState({ error: describeError(error, fallback) })
      },
    )
    return () => controller.abort()
  }, [load, onUnauthorized, fallback, attempt, revision, describeError])

  const retry = useCallback(() => setAttempt((previous) => previous + 1), [])
  return { ...state, retry }
}
