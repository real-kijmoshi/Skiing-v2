import { useCallback, useState } from 'react'
import { AppState } from 'react-native'
import { useFocusEffect } from 'expo-router'
import type { User } from '@shared/types'
import { account } from './account'

export class ApiError extends Error {
  /** status 0 means the server couldn't be reached. */
  constructor(public status: number, message: string) { super(message) }
}

async function call<T>(server: string, token: string | null, method: string, path: string, body?: unknown): Promise<T> {
  const abort = new AbortController()
  const timer = setTimeout(() => abort.abort(), 35_000)
  try {
    let res: Response
    try {
      res = await fetch(`${server}/api${path}`, {
        method, signal: abort.signal, credentials: 'omit',
        headers: { ...(token && { authorization: `Bearer ${token}` }), 'content-type': 'application/json' },
        body: method === 'GET' ? undefined : JSON.stringify(body ?? {}),
      })
    } catch { throw new ApiError(0, 'No connection. Try again when you have signal.') }
    const data = await res.json().catch(() => null) as (T & { error?: string }) | null
    if (!res.ok) throw new ApiError(res.status, data?.error ?? 'The server is having trouble. Try again soon.')
    if (data === null) throw new ApiError(502, 'That address is not a Piste server.')
    return data
  } finally { clearTimeout(timer) }
}

/** Elevation comes as raw bytes. Null until the track has begun. */
export async function getBytes(path: string): Promise<ArrayBuffer | null> {
  const login = account.login
  if (!login) return null
  const res = await fetch(`${login.server}/api${path}`, { credentials: 'omit', headers: { authorization: `Bearer ${login.token}` }, signal: AbortSignal.timeout(45_000) })
  if (!res.ok) throw new ApiError(res.status, 'No elevation')
  return res.status === 204 ? null : res.arrayBuffer()
}

async function authed<T>(method: string, path: string, body?: unknown): Promise<T> {
  const login = account.login
  if (!login) throw new ApiError(401, 'Log in first')
  try { return await call<T>(login.server, login.token, method, path, body) } catch (e) {
    if (e instanceof ApiError && e.status === 401 && account.login?.token === login.token) account.forget()
    throw e
  }
}
export const get = <T,>(path: string) => authed<T>('GET', path)
export const post = <T,>(path: string, body?: unknown) => authed<T>('POST', path, body)

export async function signIn(server: string, creating: boolean, username: string, password: string) {
  const user = await call<User & { token: string }>(server, null, 'POST', creating ? '/register' : '/login', { username, password, client: 'app' })
  account.save({ id: user.id, username: user.username, token: user.token, server })
}

/** Loads when the screen gets focus and keeps showing the old data while it refreshes. */
export function useGet<T>(path: string, /** Looks again this often while the screen is open, in ms. */ every = 0) {
  const [state, setState] = useState<{ path: string; data: T | null; error: string | null }>({ path, data: null, error: null })
  const load = useCallback(async () => {
    try { setState({ path, data: await get<T>(path), error: null }) } catch (e) {
      setState((s) => ({ path, data: s.path === path ? s.data : null, error: (e as Error).message }))
    }
  }, [path])
  useFocusEffect(useCallback(() => {
    void load()
    const t = every ? setInterval(() => { if (AppState.currentState === 'active') void load() }, every) : undefined
    return () => clearInterval(t)
  }, [load, every]))
  const current = state.path === path
  return { data: current ? state.data : null, error: current ? state.error : null, reload: load }
}
