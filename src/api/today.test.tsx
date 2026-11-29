import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider, onlineManager, type QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { createTestQueryClient, errorResponse, jsonResponse, requestsTo, stubApi } from '../test/utils'
import { useRecordAttendance, useTodayQuery } from './today'

function wrapperFor(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

const TODAY = 'GET /api/v1/today'
const RECORD = 'POST /api/v1/bookings/7/record-attendance'
const emptyToday = { date: '2026-11-05', lessons: [], nextLesson: null }
const attendance = {
  booking: { id: 7, lessonDate: '2026-11-05', slotId: 1, status: 'ABSENT', type: 'FIXED' },
}

afterEach(() => onlineManager.setOnline(true))

async function loadToday(queryClient: QueryClient) {
  const view = renderHook(
    () => ({ today: useTodayQuery(), record: useRecordAttendance() }),
    { wrapper: wrapperFor(queryClient) },
  )
  await waitFor(() => expect(view.result.current.today.isSuccess).toBe(true))
  return view
}

describe('today api', () => {
  it('RF41_readsTodayFromTheContractPath', async () => {
    const fetchFn = stubApi({ [TODAY]: () => jsonResponse(200, emptyToday) })
    const { result } = renderHook(() => useTodayQuery(), { wrapper: wrapperFor(createTestQueryClient()) })
    await waitFor(() => expect(result.current.data?.date).toBe('2026-11-05'))
    expect(requestsTo(fetchFn, TODAY)).toHaveLength(1)
  })

  it('RF49_recordSendsTheMarkInTheBody', async () => {
    const fetchFn = stubApi({
      [TODAY]: () => jsonResponse(200, emptyToday),
      [RECORD]: () => jsonResponse(200, attendance),
    })
    const view = await loadToday(createTestQueryClient())

    await act(() => view.result.current.record.mutateAsync({ bookingId: 7, status: 'ABSENT' }))

    const [request] = requestsTo(fetchFn, RECORD)
    expect(await request?.json()).toEqual({ status: 'ABSENT' })
  })

  it('RF49_aSuccessRefetchesToday', async () => {
    const fetchFn = stubApi({
      [TODAY]: () => jsonResponse(200, emptyToday),
      [RECORD]: () => jsonResponse(200, attendance),
    })
    const view = await loadToday(createTestQueryClient())

    await act(() => view.result.current.record.mutateAsync({ bookingId: 7, status: 'ABSENT' }))

    expect(requestsTo(fetchFn, TODAY)).toHaveLength(2)
  })

  it('RF49_anApiErrorIsNotRetriedAndRefetchesToday', async () => {
    const fetchFn = stubApi({
      [TODAY]: () => jsonResponse(200, emptyToday),
      [RECORD]: () => errorResponse(409, 'capacity_full', 'No hay lugar.'),
    })
    const view = await loadToday(createTestQueryClient())

    await act(() => view.result.current.record.mutateAsync({ bookingId: 7, status: 'ABSENT' }).catch(() => undefined))

    expect(requestsTo(fetchFn, RECORD)).toHaveLength(1)
    expect(requestsTo(fetchFn, TODAY)).toHaveLength(2)
  })

  it('RF49_aCallThatNeverArrivedDoesNotRefetchToday', async () => {
    let calls = 0
    const fetchFn = stubApi({
      [TODAY]: () => jsonResponse(200, emptyToday),
      [RECORD]: () => {
        calls += 1
        throw new TypeError('Failed to fetch')
      },
    })
    const view = await loadToday(createTestQueryClient())

    await act(() =>
      view.result.current.record.mutateAsync({ bookingId: 7, status: 'ABSENT' }).catch(() => undefined),
    )

    expect(calls).toBe(1)
    expect(requestsTo(fetchFn, TODAY)).toHaveLength(1)
  })

  it('DI103_offlineTheActionRunsAtOnceInsteadOfWaitingForTheConnection', async () => {
    const fetchFn = stubApi({
      [TODAY]: () => jsonResponse(200, emptyToday),
      [RECORD]: () => jsonResponse(200, attendance),
    })
    const view = await loadToday(createTestQueryClient())
    onlineManager.setOnline(false)

    await act(() => view.result.current.record.mutateAsync({ bookingId: 7, status: 'ABSENT' }))

    expect(requestsTo(fetchFn, RECORD)).toHaveLength(1)
  })
})
