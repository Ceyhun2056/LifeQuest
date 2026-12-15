import { apiRequest } from '../../shared/api/client'

export type Theme = 'classic' | 'golden-hour' | 'moonlit'
export type Motion = 'system' | 'reduced'
export type Cosmetic = 'none' | 'pennant' | 'frame' | 'trail-colors'
export type Preferences = { theme: Theme; motion: Motion; cosmetic: Cosmetic }

export const cosmeticNames: Record<Cosmetic, string> = {
  none: 'No reward',
  pennant: 'Profile pennant',
  frame: 'Profile frame',
  'trail-colors': 'Alternate avatar colors',
}

export async function getPreferences(token: string, signal: AbortSignal): Promise<Preferences> {
  return (await apiRequest('/api/preferences', { signal }, token)).json()
}

export async function putPreferences(token: string, preferences: Preferences): Promise<Preferences> {
  return (await apiRequest('/api/preferences', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(preferences),
  }, token)).json()
}
