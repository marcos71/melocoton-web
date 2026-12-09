import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { createTestQueryClient, errorResponse, jsonResponse, requestsTo, stubApi } from '../test/utils'
import { pendingItemsQueryKey } from './pendingItems'
import { slotDetailKey, slotsListKey, useDeactivateSlot, useSlotDeactivationImpactQuery } from './slots'
import {
  studentDetailKey,
  studentsListKey,
  useChangeEnrollmentType,
  useEnrollmentChangeImpactQuery,
  useReactivateStudent,
  useStudentQuery,
} from './students'
import {
  reasonBody,
  useCancelScheduledWithdrawal,
  useApplyWithdrawalRequest,
  useCancelMyWithdrawalRequest,
  useRequestWithdrawal,
  useWithdrawalImpactQuery,
  useWithdrawalRequestQuery,
  useWithdrawStudent,
  myWithdrawalRequestsKey,
} from './withdrawals'
import { lessonsQueryKey } from './lessons'
import { calendarKey } from './makeups'

function setup() {
  const queryClient: QueryClient = createTestQueryClient()
  function wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
  return { queryClient, wrapper }
}

const cancelled = { fixedBookings: 2, dropInBookings: 0, makeupBookings: 1, makeupRequests: 0 }
const profile = { id: 11, name: 'Lucía Pérez', active: false }
const request = { id: 5, status: 'APPLIED', createdAt: '2026-11-01T10:00:00Z' }

describe('withdrawals api: paths and bodies', () => {
  it('CU11_withdrawPostsTheTrimmedReasonAndAnEmptyOneIsOmitted', async () => {
    const fetchFn = stubApi({
      'POST /api/v1/students/11/withdraw': () => jsonResponse(200, { student: profile, cancelled }),
    })
    const { wrapper } = setup()
    const { result } = renderHook(() => useWithdrawStudent(11), { wrapper })

    await act(() => result.current.mutateAsync('  Se muda  '))
    await act(() => result.current.mutateAsync('   '))
    await act(() => result.current.mutateAsync(undefined))

    const bodies = await Promise.all(
      requestsTo(fetchFn, 'POST /api/v1/students/11/withdraw').map((r) => r.json()),
    )
    expect(bodies).toEqual([{ reason: 'Se muda' }, {}, {}])
    expect(reasonBody('')).toEqual({})
  })

  it('CU10_requestAndCancelHitTheStudentsPaths', async () => {
    const fetchFn = stubApi({
      'POST /api/v1/students/me/withdrawal-requests': () => jsonResponse(201, request),
      'POST /api/v1/students/me/withdrawal-requests/5/cancel': () => jsonResponse(200, request),
    })
    const { wrapper } = setup()
    const asking = renderHook(() => useRequestWithdrawal(), { wrapper })
    const cancelling = renderHook(() => useCancelMyWithdrawalRequest(), { wrapper })

    await act(() => asking.result.current.mutateAsync('Me mudo'))
    await act(() => cancelling.result.current.mutateAsync(5))

    expect(
      await requestsTo(fetchFn, 'POST /api/v1/students/me/withdrawal-requests')[0]?.json(),
    ).toEqual({ reason: 'Me mudo' })
    expect(
      requestsTo(fetchFn, 'POST /api/v1/students/me/withdrawal-requests/5/cancel'),
    ).toHaveLength(1)
  })

  it('CU11_readsHitTheirPathsAndA404IsNotRetried', async () => {
    const fetchFn = stubApi({
      'GET /api/v1/students/11/withdrawal-impact': () => jsonResponse(200, { studentId: 11 }),
      'GET /api/v1/withdrawal-requests/5': () => errorResponse(404, 'not_found', 'No existe.'),
    })
    const { wrapper } = setup()
    const impact = renderHook(() => useWithdrawalImpactQuery(11), { wrapper })
    const detail = renderHook(() => useWithdrawalRequestQuery(5), { wrapper })

    await waitFor(() => expect(impact.result.current.isSuccess).toBe(true))
    await waitFor(() => expect(detail.result.current.isError).toBe(true))
    expect(requestsTo(fetchFn, 'GET /api/v1/withdrawal-requests/5')).toHaveLength(1)
  })

  it('RF05_enrollmentChangeAndReactivateSendTheTypeAndTheImpactAsksForIt', async () => {
    const fetchFn = stubApi({
      'GET /api/v1/students/11/enrollment-change-impact': () => jsonResponse(200, { studentId: 11 }),
      'POST /api/v1/students/11/change-enrollment-type': () =>
        jsonResponse(200, { student: profile, cancelled }),
      'POST /api/v1/students/11/reactivate': () => jsonResponse(200, { ...profile, active: true }),
    })
    const { queryClient, wrapper } = setup()
    const impact = renderHook(() => useEnrollmentChangeImpactQuery(11, 'DROP_IN'), { wrapper })
    const change = renderHook(() => useChangeEnrollmentType(11), { wrapper })
    const reactivate = renderHook(() => useReactivateStudent(11), { wrapper })

    await waitFor(() => expect(impact.result.current.isSuccess).toBe(true))
    await act(() => change.result.current.mutateAsync('DROP_IN'))
    await act(() => reactivate.result.current.mutateAsync('MONTHLY'))

    expect(requestsTo(fetchFn, 'GET /api/v1/students/11/enrollment-change-impact')[0]?.url).toContain('to=DROP_IN')
    expect(
      await requestsTo(fetchFn, 'POST /api/v1/students/11/change-enrollment-type')[0]?.json(),
    ).toEqual({ enrollmentType: 'DROP_IN' })
    expect(await requestsTo(fetchFn, 'POST /api/v1/students/11/reactivate')[0]?.json()).toEqual({
      enrollmentType: 'MONTHLY',
    })
    // The returned profile is the student's data now.
    expect(queryClient.getQueryData(studentDetailKey(11))).toEqual({ ...profile, active: true })
  })

  it('RF06_deactivationHitsItsPaths', async () => {
    const fetchFn = stubApi({
      'GET /api/v1/slots/3/deactivation-impact': () => jsonResponse(200, { fixedBookings: 0 }),
      'POST /api/v1/slots/3/deactivate': () => jsonResponse(200, { slot: { id: 3 } }),
    })
    const { wrapper } = setup()
    const impact = renderHook(() => useSlotDeactivationImpactQuery(3), { wrapper })
    const deactivate = renderHook(() => useDeactivateSlot(3), { wrapper })

    await waitFor(() => expect(impact.result.current.isSuccess).toBe(true))
    await act(() => deactivate.result.current.mutateAsync())

    expect(requestsTo(fetchFn, 'POST /api/v1/slots/3/deactivate')).toHaveLength(1)
  })
})

describe('withdrawals api: cache', () => {
  it('RF21_applyInvalidatesPendingAndStudent', async () => {
    stubApi({
      'POST /api/v1/withdrawal-requests/5/apply': () =>
        jsonResponse(200, { request, cancelled }),
    })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(pendingItemsQueryKey, { total: 1 })
    queryClient.setQueryData(studentDetailKey(11), profile)
    const { result } = renderHook(() => useApplyWithdrawalRequest(5), { wrapper })

    await act(() => result.current.mutateAsync())

    expect(queryClient.getQueryState(pendingItemsQueryKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(studentDetailKey(11))?.isInvalidated).toBe(true)
  })

  it('RF06_deactivateInvalidatesSlotsAndLessons', async () => {
    stubApi({ 'POST /api/v1/slots/3/deactivate': () => jsonResponse(200, { slot: { id: 3 } }) })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(slotsListKey, [])
    queryClient.setQueryData(slotDetailKey(3), { id: 3 })
    queryClient.setQueryData([...lessonsQueryKey, {}], [])
    queryClient.setQueryData(studentDetailKey(11), profile)
    const { result } = renderHook(() => useDeactivateSlot(3), { wrapper })

    await act(() => result.current.mutateAsync())

    expect(queryClient.getQueryState(slotsListKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(slotDetailKey(3))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState([...lessonsQueryKey, {}])?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(studentDetailKey(11))?.isInvalidated).toBe(true)
  })

  it('CU10_requestingOrCancellingRefreshesTheStudentsRequests', async () => {
    stubApi({ 'POST /api/v1/students/me/withdrawal-requests': () => jsonResponse(201, request) })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(myWithdrawalRequestsKey, { canRequest: true, items: [] })
    const { result } = renderHook(() => useRequestWithdrawal(), { wrapper })

    await act(() => result.current.mutateAsync(undefined))

    expect(queryClient.getQueryState(myWithdrawalRequestsKey)?.isInvalidated).toBe(true)
  })
})

describe('withdrawals api: scheduled withdrawal (DI-187)', () => {
  it('RF21_cancelScheduledPostsWritesTheProfileAndRefreshesTheLists', async () => {
    const fetchFn = stubApi({
      'POST /api/v1/students/11/scheduled-withdrawal/cancel': () =>
        jsonResponse(200, { ...profile, active: true, withdrawalEffectiveDate: null }),
    })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(studentsListKey, [])
    queryClient.setQueryData(pendingItemsQueryKey, { total: 0 })
    queryClient.setQueryData(calendarKey(11, '2026-11'), { bookings: [] })
    const { result } = renderHook(() => useCancelScheduledWithdrawal(11), { wrapper })

    await act(() => result.current.mutateAsync())

    expect(requestsTo(fetchFn, 'POST /api/v1/students/11/scheduled-withdrawal/cancel')).toHaveLength(1)
    expect(queryClient.getQueryData(studentDetailKey(11))).toEqual({
      ...profile,
      active: true,
      withdrawalEffectiveDate: null,
    })
    expect(queryClient.getQueryState(studentsListKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(pendingItemsQueryKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(calendarKey(11, '2026-11'))?.isInvalidated).toBe(true)
  })

  it('RF21_withdrawingDoesNotReadTheWrittenProfileAgainButRefreshesTheRest', async () => {
    const fetchFn = stubApi({
      'GET /api/v1/students/11': () => jsonResponse(200, { ...profile, active: true }),
      'POST /api/v1/students/11/withdraw': () => jsonResponse(200, { student: profile, cancelled }),
    })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(studentsListKey, [])
    queryClient.setQueryData(pendingItemsQueryKey, { total: 0 })
    const { result } = renderHook(
      () => ({ student: useStudentQuery(11), withdraw: useWithdrawStudent(11) }),
      { wrapper },
    )
    await waitFor(() => expect(result.current.student.isSuccess).toBe(true))
    expect(requestsTo(fetchFn, 'GET /api/v1/students/11')).toHaveLength(1)

    await act(() => result.current.withdraw.mutateAsync(undefined))

    expect(requestsTo(fetchFn, 'GET /api/v1/students/11')).toHaveLength(1)
    expect(queryClient.getQueryData(studentDetailKey(11))).toEqual(profile)
    expect(queryClient.getQueryState(studentDetailKey(11))?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(studentsListKey)?.isInvalidated).toBe(true)
    expect(queryClient.getQueryState(pendingItemsQueryKey)?.isInvalidated).toBe(true)
  })

  it('RF21_aFailedCancelRefreshesTheProfile', async () => {
    stubApi({
      'POST /api/v1/students/11/scheduled-withdrawal/cancel': () =>
        errorResponse(409, 'status_conflict', 'Ya no está programada.'),
    })
    const { queryClient, wrapper } = setup()
    queryClient.setQueryData(studentDetailKey(11), profile)
    const { result } = renderHook(() => useCancelScheduledWithdrawal(11), { wrapper })

    await act(() => result.current.mutateAsync().catch(() => undefined))

    expect(queryClient.getQueryState(studentDetailKey(11))?.isInvalidated).toBe(true)
  })
})
