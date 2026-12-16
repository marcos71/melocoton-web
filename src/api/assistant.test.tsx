import { renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import {
  assistantUsageKey,
  limitRenewsOn,
  useAssistantUsageQuery,
  useRequestIdeas,
  useSeedIdeasQuery,
} from './assistant'
import { ApiError } from './errors'
import { createTestQueryClient, errorResponse, jsonResponse, requestsTo, stubApi } from '../test/utils'

function wrapperFor(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

const USAGE = 'GET /api/v1/students/me/assistant/usage'
const SEED = 'GET /api/v1/assistant/seed-ideas'
const IDEAS = 'POST /api/v1/students/me/assistant/ideas'

const usage = { used: 4, limit: 10, renewsOn: '2026-12-01', assistantAvailable: true }
const idea = { title: 'Taza', description: 'Una taza.', technique: 'PINCH' }
const answer = {
  callId: 1,
  ideas: [idea],
  remainingQueriesThisMonth: 5,
  source: 'AI',
  degradationReason: null,
}

describe('assistant api', () => {
  it('RF70_readsUsage', async () => {
    stubApi({ [USAGE]: () => jsonResponse(200, usage) })
    const { result } = renderHook(() => useAssistantUsageQuery(), {
      wrapper: wrapperFor(createTestQueryClient()),
    })
    await waitFor(() => expect(result.current.data).toEqual(usage))
  })

  it('RF70_readsSeedIdeas', async () => {
    stubApi({ [SEED]: () => jsonResponse(200, { ideas: [idea] }) })
    const { result } = renderHook(() => useSeedIdeasQuery(), {
      wrapper: wrapperFor(createTestQueryClient()),
    })
    await waitFor(() => expect(result.current.data?.ideas).toEqual([idea]))
  })

  it('RF65_postsTrimmedQueryAndCount', async () => {
    const fetchFn = stubApi({ [IDEAS]: () => jsonResponse(200, answer), [USAGE]: () => jsonResponse(200, usage) })
    const { result } = renderHook(() => useRequestIdeas(), { wrapper: wrapperFor(createTestQueryClient()) })

    result.current.mutate({ input: { query: 'una taza', count: 2 }, signal: new AbortController().signal })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    const [request] = requestsTo(fetchFn, IDEAS)
    expect(await request?.json()).toEqual({ query: 'una taza', count: 2 })
  })

  it('RF68_monthlyLimitDetailsAreParsed', async () => {
    stubApi({
      [IDEAS]: () =>
        jsonResponse(429, {
          error: { code: 'monthly_limit_reached', message: 'Tope', details: { renewsOn: '2027-01-01' } },
        }),
      [USAGE]: () => jsonResponse(200, usage),
    })
    const { result } = renderHook(() => useRequestIdeas(), { wrapper: wrapperFor(createTestQueryClient()) })

    result.current.mutate({ input: { count: 3 }, signal: new AbortController().signal })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(result.current.error).toBeInstanceOf(ApiError)
    expect(limitRenewsOn(result.current.error as ApiError)).toBe('2027-01-01')
    expect(limitRenewsOn(new ApiError(429, 'monthly_limit_reached', 'x'))).toBeNull()
  })

  it('requestIsNotRetriedAndInvalidatesUsage', async () => {
    const queryClient = createTestQueryClient()
    queryClient.setQueryData(assistantUsageKey, usage)
    const fetchFn = stubApi({
      [IDEAS]: () => errorResponse(503, 'service_busy', 'Ocupado'),
      [USAGE]: () => jsonResponse(200, { ...usage, used: 5 }),
    })
    const { result } = renderHook(
      () => ({ mutation: useRequestIdeas(), usage: useAssistantUsageQuery() }),
      { wrapper: wrapperFor(queryClient) },
    )

    result.current.mutation.mutate({ input: { count: 3 }, signal: new AbortController().signal })

    await waitFor(() => expect(result.current.mutation.isError).toBe(true))
    expect(requestsTo(fetchFn, IDEAS)).toHaveLength(1)
    await waitFor(() => expect(result.current.usage.data).toMatchObject({ used: 5 }))
  })
})
