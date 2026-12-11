import { characters, type Avatar } from '../character/characters'

type Credentials = { email: string; password: string }
export type Account = { id: number; email: string; avatar: Avatar }
export type AccountSession = { account: Account; token: string; expiresAt: number }

type LoginResponse = { access_token: string; token_type: string; expires_at: string }

export class AccountApiError extends Error {
  constructor(public readonly status: number) {
    super('Account request failed.')
  }
}

async function request(path: string, options?: RequestInit) {
  const response = await fetch(`/auth/${path}`, { cache: 'no-store', ...options })
  if (!response.ok) throw new AccountApiError(response.status)
  return response
}

function postCredentials(path: 'register' | 'login', credentials: Credentials, signal: AbortSignal) {
  return request(path, {
    method: 'POST',
    signal,
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(credentials),
  })
}

function authorization(token: string) {
  return { Authorization: `Bearer ${token}` }
}

export async function registerAccount(credentials: Credentials, signal: AbortSignal): Promise<void> {
  await postCredentials('register', credentials, signal)
}

export async function signIn(credentials: Credentials, signal: AbortSignal): Promise<AccountSession> {
  const response = await postCredentials('login', credentials, signal)
  const session: LoginResponse = await response.json()
  const expiresAt = Date.parse(session.expires_at)
  if (session.token_type !== 'bearer' || !session.access_token ||
      !Number.isFinite(expiresAt) || expiresAt <= Date.now()) {
    throw new Error('Invalid session response.')
  }

  const profile = await request('me', { signal, headers: authorization(session.access_token) })
  const account: Account = await profile.json()
  if (!Number.isSafeInteger(account.id) || typeof account.email !== 'string') {
    throw new Error('Invalid account response.')
  }

  if (!Object.hasOwn(characters, account.avatar)) account.avatar = 'trailkeeper'

  return { account, token: session.access_token, expiresAt }
}

export async function signOut(token: string): Promise<void> {
  try {
    await request('logout', { method: 'POST', headers: authorization(token) })
  } catch (error) {
    if (!(error instanceof AccountApiError && error.status === 401)) throw error
  }
}

export async function updateAvatar(token: string, avatar: Avatar): Promise<Account> {
  const response = await request('me', {
    method: 'PATCH',
    headers: { ...authorization(token), 'Content-Type': 'application/json' },
    body: JSON.stringify({ avatar }),
  })
  return response.json()
}
