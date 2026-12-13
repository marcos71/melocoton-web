import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { apiClient, type ApiClient } from './client'
import { ApiError, callApi, neverArrived } from './errors'
import { lessonsQueryKey } from './lessons'
import { pendingItemsQueryKey } from './pendingItems'
import { makeupsKey, myHomeKey } from './queryKeys'
import type { components } from './schema'
import { slotsQueryKey } from './slots'
import { studentDetailKey } from './students'
import { todayQueryKey } from './today'

export type CalendarBooking = components['schemas']['CalendarBookingResponse']
export type MakeupCandidate = components['schemas']['MakeupCandidateResponse']
export type MakeupEntitlement = components['schemas']['MakeupEntitlementResponse']
export type MakeupRequest = components['schemas']['MakeupRequestResponse']
export type MakeupRequestDetail = components['schemas']['MakeupRequestDetailResponse']
export type MakeupTargets = components['schemas']['MakeupTargetsResponse']
export type MakeupTarget = components['schemas']['MakeupTargetResponse']
export type CancelledMakeup = components['schemas']['CancelledMakeupResponse']
export type PendingMakeupRequestItem = components['schemas']['PendingMakeupRequestItem']
export type RequestMakeupInput = components['schemas']['RequestMakeupRequest']
export type CounterProposeInput = components['schemas']['CounterProposeMakeupRequest']

/** Whose data a call reads: the student's own (`'me'`) or, for the lead teacher, a student's id. */
export type Who = 'me' | number

/** Common prefix of every make-up query: invalidating it refreshes all of them. */
export { makeupsKey }
export const calendarKey = (who: Who, month: string) =>
  [...makeupsKey, 'calendar', who, month] as const
export const candidatesKey = (who: Who) => [...makeupsKey, 'candidates', who] as const
export const entitlementsKey = (who: Who) => [...makeupsKey, 'entitlements', who] as const
export const targetsKey = (who: Who, originalBookingId: number) =>
  [...makeupsKey, 'targets', who, originalBookingId] as const
export const myMakeupRequestsKey = [...makeupsKey, 'mine'] as const
export const makeupRequestKey = (id: number) => [...makeupsKey, 'request', id] as const
export const targetOptionsKey = (id: number) => [...makeupsKey, 'target-options', id] as const

/** GET /students/me/calendar or /students/{id}/calendar: the bookings of one month (yyyy-MM). */
export function getCalendar(
  who: Who,
  month: string,
  client: ApiClient = apiClient,
): Promise<CalendarBooking[]> {
  const query = { month }
  return callApi(() =>
    who === 'me'
      ? client.GET('/api/v1/students/me/calendar', { params: { query } })
      : client.GET('/api/v1/students/{id}/calendar', { params: { path: { id: who }, query } }),
  ).then((response) => response.bookings)
}

/** GET .../makeup-candidates: the absences that can still be recovered. */
export function getMakeupCandidates(
  who: Who,
  client: ApiClient = apiClient,
): Promise<MakeupCandidate[]> {
  return callApi(() =>
    who === 'me'
      ? client.GET('/api/v1/students/me/makeup-candidates')
      : client.GET('/api/v1/students/{id}/makeup-candidates', { params: { path: { id: who } } }),
  )
}

/** GET .../makeup-entitlements: the recovery of each month (RF-13). */
export function getMakeupEntitlements(
  who: Who,
  client: ApiClient = apiClient,
): Promise<MakeupEntitlement[]> {
  return callApi(() =>
    who === 'me'
      ? client.GET('/api/v1/students/me/makeup-entitlements')
      : client.GET('/api/v1/students/{id}/makeup-entitlements', { params: { path: { id: who } } }),
  )
}

/** GET .../makeup-targets: the lessons with room where an absence can be recovered. */
export function getMakeupTargets(
  who: Who,
  originalBookingId: number,
  client: ApiClient = apiClient,
): Promise<MakeupTargets> {
  const query = { originalBookingId }
  return callApi(() =>
    who === 'me'
      ? client.GET('/api/v1/students/me/makeup-targets', { params: { query } })
      : client.GET('/api/v1/students/{id}/makeup-targets', {
          params: { path: { id: who }, query },
        }),
  )
}

/** GET /students/me/makeup-requests: the student's requests. */
export function listMyMakeupRequests(client: ApiClient = apiClient): Promise<MakeupRequest[]> {
  return callApi(() => client.GET('/api/v1/students/me/makeup-requests'))
}

/** POST .../makeup-requests (CU-07): the student's own, or the lead teacher's on their behalf. */
export function requestMakeup(
  who: Who,
  input: RequestMakeupInput,
  client: ApiClient = apiClient,
): Promise<MakeupRequest> {
  return callApi(() =>
    who === 'me'
      ? client.POST('/api/v1/students/me/makeup-requests', { body: input })
      : client.POST('/api/v1/students/{id}/makeup-requests', {
          params: { path: { id: who } },
          body: input,
        }),
  )
}

/** POST /students/me/makeup-requests/{requestId}/accept (RF-44). */
export function acceptCounterProposal(
  requestId: number,
  client: ApiClient = apiClient,
): Promise<MakeupRequest> {
  return callApi(() =>
    client.POST('/api/v1/students/me/makeup-requests/{requestId}/accept', {
      params: { path: { requestId } },
    }),
  )
}

/** POST /students/me/makeup-requests/{requestId}/reject (RF-44). */
export function rejectCounterProposal(
  requestId: number,
  client: ApiClient = apiClient,
): Promise<MakeupRequest> {
  return callApi(() =>
    client.POST('/api/v1/students/me/makeup-requests/{requestId}/reject', {
      params: { path: { requestId } },
    }),
  )
}

/** POST /students/me/makeup-requests/{requestId}/cancel (RF-47). */
export function cancelMyMakeupRequest(
  requestId: number,
  client: ApiClient = apiClient,
): Promise<MakeupRequest> {
  return callApi(() =>
    client.POST('/api/v1/students/me/makeup-requests/{requestId}/cancel', {
      params: { path: { requestId } },
    }),
  )
}

/** GET /makeup-requests/{id}: the lead teacher's detail of one request. */
export function getMakeupRequest(
  id: number,
  client: ApiClient = apiClient,
): Promise<MakeupRequestDetail> {
  return callApi(() => client.GET('/api/v1/makeup-requests/{id}', { params: { path: { id } } }))
}

/** GET /makeup-requests/{id}/target-options: the lessons the teacher can counter-propose. */
export function getTargetOptions(id: number, client: ApiClient = apiClient): Promise<MakeupTargets> {
  return callApi(() =>
    client.GET('/api/v1/makeup-requests/{id}/target-options', { params: { path: { id } } }),
  )
}

/** POST /makeup-requests/{id}/approve (RF-16). */
export function approveMakeupRequest(
  id: number,
  client: ApiClient = apiClient,
): Promise<MakeupRequest> {
  return callApi(() =>
    client.POST('/api/v1/makeup-requests/{id}/approve', { params: { path: { id } } }),
  )
}

/** POST /makeup-requests/{id}/reject (RF-16, DI-153): the reason is required. */
export function rejectMakeupRequest(
  id: number,
  reason: string,
  client: ApiClient = apiClient,
): Promise<MakeupRequest> {
  return callApi(() =>
    client.POST('/api/v1/makeup-requests/{id}/reject', {
      params: { path: { id } },
      body: { reason },
    }),
  )
}

/** POST /makeup-requests/{id}/counter-propose (RF-57). */
export function counterPropose(
  id: number,
  input: CounterProposeInput,
  client: ApiClient = apiClient,
): Promise<MakeupRequest> {
  return callApi(() =>
    client.POST('/api/v1/makeup-requests/{id}/counter-propose', {
      params: { path: { id } },
      body: input,
    }),
  )
}

/** POST .../bookings/{id}/cancel (CU-09): cancels a make-up; a late cancellation needs the flag (DI-22). */
export function cancelMakeup(
  who: Who,
  bookingId: number,
  acceptLateCancellation: boolean,
  client: ApiClient = apiClient,
): Promise<CancelledMakeup> {
  const body = { acceptLateCancellation }
  return callApi(() =>
    who === 'me'
      ? client.POST('/api/v1/students/me/bookings/{bookingId}/cancel', {
          params: { path: { bookingId } },
          body,
        })
      : client.POST('/api/v1/bookings/{id}/cancel', { params: { path: { id: bookingId } }, body }),
  )
}

/** A missing request is not fixed by trying again, so a 404 is not retried. */
const RETRIES = 1

export function useCalendarQuery(who: Who, month: string) {
  return useQuery({ queryKey: calendarKey(who, month), queryFn: () => getCalendar(who, month) })
}

export function useMakeupCandidatesQuery(who: Who) {
  return useQuery({ queryKey: candidatesKey(who), queryFn: () => getMakeupCandidates(who) })
}

export function useMakeupEntitlementsQuery(who: Who) {
  return useQuery({ queryKey: entitlementsKey(who), queryFn: () => getMakeupEntitlements(who) })
}

/** Only asks once an absence is chosen. */
export function useMakeupTargetsQuery(who: Who, originalBookingId: number | null) {
  return useQuery({
    queryKey: targetsKey(who, originalBookingId ?? 0),
    queryFn: () => getMakeupTargets(who, originalBookingId ?? 0),
    enabled: originalBookingId !== null,
  })
}

export function useMyMakeupRequestsQuery() {
  return useQuery({ queryKey: myMakeupRequestsKey, queryFn: () => listMyMakeupRequests() })
}

export function useMakeupRequestQuery(id: number) {
  return useQuery({
    queryKey: makeupRequestKey(id),
    queryFn: () => getMakeupRequest(id),
    enabled: Number.isInteger(id) && id > 0,
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < RETRIES,
  })
}

export function useTargetOptionsQuery(id: number) {
  return useQuery({
    queryKey: targetOptionsKey(id),
    queryFn: () => getTargetOptions(id),
    enabled: Number.isInteger(id) && id > 0,
  })
}

/**
 * Occupancy changes Hoy, the lessons and the slots; an approval changes the student's upcoming
 * lessons and the student's Inicio next lesson; the pending items feed the account menu's badge.
 */
export function refreshAfterMakeupChange(queryClient: QueryClient, studentId?: number) {
  return Promise.all([
    queryClient.invalidateQueries({ queryKey: makeupsKey }),
    queryClient.invalidateQueries({ queryKey: myHomeKey }),
    queryClient.invalidateQueries({ queryKey: pendingItemsQueryKey }),
    queryClient.invalidateQueries({ queryKey: todayQueryKey }),
    queryClient.invalidateQueries({ queryKey: lessonsQueryKey }),
    queryClient.invalidateQueries({ queryKey: slotsQueryKey }),
    ...(studentId === undefined
      ? []
      : [queryClient.invalidateQueries({ queryKey: studentDetailKey(studentId) })]),
  ])
}

/**
 * The shape every make-up action shares. `networkMode: 'always'` makes it fail at once when offline
 * instead of firing later (that would be an automatic retry). An API error or a timeout mean what is
 * on screen may be old; a call that never arrived does not.
 *
 * The refresh is not awaited: TanStack Query waits for these hook-level callbacks before running the
 * ones passed to `mutate`, and an active query that comes back first can unmount the component that
 * called it, so its navigation or notice would be lost.
 */
function useMakeupAction<Input, Result>(
  send: (input: Input) => Promise<Result>,
  studentId?: number,
) {
  const queryClient = useQueryClient()
  const refresh = () => refreshAfterMakeupChange(queryClient, studentId)
  return useMutation({
    mutationFn: send,
    networkMode: 'always',
    onSuccess: () => {
      void refresh()
    },
    onError: (error) => {
      if (!neverArrived(error)) void refresh()
    },
  })
}

export function useRequestMakeup(who: Who) {
  return useMakeupAction(
    (input: RequestMakeupInput) => requestMakeup(who, input),
    who === 'me' ? undefined : who,
  )
}

export function useCancelMakeup(who: Who) {
  return useMakeupAction(
    ({ bookingId, acceptLateCancellation }: { bookingId: number; acceptLateCancellation: boolean }) =>
      cancelMakeup(who, bookingId, acceptLateCancellation),
    who === 'me' ? undefined : who,
  )
}

export function useAcceptCounterProposal() {
  return useMakeupAction((requestId: number) => acceptCounterProposal(requestId))
}

export function useRejectCounterProposal() {
  return useMakeupAction((requestId: number) => rejectCounterProposal(requestId))
}

export function useCancelMyMakeupRequest() {
  return useMakeupAction((requestId: number) => cancelMyMakeupRequest(requestId))
}

export function useApproveMakeupRequest() {
  return useMakeupAction((id: number) => approveMakeupRequest(id))
}

export function useRejectMakeupRequest() {
  return useMakeupAction(({ id, reason }: { id: number; reason: string }) =>
    rejectMakeupRequest(id, reason),
  )
}

export function useCounterPropose() {
  return useMakeupAction(({ id, ...input }: CounterProposeInput & { id: number }) =>
    counterPropose(id, input),
  )
}

const lateCancellationSchema = z.object({ requiresConfirmation: z.literal(true) })

/** DI-22: the API refuses a late cancellation that was not confirmed and asks the screen to confirm. */
export function lateCancellationNotConfirmed(error: unknown): boolean {
  return (
    error instanceof ApiError &&
    error.code === 'late_cancellation_not_confirmed' &&
    lateCancellationSchema.safeParse(error.details).success
  )
}

const inArrearsSchema = z.object({ owedMonths: z.array(z.string()) })

/** The months an `in_arrears` error names (yyyy-MM), or none when the details are missing. */
export function owedMonthsFrom(error: unknown): string[] {
  if (!(error instanceof ApiError)) return []
  const parsed = inArrearsSchema.safeParse(error.details)
  return parsed.success ? parsed.data.owedMonths : []
}
