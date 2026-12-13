import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import {
  createTestQueryClient,
  errorResponse,
  jsonResponse,
  requestsTo,
  stubApi,
} from '../test/utils'
import { ApiError } from './errors'
import {
  getCalendar,
  getMakeupCandidates,
  getMakeupEntitlements,
  getMakeupTargets,
  lateCancellationNotConfirmed,
  owedMonthsFrom,
  useCalendarQuery,
  useCancelMakeup,
  useMakeupTargetsQuery,
  useRequestMakeup,
} from './makeups'
import { myHomeKey } from './queryKeys'

function wrapper({ children }: { children: ReactNode }) {
  return <QueryClientProvider client={createTestQueryClient()}>{children}</QueryClientProvider>
}

const request = { id: 5, studentId: 11, status: 'PENDING' }
const targets = { horizonEnd: '2027-01-01', lessons: [] }

describe('makeups api: paths', () => {
  it('RF12_calendarOfTheStudentAndOfTheTeacherHitTheirPath', async () => {
    const fetchFn = stubApi({
      'GET /api/v1/students/me/calendar': () => jsonResponse(200, { bookings: [{ id: 1 }] }),
      'GET /api/v1/students/11/calendar': () => jsonResponse(200, { bookings: [] }),
    })

    expect(await getCalendar('me', '2026-11')).toEqual([{ id: 1 }])
    expect(await getCalendar(11, '2026-11')).toEqual([])
    expect(requestsTo(fetchFn, 'GET /api/v1/students/me/calendar')[0]?.url).toContain('month=2026-11')
    expect(requestsTo(fetchFn, 'GET /api/v1/students/11/calendar')[0]?.url).toContain('month=2026-11')
  })

  it('RF13_candidatesAndEntitlementsHitTheirPathForBothVoices', async () => {
    const fetchFn = stubApi({
      'GET /api/v1/students/me/makeup-candidates': () => jsonResponse(200, []),
      'GET /api/v1/students/11/makeup-candidates': () => jsonResponse(200, []),
      'GET /api/v1/students/me/makeup-entitlements': () => jsonResponse(200, []),
      'GET /api/v1/students/11/makeup-entitlements': () => jsonResponse(200, []),
    })

    await getMakeupCandidates('me')
    await getMakeupCandidates(11)
    await getMakeupEntitlements('me')
    await getMakeupEntitlements(11)
    expect(fetchFn).toHaveBeenCalledTimes(4)
  })

  it('RF14_targetsSendTheOriginalBookingId', async () => {
    const fetchFn = stubApi({
      'GET /api/v1/students/me/makeup-targets': () => jsonResponse(200, targets),
      'GET /api/v1/students/11/makeup-targets': () => jsonResponse(200, targets),
    })

    await getMakeupTargets('me', 7)
    await getMakeupTargets(11, 7)
    expect(requestsTo(fetchFn, 'GET /api/v1/students/me/makeup-targets')[0]?.url).toContain(
      'originalBookingId=7',
    )
    expect(requestsTo(fetchFn, 'GET /api/v1/students/11/makeup-targets')[0]?.url).toContain(
      'originalBookingId=7',
    )
  })

  it('RF14_targetsDoNotAskWithoutAnAbsence', async () => {
    const fetchFn = stubApi({})
    const { result } = renderHook(() => useMakeupTargetsQuery('me', null), { wrapper })
    await new Promise((resolve) => setTimeout(resolve, 20))
    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchFn).not.toHaveBeenCalled()
  })

  it('RF14_requestPostsTheBodyToTheStudentOrToTheStudentsPath', async () => {
    const fetchFn = stubApi({
      'POST /api/v1/students/me/makeup-requests': () => jsonResponse(201, request),
      'POST /api/v1/students/11/makeup-requests': () => jsonResponse(201, request),
    })
    const body = { originalBookingId: 3, targetSlotId: 2, targetDate: '2026-11-10' }

    const mine = renderHook(() => useRequestMakeup('me'), { wrapper })
    await act(() => mine.result.current.mutateAsync(body))
    const behalf = renderHook(() => useRequestMakeup(11), { wrapper })
    await act(() => behalf.result.current.mutateAsync(body))

    const first = requestsTo(fetchFn, 'POST /api/v1/students/me/makeup-requests')[0]
    expect(await first?.json()).toEqual(body)
    const second = requestsTo(fetchFn, 'POST /api/v1/students/11/makeup-requests')[0]
    expect(await second?.json()).toEqual(body)
  })

  it('CU09_cancelSendsTheFlagToTheStudentOrToTheBookingsPath', async () => {
    const fetchFn = stubApi({
      'POST /api/v1/students/me/bookings/9/cancel': () =>
        jsonResponse(200, { booking: { id: 9 }, entitlementRestored: true }),
      'POST /api/v1/bookings/9/cancel': () =>
        jsonResponse(200, { booking: { id: 9 }, entitlementRestored: false }),
    })

    const mine = renderHook(() => useCancelMakeup('me'), { wrapper })
    await act(() => mine.result.current.mutateAsync({ bookingId: 9, acceptLateCancellation: false }))
    const teacher = renderHook(() => useCancelMakeup(11), { wrapper })
    await act(() => teacher.result.current.mutateAsync({ bookingId: 9, acceptLateCancellation: true }))

    expect(
      await requestsTo(fetchFn, 'POST /api/v1/students/me/bookings/9/cancel')[0]?.json(),
    ).toEqual({ acceptLateCancellation: false })
    expect(await requestsTo(fetchFn, 'POST /api/v1/bookings/9/cancel')[0]?.json()).toEqual({
      acceptLateCancellation: true,
    })
  })
})

describe('makeups api: refresh', () => {
  it('DI203_makeupChangeRefreshesTheHome', async () => {
    stubApi({
      'POST /api/v1/students/me/bookings/9/cancel': () =>
        jsonResponse(200, { booking: { id: 9 }, entitlementRestored: true }),
    })
    const queryClient = createTestQueryClient()
    const invalidate = vi.spyOn(queryClient, 'invalidateQueries')
    const { result } = renderHook(() => useCancelMakeup('me'), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    })

    await act(() => result.current.mutateAsync({ bookingId: 9, acceptLateCancellation: false }))

    expect(invalidate).toHaveBeenCalledWith({ queryKey: myHomeKey })
  })
})

describe('makeups api: errors and retries', () => {
  it('DI22_lateCancellationNotConfirmedIsDetected', () => {
    const late = new ApiError(409, 'late_cancellation_not_confirmed', 'x', {
      details: { requiresConfirmation: true },
    })
    const withoutDetails = new ApiError(409, 'late_cancellation_not_confirmed', 'x')
    const other = new ApiError(409, 'status_conflict', 'x', { details: { requiresConfirmation: true } })

    expect(lateCancellationNotConfirmed(late)).toBe(true)
    expect(lateCancellationNotConfirmed(withoutDetails)).toBe(false)
    expect(lateCancellationNotConfirmed(other)).toBe(false)
    expect(lateCancellationNotConfirmed(new Error('x'))).toBe(false)
  })

  it('CP04_owedMonthsAreReadFromTheInArrearsDetails', () => {
    const error = new ApiError(409, 'in_arrears', 'x', { details: { owedMonths: ['2026-10'] } })
    expect(owedMonthsFrom(error)).toEqual(['2026-10'])
    expect(owedMonthsFrom(new ApiError(409, 'in_arrears', 'x'))).toEqual([])
    expect(owedMonthsFrom('nope')).toEqual([])
  })

  it('RF18_aServerFailureOnCancelIsNeverRetried', async () => {
    const fetchFn = stubApi({
      'POST /api/v1/students/me/bookings/9/cancel': () =>
        errorResponse(500, 'internal_error', 'Falló.'),
    })
    const { result } = renderHook(() => useCancelMakeup('me'), { wrapper })

    await act(async () => {
      await result.current
        .mutateAsync({ bookingId: 9, acceptLateCancellation: false })
        .catch(() => undefined)
    })

    expect(requestsTo(fetchFn, 'POST /api/v1/students/me/bookings/9/cancel')).toHaveLength(1)
  })

  it('RF12_aReadIsRetriedOnce', async () => {
    let calls = 0
    const fetchFn = stubApi({
      'GET /api/v1/students/me/calendar': () => {
        calls += 1
        return calls === 1
          ? errorResponse(500, 'internal_error', 'Falló.')
          : jsonResponse(200, { bookings: [] })
      },
    })
    const { result } = renderHook(() => useCalendarQuery('me', '2026-11'), { wrapper })

    await waitFor(() => expect(result.current.isSuccess).toBe(true))
    expect(requestsTo(fetchFn, 'GET /api/v1/students/me/calendar')).toHaveLength(2)
  })
})
