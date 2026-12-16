import createClient, { type Middleware } from 'openapi-fetch'
import { tokenStore } from '../auth/tokenStore'
import { API_URL } from './baseUrl'
import { networkError } from './errors'
import type { paths } from './schema'
import { wakeGate, type WakeGate } from './wake'

export type ApiClient = ReturnType<typeof createClient<paths>>

/** Calls made without a session: they carry no token and a 401 there is not an expired session. */
const PUBLIC_PATHS = [
  '/api/v1/auth/login',
  '/api/v1/auth/password-reset-requests',
  '/api/v1/auth/set-password',
]

function isPublic(request: Request): boolean {
  return PUBLIC_PATHS.includes(new URL(request.url).pathname)
}

function bearerOf(request: Request): string | null {
  const header = request.headers.get('Authorization')
  return header?.startsWith('Bearer ') ? header.slice('Bearer '.length) : null
}

/**
 * Adds the session token to every call that is not public, and ends the
 * session when the API answers 401 to a call that carried it (CU-01 4a).
 */
export const authMiddleware: Middleware = {
  onRequest({ request }) {
    if (isPublic(request)) return undefined
    const session = tokenStore.get()
    if (session) request.headers.set('Authorization', `Bearer ${session.accessToken}`)
    return request
  },
  onResponse({ request, response }) {
    if (response.status !== 401 || isPublic(request)) return undefined
    const sent = bearerOf(request)
    // Only if it is still the same token: a new login must not be undone by a late answer.
    if (sent !== null && tokenStore.get()?.accessToken === sent) tokenStore.clear('expired')
    return undefined
  },
}

/** A call that gets no answer in this time is given up, so no screen waits forever. */
export const REQUEST_TIMEOUT_MS = 15_000

/** The assistant may take up to 30 s to answer (RNF-22), longer than any other call. */
export const ASSISTANT_TIMEOUT_MS = 30_000

type FetchFn = (request: Request) => Promise<Response>

/**
 * A fetch that gives up after `timeoutMs` (together with any signal the request already has)
 * and reports a failed `fetch` (the browser rejects with a TypeError when the server cannot be
 * reached) as a network ApiError. Only this call is guarded: a TypeError thrown anywhere else
 * (a middleware, say) is a bug and must not pass for a network failure.
 */
export function timedFetch(timeoutMs: number): FetchFn {
  return async (request) => {
    const signal = AbortSignal.any([request.signal, AbortSignal.timeout(timeoutMs)])
    try {
      return await globalThis.fetch(request, { signal })
    } catch (cause) {
      if (cause instanceof TypeError) throw networkError(cause)
      throw cause
    }
  }
}

/** The fetch the app uses: gives up after REQUEST_TIMEOUT_MS. */
export const defaultFetch = timedFetch(REQUEST_TIMEOUT_MS)

/**
 * Waits for a sleeping API to wake before the call starts its own timeout (the timer lives in
 * `inner`, after the wait), and records any answer as proof the API is awake.
 */
export function createWakingFetch(gate: WakeGate, inner: FetchFn): FetchFn {
  return async (request) => {
    await gate.ready(request.signal)
    const response = await inner(request)
    gate.markAnswered()
    return response
  }
}

/** Production fetch for the usual calls. */
export const wakingFetch = createWakingFetch(wakeGate, defaultFetch)

/**
 * Typed client for melocoton-api. Paths, parameters and bodies come from the
 * types generated from the contract (`npm run gen:api`).
 */
export function createApiClient(
  baseUrl: string,
  fetchFn: FetchFn = defaultFetch,
): ApiClient {
  const client = createClient<paths>({ baseUrl, fetch: fetchFn })
  client.use(authMiddleware)
  return client
}

export const apiClient = createApiClient(API_URL, import.meta.env.PROD ? wakingFetch : defaultFetch)

/** Same client with the assistant's 30 s cut, which starts after the wake-up wait (RNF-22, DI-254). */
export const assistantApiClient = createApiClient(
  API_URL,
  import.meta.env.PROD
    ? createWakingFetch(wakeGate, timedFetch(ASSISTANT_TIMEOUT_MS))
    : timedFetch(ASSISTANT_TIMEOUT_MS),
)
