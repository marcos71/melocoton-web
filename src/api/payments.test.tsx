import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { toApiError } from './errors'
import {
  PAYMENT_PAGE_SIZE,
  getMyPayments,
  getPayableItems,
  getStudentPayments,
  listPaymentStandings,
  listPayments,
  possibleDuplicateDetails,
  previewPayment,
  recordPayment,
  usePayableItemsQuery,
  usePaymentsQuery,
  useRecordPayment,
  paymentsListKey,
  payableItemsKey,
  type PaymentItem,
  type RecordPaymentRequest,
} from './payments'
import { studentDetailKey } from './students'
import { todayQueryKey } from './today'
import { createTestQueryClient, errorResponse, jsonResponse, requestsTo, stubApi } from '../test/utils'

function payment(id: number): PaymentItem {
  return {
    id,
    amount: 25000,
    concept: 'MONTHLY_FEE',
    period: '2026-11',
    method: 'CASH',
    paidOn: '2026-11-05',
    recordedAt: '2026-11-05T15:00:00Z',
    recordedBy: { id: 1, name: 'Ana' },
    student: { id: 7, name: 'Lucía P.' },
  }
}

function wrapperFor(queryClient: QueryClient) {
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
  }
}

const LIST = 'GET /api/v1/payments'

const recordRequest: RecordPaymentRequest = {
  studentId: 7,
  concept: 'MONTHLY_FEE',
  period: '2026-11',
  amount: 25000,
  paidOn: '2026-11-05',
  method: 'CASH',
  confirmDuplicate: false,
}

const existing = { id: 3, amount: 25000, method: 'CASH', paidOn: '2026-11-02' }

describe('possibleDuplicateDetails', () => {
  it('RF35_readsTheExistingPaymentOfADuplicate', () => {
    expect(possibleDuplicateDetails({ existingPayment: existing })).toEqual(existing)
  })

  it('RF35_returnsNullWhenTheDetailsAreMissingOrMalformed', () => {
    expect(possibleDuplicateDetails(undefined)).toBeNull()
    expect(possibleDuplicateDetails({})).toBeNull()
    expect(possibleDuplicateDetails({ existingPayment: { ...existing, method: 'BARTER' } })).toBeNull()
    expect(
      possibleDuplicateDetails(
        toApiError(409, { error: { code: 'possible_duplicate', message: 'x' } }).details,
      ),
    ).toBeNull()
  })
})

describe('payment requests', () => {
  it('RF37_listPaymentsSendsOnlyTheFiltersItHas', async () => {
    const fetchFn = stubApi({ [LIST]: () => jsonResponse(200, { items: [], nextCursor: null }) })

    await listPayments({ studentId: 7, concept: 'MONTHLY_FEE', period: '2026-11', limit: 50 })
    await listPayments({})

    const [full, empty] = requestsTo(fetchFn, LIST)
    const fullUrl = new URL(full?.url ?? '')
    expect(fullUrl.searchParams.get('studentId')).toBe('7')
    expect(fullUrl.searchParams.get('concept')).toBe('MONTHLY_FEE')
    expect(fullUrl.searchParams.get('period')).toBe('2026-11')
    expect(fullUrl.searchParams.get('limit')).toBe('50')
    expect(new URL(empty?.url ?? '').search).toBe('')
  })

  it('RF37_listPaymentStandingsSendsTheStandingOnlyWhenGiven', async () => {
    const fetchFn = stubApi({
      'GET /api/v1/payment-standings': () => jsonResponse(200, []),
    })

    await listPaymentStandings('IN_ARREARS')
    await listPaymentStandings()

    const [filtered, all] = requestsTo(fetchFn, 'GET /api/v1/payment-standings')
    expect(new URL(filtered?.url ?? '').searchParams.get('standing')).toBe('IN_ARREARS')
    expect(new URL(all?.url ?? '').search).toBe('')
  })

  it('RF34_theReadsGoToTheirPaths', async () => {
    const fetchFn = stubApi({
      'GET /api/v1/students/7/payable-items': () =>
        jsonResponse(200, { enrollmentType: 'MONTHLY', periods: [], dropInBookings: [] }),
      'GET /api/v1/students/7/payments': () =>
        jsonResponse(200, {
          enrollmentType: 'MONTHLY',
          owedMonths: [],
          dropInBookings: [],
          payments: [],
        }),
      'GET /api/v1/students/me/payments': () =>
        jsonResponse(200, {
          enrollmentType: 'MONTHLY',
          owedMonths: [],
          dropInBookings: [],
          payments: [],
        }),
    })

    await getPayableItems(7)
    await getStudentPayments(7)
    await getMyPayments()

    expect(requestsTo(fetchFn, 'GET /api/v1/students/7/payable-items')).toHaveLength(1)
    expect(requestsTo(fetchFn, 'GET /api/v1/students/7/payments')).toHaveLength(1)
    expect(requestsTo(fetchFn, 'GET /api/v1/students/me/payments')).toHaveLength(1)
  })

  it('RF34_previewAndRecordSendTheBody', async () => {
    const fetchFn = stubApi({
      'POST /api/v1/payments/preview': () =>
        jsonResponse(200, { summary: { ...recordRequest }, warnings: [] }),
      'POST /api/v1/payments': () =>
        jsonResponse(201, { payment: { id: 1 }, owedMonths: [], paymentStanding: 'UP_TO_DATE' }),
    })
    const previewBody = {
      studentId: 7,
      concept: 'MONTHLY_FEE' as const,
      period: '2026-11',
      amount: 25000,
      paidOn: '2026-11-05',
      method: 'CASH' as const,
    }

    await previewPayment(previewBody)
    await recordPayment({ ...recordRequest, confirmDuplicate: true })

    const [preview] = requestsTo(fetchFn, 'POST /api/v1/payments/preview')
    const [record] = requestsTo(fetchFn, 'POST /api/v1/payments')
    expect(await preview?.json()).toEqual(previewBody)
    expect(await record?.json()).toEqual({ ...recordRequest, confirmDuplicate: true })
  })
})

describe('usePaymentsQuery pagination', () => {
  it('DI115_theFirstPageSendsNoCursorAndTheNextOneDoes', async () => {
    const fetchFn = stubApi({
      [LIST]: (request) =>
        new URL(request.url).searchParams.get('cursor')
          ? jsonResponse(200, { items: [payment(2)], nextCursor: null })
          : jsonResponse(200, { items: [payment(1)], nextCursor: 'abc' }),
    })

    const { result } = renderHook(() => usePaymentsQuery({ studentId: 7 }), {
      wrapper: wrapperFor(createTestQueryClient()),
    })
    await waitFor(() => expect(result.current.hasNextPage).toBe(true))
    await act(() => result.current.fetchNextPage())

    await waitFor(() => expect(result.current.data).toHaveLength(2))
    const [first, second] = requestsTo(fetchFn, LIST).map((request) => new URL(request.url))
    expect(first?.searchParams.has('cursor')).toBe(false)
    expect(first?.searchParams.get('limit')).toBe(String(PAYMENT_PAGE_SIZE))
    expect(second?.searchParams.get('cursor')).toBe('abc')
    expect(second?.searchParams.get('studentId')).toBe('7')
  })

  it('DI87_aPaymentRepeatedAcrossPagesShowsOnce', async () => {
    stubApi({
      [LIST]: (request) =>
        new URL(request.url).searchParams.get('cursor')
          ? jsonResponse(200, { items: [payment(1), payment(2)], nextCursor: null })
          : jsonResponse(200, { items: [payment(1)], nextCursor: 'abc' }),
    })

    const { result } = renderHook(() => usePaymentsQuery({}), {
      wrapper: wrapperFor(createTestQueryClient()),
    })
    await waitFor(() => expect(result.current.hasNextPage).toBe(true))
    await act(() => result.current.fetchNextPage())

    await waitFor(() => expect(result.current.data?.map((item) => item.id)).toEqual([1, 2]))
  })
})

describe('usePayableItemsQuery', () => {
  it('RF34_doesNotAskUntilThereIsAStudent', async () => {
    const fetchFn = stubApi({})

    const { result } = renderHook(() => usePayableItemsQuery(null), {
      wrapper: wrapperFor(createTestQueryClient()),
    })

    expect(result.current.fetchStatus).toBe('idle')
    expect(fetchFn).not.toHaveBeenCalled()
  })
})

describe('useRecordPayment', () => {
  function seedCaches(queryClient: QueryClient) {
    queryClient.setQueryData([...paymentsListKey, {}], { pages: [], pageParams: [] })
    queryClient.setQueryData(payableItemsKey(7), { enrollmentType: 'MONTHLY', periods: [], dropInBookings: [] })
    queryClient.setQueryData(studentDetailKey(7), { id: 7 })
    queryClient.setQueryData(todayQueryKey, { lessons: [] })
  }

  function isInvalidated(queryClient: QueryClient, key: readonly unknown[]) {
    return queryClient.getQueryState(key)?.isInvalidated
  }

  it('RF34_aRecordedPaymentRefreshesTheListsTheFichaAndHoy', async () => {
    stubApi({
      'POST /api/v1/payments': () =>
        jsonResponse(201, { payment: { id: 1 }, owedMonths: [], paymentStanding: 'UP_TO_DATE' }),
    })
    const queryClient = createTestQueryClient()
    seedCaches(queryClient)
    const { result } = renderHook(() => useRecordPayment(), { wrapper: wrapperFor(queryClient) })

    await act(() => result.current.mutateAsync(recordRequest))

    expect(isInvalidated(queryClient, [...paymentsListKey, {}])).toBe(true)
    expect(isInvalidated(queryClient, payableItemsKey(7))).toBe(true)
    expect(isInvalidated(queryClient, studentDetailKey(7))).toBe(true)
    expect(isInvalidated(queryClient, todayQueryKey)).toBe(true)
  })

  it('RF34_anAnswerOfTheApiAlsoRefreshes', async () => {
    stubApi({
      'POST /api/v1/payments': () => errorResponse(409, 'possible_duplicate', 'Repetido.'),
    })
    const queryClient = createTestQueryClient()
    seedCaches(queryClient)
    const { result } = renderHook(() => useRecordPayment(), { wrapper: wrapperFor(queryClient) })

    await act(() => result.current.mutateAsync(recordRequest).catch(() => undefined))

    expect(isInvalidated(queryClient, payableItemsKey(7))).toBe(true)
  })

  it('RF34_aCallThatNeverArrivedRefreshesNothing', async () => {
    stubApi({
      'POST /api/v1/payments': () => {
        throw new TypeError('Failed to fetch')
      },
    })
    const queryClient = createTestQueryClient()
    seedCaches(queryClient)
    const { result } = renderHook(() => useRecordPayment(), { wrapper: wrapperFor(queryClient) })

    await act(() => result.current.mutateAsync(recordRequest).catch(() => undefined))

    expect(isInvalidated(queryClient, payableItemsKey(7))).toBe(false)
  })
})
