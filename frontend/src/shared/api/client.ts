/** Shared HTTP transport. Feature modules own their payloads and error messages. */
export class ApiError extends Error {
  constructor(public readonly status: number) {
    super('API request failed.')
  }
}

export async function apiRequest(path: string, options: RequestInit = {}, token?: string): Promise<Response> {
  const headers = new Headers(options.headers)
  if (token !== undefined) headers.set('Authorization', `Bearer ${token}`)
  const response = await fetch(path, { cache: 'no-store', ...options, headers })
  if (!response.ok) throw new ApiError(response.status)
  return response
}
