import {
  useInfiniteQuery,
  useMutation,
  useQuery,
  useQueryClient,
} from '@tanstack/react-query'
import { z } from 'zod'
import { apiClient, type ApiClient } from './client'
import { ApiError, callApi, neverArrived } from './errors'
import { dedupeById } from './pagination'
import type { components } from './schema'
import { studentDetailKey } from './students'
import { todayQueryKey } from './today'

export type PaymentItem = components['schemas']['PaymentItemResponse']
export type PaymentPage = components['schemas']['PaymentPageResponse']
export type PaymentStanding = components['schemas']['PaymentStandingResponse']
export type PayableItems = components['schemas']['PayableItemsResponse']
export type PayableBooking = components['schemas']['DropInBookingPaymentResponse']
export type StudentPayments = components['schemas']['StudentPaymentsResponse']
export type PaymentPreviewRequest = components['schemas']['PaymentPreviewRequest']
export type PaymentPreview = components['schemas']['PaymentPreviewResponse']
export type RecordPaymentRequest = components['schemas']['RecordPaymentRequest']
export type RecordedPayment = components['schemas']['RecordedPaymentResponse']
export type ExistingPayment = components['schemas']['ExistingPayment']

export type PaymentConceptFilter = PaymentItem['concept']
export type StandingFilter = PaymentStanding['standing']
export type PaymentFilters = { studentId?: number; concept?: PaymentConceptFilter; period?: string }

/** Payments per page (DI-115). */
export const PAYMENT_PAGE_SIZE = 50

/** Common prefix of every payment query: invalidating it refreshes all of them. */
export const paymentsQueryKey = ['payments'] as const
export const paymentsListKey = [...paymentsQueryKey, 'list'] as const
export const paymentStandingsRootKey = [...paymentsQueryKey, 'standings'] as const
export const paymentStandingsKey = (standing: StandingFilter | undefined) =>
  [...paymentStandingsRootKey, standing ?? 'ALL'] as const
export const payableItemsKey = (studentId: number) =>
  [...paymentsQueryKey, 'payable', studentId] as const
export const studentPaymentsKey = (studentId: number) =>
  [...paymentsQueryKey, 'student', studentId] as const
export const myPaymentsKey = [...paymentsQueryKey, 'me'] as const

/** GET /api/v1/payments: one page, newest first. The filters travel on every page (DI-115). */
export function listPayments(
  { studentId, concept, period, cursor, limit }: PaymentFilters & { cursor?: string; limit?: number },
  client: ApiClient = apiClient,
): Promise<PaymentPage> {
  return callApi(() =>
    client.GET('/api/v1/payments', {
      params: {
        query: {
          ...(studentId === undefined ? {} : { studentId }),
          ...(concept === undefined ? {} : { concept }),
          ...(period === undefined ? {} : { period }),
          ...(cursor === undefined ? {} : { cursor }),
          ...(limit === undefined ? {} : { limit }),
        },
      },
    }),
  )
}

/** GET /api/v1/payment-standings: the active monthly students with Al día / Adeuda (CU-17 2b). */
export function listPaymentStandings(
  standing?: StandingFilter,
  client: ApiClient = apiClient,
): Promise<PaymentStanding[]> {
  return callApi(() =>
    client.GET('/api/v1/payment-standings', {
      params: { query: standing === undefined ? {} : { standing } },
    }),
  )
}

/** GET /api/v1/students/{id}/payable-items: what the form can charge a student (DI-127). */
export function getPayableItems(
  studentId: number,
  client: ApiClient = apiClient,
): Promise<PayableItems> {
  return callApi(() =>
    client.GET('/api/v1/students/{id}/payable-items', { params: { path: { id: studentId } } }),
  )
}

/** GET /api/v1/students/{id}/payments (CU-17 2c). */
export function getStudentPayments(
  studentId: number,
  client: ApiClient = apiClient,
): Promise<StudentPayments> {
  return callApi(() =>
    client.GET('/api/v1/students/{id}/payments', { params: { path: { id: studentId } } }),
  )
}

/** GET /api/v1/students/me/payments (RF-36). */
export function getMyPayments(client: ApiClient = apiClient): Promise<StudentPayments> {
  return callApi(() => client.GET('/api/v1/students/me/payments'))
}

/** POST /api/v1/payments/preview: summary and warnings, nothing is saved (DI-22). */
export function previewPayment(
  request: PaymentPreviewRequest,
  client: ApiClient = apiClient,
): Promise<PaymentPreview> {
  return callApi(() => client.POST('/api/v1/payments/preview', { body: request }))
}

/** POST /api/v1/payments (CU-16): a payment is final (RN-06). */
export function recordPayment(
  request: RecordPaymentRequest,
  client: ApiClient = apiClient,
): Promise<RecordedPayment> {
  return callApi(() => client.POST('/api/v1/payments', { body: request }))
}

const duplicateDetailsSchema = z.object({
  existingPayment: z.object({
    id: z.number(),
    amount: z.number(),
    method: z.enum(['CASH', 'TRANSFER']),
    paidOn: z.string(),
  }),
})

/** The payment a `possible_duplicate` warning or 409 names (DI-114), or `null` when the details are missing or malformed. */
export function possibleDuplicateDetails(details: unknown): ExistingPayment | null {
  const parsed = duplicateDetailsSchema.safeParse(details)
  return parsed.success ? parsed.data.existingPayment : null
}

/** The payments, page by page; the key holds the filters and never the cursor (DI-87). */
export function usePaymentsQuery(filters: PaymentFilters) {
  return useInfiniteQuery({
    queryKey: [...paymentsListKey, filters],
    queryFn: ({ pageParam }) =>
      listPayments({ ...filters, cursor: pageParam, limit: PAYMENT_PAGE_SIZE }),
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => last.nextCursor ?? undefined,
    select: (data) => dedupeById(data.pages),
  })
}

export function usePaymentStandingsQuery(standing: StandingFilter | undefined) {
  return useQuery({
    queryKey: paymentStandingsKey(standing),
    queryFn: () => listPaymentStandings(standing),
  })
}

/** What can be charged to the chosen student; it waits until there is one. */
export function usePayableItemsQuery(studentId: number | null) {
  return useQuery({
    queryKey: payableItemsKey(studentId ?? 0),
    queryFn: () => getPayableItems(studentId ?? 0),
    enabled: studentId !== null,
  })
}

/** A missing student is not fixed by trying again, so a 404 is not retried. */
const RETRIES = 1

export function useStudentPaymentsQuery(studentId: number) {
  return useQuery({
    queryKey: studentPaymentsKey(studentId),
    queryFn: () => getStudentPayments(studentId),
    enabled: Number.isInteger(studentId) && studentId > 0,
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < RETRIES,
  })
}

export function useMyPaymentsQuery() {
  return useQuery({ queryKey: myPaymentsKey, queryFn: () => getMyPayments() })
}

/** Never retried on its own: the mutation default is `retry: false`. */
export function usePreviewPayment() {
  return useMutation({ mutationFn: (request: PaymentPreviewRequest) => previewPayment(request) })
}

export function useRecordPayment() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (request: RecordPaymentRequest) => recordPayment(request),
    // After a success or any answer of the API: lists, standings and the payable items of the
    // student, the ficha and Hoy may all be old now.
    onSettled: (_result, error, request) => {
      if (neverArrived(error)) return
      void queryClient.invalidateQueries({ queryKey: paymentsQueryKey })
      void queryClient.invalidateQueries({ queryKey: studentDetailKey(request.studentId) })
      void queryClient.invalidateQueries({ queryKey: todayQueryKey })
    },
  })
}
