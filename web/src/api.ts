export class ApiError extends Error {
  /** status 0 means the server couldn't be reached. */
  constructor(public status: number, message: string) { super(message) }
}

async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
  let res: Response
  try {
    res = await fetch(`/api${path}`, {
      method,
      ...(method !== 'GET' && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body ?? {}) }),
      signal: AbortSignal.timeout(35_000),
    })
  } catch { throw new ApiError(0, 'No connection. Try again when you have signal.') }
  const data = await res.json().catch(() => null) as { error?: string } | null
  if (!res.ok) throw new ApiError(res.status, data?.error ?? 'The server is having trouble. Try again soon.')
  return data as T
}
export const get = <T,>(path: string) => call<T>('GET', path)
export const post = <T,>(path: string, body?: unknown) => call<T>('POST', path, body)
