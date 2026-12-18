import type { Ride } from './types'

export async function apiGet<T>(path: string): Promise<T> {
  const response = await fetch(path)
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = typeof payload.error === 'string' ? payload.error : `Request failed with status ${response.status}`
    throw new Error(message)
  }
  return payload as T
}

export async function apiPost<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = typeof payload.error === 'string' ? payload.error : `Request failed with status ${response.status}`
    throw new Error(message)
  }
  return payload as T
}

export async function apiPatch<T>(path: string, body?: unknown): Promise<T> {
  const response = await fetch(path, {
    method: 'PATCH',
    headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  })
  const payload = await response.json().catch(() => ({}))
  if (!response.ok) {
    const message = typeof payload.error === 'string' ? payload.error : `Request failed with status ${response.status}`
    throw new Error(message)
  }
  return payload as T
}

export function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })
}

export function getToday() {
  const today = new Date()
  const localDate = new Date(today.getTime() - today.getTimezoneOffset() * 60_000)
  return localDate.toISOString().slice(0, 10)
}

export function toIsoDateTime(date: string, time = '08:00') {
  return `${date}T${time}:00Z`
}

export function tripFromPayload(payload: { trip?: Ride; trips?: Ride[] }, index = 0): Ride | null {
  if (payload.trip) return payload.trip
  if (Array.isArray(payload.trips) && payload.trips[index]) return payload.trips[index]
  return null
}
