import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { createTestQueryClient, errorResponse, jsonResponse, requestsTo, stubApi } from '../test/utils'
import { usePendingItemsQuery, useRecordLateAttendance } from './pendingItems'

const PENDING = 'GET /api/v1/pending-items'

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>
}

function item(bookingId: number, name: string, lessonDate: string) {
  return {
    bookingId,
    slotId: 1,
    lessonDate,
    startTime: '18:00',
    endTime: '20:00',
    student: { id: bookingId, name, phone: '1155550000' },
  }
}

describe('pending items api', () => {
  it('DI94_readsThePendingItemsInTheOrderOfTheApi', async () => {
    stubApi({
      [PENDING]: () =>
        jsonResponse(200, {
          total: 2,
          unrecordedBookings: {
            count: 2,
            items: [item(2, 'Zoe', '2026-11-04'), item(1, 'Ana', '2026-11-03')],
          },
        }),
    })
    const { result } = renderHook(() => usePendingItemsQuery(), { wrapper })
    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(result.current.data?.total).toBe(2)
    expect(result.current.data?.unrecordedBookings.items.map((entry) => entry.bookingId)).toEqual([2, 1])
  })

  it('DI95_doesNotAskWhenDisabled', async () => {
    const fetchFn = stubApi({
      [PENDING]: () => jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
    })
    const { result } = renderHook(() => usePendingItemsQuery({ enabled: false }), { wrapper })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(result.current.fetchStatus).toBe('idle')
    expect(requestsTo(fetchFn, PENDING)).toHaveLength(0)
  })

  it('DI94_aFailedReadIsRetriedOnce', async () => {
    const fetchFn = stubApi({ [PENDING]: () => errorResponse(500, 'internal', 'Falló.') })
    const { result } = renderHook(() => usePendingItemsQuery(), { wrapper })
    await waitFor(() => expect(result.current.isError).toBe(true))
    expect(requestsTo(fetchFn, PENDING)).toHaveLength(2)
  })
})

const LATE = 'POST /api/v1/bookings/7/late-attendance'
const emptyPending = { total: 0, unrecordedBookings: { count: 0, items: [] } }
const lateResult = {
  booking: { id: 7, lessonDate: '2026-11-03', slotId: 1, status: 'PRESENT', type: 'FIXED' },
}

async function loadPending(queryClient: QueryClient) {
  const view = renderHook(() => ({ pending: usePendingItemsQuery(), late: useRecordLateAttendance() }), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
    ),
  })
  await waitFor(() => expect(view.result.current.pending.isSuccess).toBe(true))
  return view
}

describe('late attendance api', () => {
  it('DI106_postsTheMarkToTheLateAttendancePath', async () => {
    const fetchFn = stubApi({
      [PENDING]: () => jsonResponse(200, emptyPending),
      'GET /api/v1/today': () => jsonResponse(200, {}),
      [LATE]: () => jsonResponse(200, lateResult),
    })
    const view = await loadPending(createTestQueryClient())

    await act(() => view.result.current.late.mutateAsync({ bookingId: 7, status: 'PRESENT' }))

    const [request] = requestsTo(fetchFn, LATE)
    expect(await request?.json()).toEqual({ status: 'PRESENT' })
  })

  it('DI106_aSuccessRefreshesThePendingItems', async () => {
    const fetchFn = stubApi({
      [PENDING]: () => jsonResponse(200, emptyPending),
      [LATE]: () => jsonResponse(200, lateResult),
    })
    const queryClient = createTestQueryClient()
    const view = await loadPending(queryClient)

    await act(() => view.result.current.late.mutateAsync({ bookingId: 7, status: 'PRESENT' }))

    expect(requestsTo(fetchFn, PENDING)).toHaveLength(2)
  })

  it('DI106_aConflictRefreshesAndIsNotRetried', async () => {
    const fetchFn = stubApi({
      [PENDING]: () => jsonResponse(200, emptyPending),
      [LATE]: () => errorResponse(409, 'status_conflict', 'Otra persona ya la marcó.'),
    })
    const view = await loadPending(createTestQueryClient())

    await act(() => view.result.current.late.mutateAsync({ bookingId: 7, status: 'PRESENT' }).catch(() => {}))

    expect(requestsTo(fetchFn, LATE)).toHaveLength(1)
    expect(requestsTo(fetchFn, PENDING)).toHaveLength(2)
  })

  it('DI106_aCallThatNeverArrivedDoesNotRefresh', async () => {
    const fetchFn = stubApi({
      [PENDING]: () => jsonResponse(200, emptyPending),
      [LATE]: () => Promise.reject(new TypeError('Failed to fetch')),
    })
    const view = await loadPending(createTestQueryClient())

    await act(() => view.result.current.late.mutateAsync({ bookingId: 7, status: 'PRESENT' }).catch(() => {}))

    expect(requestsTo(fetchFn, LATE)).toHaveLength(1)
    expect(requestsTo(fetchFn, PENDING)).toHaveLength(1)
  })
})
