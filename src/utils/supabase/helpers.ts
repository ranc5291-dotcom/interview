export const SUPABASE_REQUEST_TIMEOUT_MS = 5000

export function hasSupabaseAuthCookie(cookies: { name: string }[]): boolean {
  return cookies.some(
    (cookie) => cookie.name.startsWith('sb-') && cookie.name.includes('-auth-token')
  )
}

export function fetchWithTimeout(
  input: RequestInfo | URL,
  init?: RequestInit,
  timeoutMs: number = SUPABASE_REQUEST_TIMEOUT_MS
): Promise<Response> {
  const controller = new AbortController()
  const timeout = setTimeout(
    () => controller.abort(new Error('Supabase request timed out')),
    timeoutMs
  )

  const callerSignal = init?.signal
  const onAbort = () => controller.abort(callerSignal?.reason)

  if (callerSignal) {
    if (callerSignal.aborted) {
      clearTimeout(timeout)
      return Promise.reject(callerSignal.reason ?? new Error('Aborted'))
    }
    callerSignal.addEventListener('abort', onAbort, { once: true })
  }

  return fetch(input, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timeout)
    if (callerSignal) {
      callerSignal.removeEventListener('abort', onAbort)
    }
  })
}
