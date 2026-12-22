export const API_URL = import.meta.env.VITE_API_URL ?? 'http://localhost:8000'
const TOKEN_KEY = 'ornio_access_token'

export class ApiError extends Error {
  readonly status: number

  constructor(status: number, message: string) {
    super(message)
    this.status = status
    this.name = 'ApiError'
  }
}

export const getToken = () => window.localStorage.getItem(TOKEN_KEY)

export const setToken = (token: string) =>
  window.localStorage.setItem(TOKEN_KEY, token)

export const clearToken = () => window.localStorage.removeItem(TOKEN_KEY)

export async function api<T>(
  path: string,
  options: RequestInit = {},
): Promise<T> {
  const headers = new Headers(options.headers)
  const token = getToken()
  if (token) headers.set('Authorization', `Bearer ${token}`)
  if (options.body && !(options.body instanceof FormData) && !(options.body instanceof URLSearchParams)) {
    headers.set('Content-Type', 'application/json')
  }

  const response = await fetch(`${API_URL}${path}`, { ...options, headers })

  // Vypršelý nebo neplatný token: odhlásit a poslat na přihlášení
  if (response.status === 401 && token) {
    clearToken()
    window.location.assign('/prihlaseni')
  }

  if (!response.ok) {
    const telo = await response.json().catch(() => null)
    const detail = telo?.detail
    throw new ApiError(
      response.status,
      typeof detail === 'string' ? detail : 'Neplatné údaje',
    )
  }
  if (response.status === 204) return undefined as T
  return response.json()
}