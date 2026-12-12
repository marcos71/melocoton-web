import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { createTestQueryClient, errorResponse, jsonResponse, requestsTo, stubApi } from '../test/utils'
import { lessonClosureImpactKey, useCloseLesson, useLessonClosureImpactQuery } from './lessonClosure'
import { lessonsQueryKey } from './lessons'
import { todayQueryKey } from './today'

const IMPACT = 'GET /api/v1/slots/3/lessons/2026-11-26/closure-impact'
const CLOSE = 'POST /api/v1/slots/3/lessons/2026-11-26/close'
const impact = { slotId: 3, lessonDate: '2026-11-26', fixedBookings: 2, dropIns: [] }
const closed = { closure: { id: 1 }, fixedBookings: 2, dropIns: [] }

function setup() {
  const queryClient: QueryClient = createTestQueryClient()
  function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return { queryClient, wrapper }
}

const input = { slotId: 3, lessonDate: '2026-11-26', reason: 'Feriado' }

describe('lesson closure api', () => {
  it('CU19_readsTheImpactAndPostsTheReasonOnTheContractPaths', async () => {
    const fetchFn = stubApi({
      [IMPACT]: () => jsonResponse(200, impact),
      [CLOSE]: () => jsonResponse(200, closed),
    })
    const { wrapper } = setup()
    const read = renderHook(() => useLessonClosureImpactQuery(3, '2026-11-26'), { wrapper })
    const close = renderHook(() => useCloseLesson(), { wrapper })

    await waitFor(() => expect(read.result.current.data).toEqual(impact))
    await act(() => close.result.current.mutateAsync(input))

    expect(await requestsTo(fetchFn, CLOSE)[0]?.json()).toEqual({ reason: 'Feriado' })
  })

  it('CU19_theImpactIsNotReadUntilTheSlotAndTheDateAreChosen', async () => {
    const fetchFn = stubApi({ [IMPACT]: () => jsonResponse(200, impact) })
    const { wrapper } = setup()
    renderHook(() => useLessonClosureImpactQuery(3, null), { wrapper })
    renderHook(() => useLessonClosureImpactQuery(null, '2026-11-26'), { wrapper })

    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('CU19_theImpactReadIsRetriedOnceOnAServerError', async () => {
    const fetchFn = stubApi({ [IMPACT]: () => errorResponse(500, 'internal', 'Falló.') })
    const { wrapper } = setup()
    const { result } = renderHook(() => useLessonClosureImpactQuery(3, '2026-11-26'), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(requestsTo(fetchFn, IMPACT)).toHaveLength(2)
  })

  it('CU19_aConflictOnTheImpactIsNotRetried', async () => {
    const fetchFn = stubApi({
      [IMPACT]: () => errorResponse(409, 'lesson_already_closed', 'Ya está cerrada.'),
    })
    const { wrapper } = setup()
    const { result } = renderHook(() => useLessonClosureImpactQuery(3, '2026-11-26'), { wrapper })

    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(requestsTo(fetchFn, IMPACT)).toHaveLength(1)
  })

  it('CU19_theCloseIsNeverRetried', async () => {
    const fetchFn = stubApi({ [CLOSE]: () => errorResponse(500, 'internal', 'Falló.') })
    const { wrapper } = setup()
    const { result } = renderHook(() => useCloseLesson(), { wrapper })

    await act(() => result.current.mutateAsync(input).catch(() => undefined))

    expect(requestsTo(fetchFn, CLOSE)).toHaveLength(1)
  })

  it('RF51_aSuccessRefreshesLessonsAndTodayAndDropsThePreview', async () => {
    stubApi({ [CLOSE]: () => jsonResponse(200, closed) })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData([...lessonsQueryKey, {}], [])
    queryClient.setQueryData(todayQueryKey, {})
    queryClient.setQueryData(lessonClosureImpactKey(3, '2026-11-26'), impact)
    const { result } = renderHook(() => useCloseLesson(), { wrapper })

    await act(() => result.current.mutateAsync(input))

    expect(queryClient.getQueryState([...lessonsQueryKey, {}])?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(todayQueryKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryData(lessonClosureImpactKey(3, '2026-11-26'))).toBeUndefined()
  })

  it('RF51_aRefusalFromTheApiAlsoRefreshesTheLessons', async () => {
    stubApi({ [CLOSE]: () => errorResponse(409, 'lesson_already_started', 'Ya empezó.') })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData([...lessonsQueryKey, {}], [])
    const { result } = renderHook(() => useCloseLesson(), { wrapper })

    await act(() => result.current.mutateAsync(input).catch(() => undefined))

    expect(queryClient.getQueryState([...lessonsQueryKey, {}])?.isInvalidated).toBe(true)
  })

  it('RF51_aCallThatNeverArrivedRefreshesNothing', async () => {
    stubApi({
      [CLOSE]: () => {
        throw new TypeError('Failed to fetch')
      },
    })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData([...lessonsQueryKey, {}], [])
    queryClient.setQueryData(todayQueryKey, {})
    const { result } = renderHook(() => useCloseLesson(), { wrapper })

    await act(() => result.current.mutateAsync(input).catch(() => undefined))

    expect(queryClient.getQueryState([...lessonsQueryKey, {}])?.isInvalidated).toBe(false)
    expect(queryClient.getQueryState(todayQueryKey)?.isInvalidated).toBe(false)
  })
})
