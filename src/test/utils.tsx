import { render } from '@testing-library/react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import { MemoryRouter, useLocation } from 'react-router'
import { AppRoutes } from '../App'
import { createQueryClient } from '../app/queryClient'
import { SessionProvider } from '../auth/SessionProvider'
import type { Role } from '../auth/role'
import { tokenStore } from '../auth/tokenStore'
import { myProfile, studentHome } from '../screens/homeFixtures'
import { todayBody } from '../screens/todayFixtures'

export function jsonResponse(status: number, body: unknown): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })
}

export function errorResponse(status: number, code: string, message: string): Response {
  return jsonResponse(status, { error: { code, message } })
}

/** The app's query client, keeping its retry policy but without waiting between retries. */
export function createTestQueryClient(): QueryClient {
  const client = createQueryClient()
  const defaults = client.getDefaultOptions()
  client.setDefaultOptions({ ...defaults, queries: { ...defaults.queries, retryDelay: 0 } })
  return client
}

export const TEST_TOKEN = 'test-token'
export const TEST_USER_NAME = 'Ana Prueba'

export function sessionUser(role: Role) {
  return { id: 1, name: TEST_USER_NAME, role }
}

/** Stores a token as a previous visit would have left it. */
export function seedSession({
  refreshedAt = new Date().toISOString(),
  accessToken = TEST_TOKEN,
}: { refreshedAt?: string; accessToken?: string } = {}) {
  tokenStore.save({
    accessToken,
    expiresAt: new Date(Date.now() + 30 * 24 * 3600 * 1000).toISOString(),
    refreshedAt,
  })
}

/**
 * Renders the app.
 *
 * - `role` (default STUDENT) starts a session for that role: it stores a token
 *   and answers GET /auth/session; every other call goes to the fetch stub the
 *   test installed before. Wait for the home screen with `findBy...`.
 * - `state` is the router state of the first entry (for example a notice from another screen).
 * - `role: null` starts without touching the token store or fetch, so a test
 *   can set up anonymous or unusual starts (use `seedSession`).
 */
export function renderApp({
  role = 'STUDENT',
  path = '/',
  state,
  queryClient = createTestQueryClient(),
  now,
  refreshedAt,
}: {
  role?: Role | null
  path?: string
  /** Router state of the first entry, as a previous screen would have left it. */
  state?: unknown
  queryClient?: QueryClient
  now?: () => Date
  refreshedAt?: string
} = {}) {
  if (role) {
    seedSession({ refreshedAt })
    const inner = globalThis.fetch
    vi.stubGlobal('fetch', (input: Request, init?: RequestInit) => {
      if (new URL(input.url).pathname === '/api/v1/auth/session') {
        return Promise.resolve(jsonResponse(200, { user: sessionUser(role) }))
      }
      return inner(input, init)
    })
  }
  return render(
    <QueryClientProvider client={queryClient}>
      <SessionProvider now={now}>
        <MemoryRouter initialEntries={[{ ...parsePath(path), state }]}>
          <LocationProbe />
          <AppRoutes />
        </MemoryRouter>
      </SessionProvider>
    </QueryClientProvider>,
  )
}

function parsePath(path: string): { pathname: string; search: string; hash: string } {
  const { pathname, search, hash } = new URL(path, 'http://localhost')
  return { pathname, search, hash }
}

/** Exposes the current location to the tests, as `data-testid="location"`. */
function LocationProbe() {
  const location = useLocation()
  return (
    <span hidden data-testid="location">
      {location.pathname + location.search + location.hash}
    </span>
  )
}

/** `init` is the second argument of fetch: its `signal` lets a stub hang until the call is aborted. */
export type RouteHandler = (request: Request, init?: RequestInit) => Response | Promise<Response>

/**
 * Stubs fetch with one handler per `METHOD /path` (for example
 * `GET /api/v1/auth/session`). An unexpected call fails the test loudly.
 * Install it before `renderApp`.
 */
export function stubApi(routes: Record<string, RouteHandler>) {
  const fetchFn = vi.fn(async (input: Request, init?: RequestInit) => {
    const key = `${input.method} ${new URL(input.url).pathname}`
    const handler = routes[key]
    if (!handler) throw new Error(`Unexpected API call: ${key}`)
    return handler(input, init)
  })
  vi.stubGlobal('fetch', fetchFn)
  return fetchFn
}

/**
 * Stubs what a teacher's chrome asks for on every screen: Today (the teachers' home) and the
 * pending count of the account menu (DI-94), both empty. For tests that do not care about them.
 */
export function stubTeacherHome() {
  return stubApi({
    'GET /api/v1/today': () => jsonResponse(200, todayBody([])),
    'GET /api/v1/pending-items': () =>
      jsonResponse(200, {
        total: 0,
        withdrawalRequests: { count: 0, items: [] },
        unrecordedBookings: { count: 0, items: [] },
      }),
  })
}

/**
 * Stubs what the student's Inicio asks for: the home read, the make-up requests and candidates, the profile and the
 * withdrawal requests (none, and the student may ask for one). `extra` adds or replaces routes.
 */
export function stubStudentHome(extra: Record<string, RouteHandler> = {}) {
  return stubApi({
    'GET /api/v1/students/me/home': () => jsonResponse(200, studentHome()),
    'GET /api/v1/students/me/makeup-requests': () => jsonResponse(200, []),
    'GET /api/v1/students/me/makeup-candidates': () => jsonResponse(200, []),
    'GET /api/v1/students/me': () => jsonResponse(200, myProfile()),
    'GET /api/v1/students/me/withdrawal-requests': () =>
      jsonResponse(200, { canRequest: true, items: [] }),
    ...extra,
  })
}

/** The requests the stub received for one `METHOD /path`. */
export function requestsTo(fetchFn: { mock: { calls: unknown[][] } }, key: string): Request[] {
  return (fetchFn.mock.calls as [Request][])
    .map(([request]) => request)
    .filter((request) => `${request.method} ${new URL(request.url).pathname}` === key)
}

/**
 * Asserts the screen made no API call of its own. The account menu reads the pending count for
 * the teachers (DI-94) on every screen, so that one call does not count.
 */
export function expectNoScreenCalls(
  fetchFn: { mock: { calls: unknown[][] } },
  /** Calls of the screen the test lands on, for example `GET /api/v1/today` after a redirect to Hoy. */
  allowed: string[] = [],
): void {
  const calls = (fetchFn.mock.calls as [Request][])
    .map(([request]) => `${request.method} ${new URL(request.url).pathname}`)
    .filter((key) => key !== 'GET /api/v1/pending-items' && !allowed.includes(key))
  expect(calls).toEqual([])
}

