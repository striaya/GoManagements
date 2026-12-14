const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api'

export type ApiError = Error & { status?: number }

export async function apiRequest<T>(path: string, options: RequestInit = {}): Promise<T> {
  const token = localStorage.getItem('auth_token') ?? sessionStorage.getItem('auth_token')
  const headers = new Headers(options.headers)

  if (options.body && !headers.has('Content-Type')) headers.set('Content-Type', 'application/json')
  if (token) headers.set('Authorization', `Bearer ${token}`)

  let response: Response
  try {
    response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers })
  } catch {
    throw new Error('Tidak bisa menghubungi backend. Pastikan server Gin berjalan di port 8080.')
  }

  const data: unknown = await response.json().catch(() => null)
  if (!response.ok) {
    const message = typeof data === 'object' && data !== null && 'message' in data &&
      typeof data.message === 'string' ? data.message : `Request gagal (${response.status})`
    const error = new Error(message) as ApiError
    error.status = response.status
    throw error
  }
  return data as T
}

export type HealthResponse = { status: string; message: string }

export function checkApiHealth() {
  return apiRequest<HealthResponse>('/health')
}
