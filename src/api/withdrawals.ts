import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { apiClient, type ApiClient } from './client'
import { callApi, neverArrived, retryRead } from './errors'
import { pendingItemsQueryKey } from './pendingItems'
import { studentDetailKey, withdrawalsKey } from './queryKeys'
import type { components } from './schema'
import type { StudentProfile } from './students'
import { refreshAfterStudentChange } from './studentRefresh'

export type WithdrawalImpact = components['schemas']['WithdrawalImpactResponse']
export type WithdrawalRequest = components['schemas']['WithdrawalRequestResponse']
export type WithdrawalRequestDetail = components['schemas']['WithdrawalRequestDetailResponse']
export type MyWithdrawalRequests = components['schemas']['MyWithdrawalRequestsResponse']
export type WithdrawalResult = components['schemas']['WithdrawalResultResponse']
export type AppliedWithdrawal = components['schemas']['AppliedWithdrawalResponse']
/** What an applied withdrawal, a direct one or an enrollment change cancelled, as counts. */
export type Cancelled = components['schemas']['CancelledResponse']

export { withdrawalsKey } from './queryKeys'
export const myWithdrawalRequestsKey = [...withdrawalsKey, 'mine'] as const
export const withdrawalRequestKey = (id: number) => [...withdrawalsKey, 'request', id] as const
export const withdrawalImpactKey = (studentId: number) =>
  [...withdrawalsKey, 'impact', studentId] as const

/** The body of a withdrawal: a blank reason counts as none, so it is not sent. */
export function reasonBody(reason?: string): { reason?: string } {
  const trimmed = reason?.trim()
  return trimmed ? { reason: trimmed } : {}
}

/** GET /api/v1/students/{id}/withdrawal-impact (CU-11 b). */
export function getWithdrawalImpact(id: number, client: ApiClient = apiClient): Promise<WithdrawalImpact> {
  return callApi(() => client.GET('/api/v1/students/{id}/withdrawal-impact', { params: { path: { id } } }))
}

/** POST /api/v1/students/{id}/withdraw (CU-11 b). */
export function withdrawStudent(
  id: number,
  reason?: string,
  client: ApiClient = apiClient,
): Promise<WithdrawalResult> {
  return callApi(() =>
    client.POST('/api/v1/students/{id}/withdraw', { params: { path: { id } }, body: reasonBody(reason) }),
  )
}

/** GET /api/v1/withdrawal-requests/{id} (CU-11 a). */
export function getWithdrawalRequest(
  id: number,
  client: ApiClient = apiClient,
): Promise<WithdrawalRequestDetail> {
  return callApi(() => client.GET('/api/v1/withdrawal-requests/{id}', { params: { path: { id } } }))
}

/** POST /api/v1/withdrawal-requests/{id}/apply (CU-11 a). */
export function applyWithdrawalRequest(
  id: number,
  client: ApiClient = apiClient,
): Promise<AppliedWithdrawal> {
  return callApi(() =>
    client.POST('/api/v1/withdrawal-requests/{id}/apply', { params: { path: { id } } }),
  )
}

/** GET /api/v1/students/me/withdrawal-requests (CU-10). */
export function getMyWithdrawalRequests(client: ApiClient = apiClient): Promise<MyWithdrawalRequests> {
  return callApi(() => client.GET('/api/v1/students/me/withdrawal-requests'))
}

/** POST /api/v1/students/me/withdrawal-requests (CU-10, RF-20). */
export function requestWithdrawal(reason?: string, client: ApiClient = apiClient): Promise<WithdrawalRequest> {
  return callApi(() =>
    client.POST('/api/v1/students/me/withdrawal-requests', { body: reasonBody(reason) }),
  )
}

/** POST /api/v1/students/me/withdrawal-requests/{requestId}/cancel (CU-10). */
export function cancelMyWithdrawalRequest(
  requestId: number,
  client: ApiClient = apiClient,
): Promise<WithdrawalRequest> {
  return callApi(() =>
    client.POST('/api/v1/students/me/withdrawal-requests/{requestId}/cancel', {
      params: { path: { requestId } },
    }),
  )
}

/** POST /api/v1/students/{id}/scheduled-withdrawal/cancel (RF-21, DI-187): the student stays active. */
export function cancelScheduledWithdrawal(
  id: number,
  client: ApiClient = apiClient,
): Promise<StudentProfile> {
  return callApi(() =>
    client.POST('/api/v1/students/{id}/scheduled-withdrawal/cancel', { params: { path: { id } } }),
  )
}

function validId(id: number): boolean {
  return Number.isInteger(id) && id > 0
}

export function useWithdrawalImpactQuery(studentId: number) {
  return useQuery({
    queryKey: withdrawalImpactKey(studentId),
    queryFn: () => getWithdrawalImpact(studentId),
    enabled: validId(studentId),
    retry: retryRead,
  })
}

export function useWithdrawalRequestQuery(id: number) {
  return useQuery({
    queryKey: withdrawalRequestKey(id),
    queryFn: () => getWithdrawalRequest(id),
    enabled: validId(id),
    retry: retryRead,
  })
}

export function useMyWithdrawalRequestsQuery() {
  return useQuery({
    queryKey: myWithdrawalRequestsKey,
    queryFn: () => getMyWithdrawalRequests(),
    retry: retryRead,
  })
}

/**
 * The shape every withdrawal action shares. `networkMode: 'always'` makes it fail at once when
 * offline instead of firing later (that would be an automatic retry). After an API error or a
 * timeout what is on screen may be old; a call that never arrived does not change anything.
 * The refresh is not awaited, so the screen's own navigation after success is not lost.
 */
function useWithdrawalAction<Input, Result>(
  send: (input: Input) => Promise<Result>,
  onDone: (queryClient: QueryClient, result: Result) => void,
  onFailed: (queryClient: QueryClient) => void,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: send,
    networkMode: 'always',
    onSuccess: (result) => onDone(queryClient, result),
    onError: (error) => {
      if (!neverArrived(error)) onFailed(queryClient)
    },
  })
}

export function useWithdrawStudent(studentId: number) {
  return useWithdrawalAction(
    (reason: string | undefined) => withdrawStudent(studentId, reason),
    (queryClient, result) => {
      queryClient.setQueryData(studentDetailKey(studentId), result.student)
      void refreshAfterStudentChange(queryClient, studentId, { detailWritten: true })
    },
    (queryClient) => {
      void queryClient.invalidateQueries({ queryKey: withdrawalImpactKey(studentId) })
      void queryClient.invalidateQueries({ queryKey: studentDetailKey(studentId) })
    },
  )
}

export function useCancelScheduledWithdrawal(studentId: number) {
  return useWithdrawalAction(
    () => cancelScheduledWithdrawal(studentId),
    (queryClient, profile) => {
      queryClient.setQueryData(studentDetailKey(studentId), profile)
      void refreshAfterStudentChange(queryClient, studentId, { detailWritten: true })
    },
    (queryClient) => {
      void queryClient.invalidateQueries({ queryKey: withdrawalImpactKey(studentId) })
      void queryClient.invalidateQueries({ queryKey: studentDetailKey(studentId) })
    },
  )
}

export function useApplyWithdrawalRequest(id: number) {
  return useWithdrawalAction(
    () => applyWithdrawalRequest(id),
    // The response has no profile, so the students are read again.
    (queryClient) => void refreshAfterStudentChange(queryClient),
    (queryClient) => {
      void queryClient.invalidateQueries({ queryKey: withdrawalRequestKey(id) })
      void queryClient.invalidateQueries({ queryKey: pendingItemsQueryKey })
    },
  )
}

export function useRequestWithdrawal() {
  return useWithdrawalAction(
    (reason: string | undefined) => requestWithdrawal(reason),
    (queryClient) => void queryClient.invalidateQueries({ queryKey: myWithdrawalRequestsKey }),
    (queryClient) => void queryClient.invalidateQueries({ queryKey: myWithdrawalRequestsKey }),
  )
}

export function useCancelMyWithdrawalRequest() {
  return useWithdrawalAction(
    (requestId: number) => cancelMyWithdrawalRequest(requestId),
    (queryClient) => void queryClient.invalidateQueries({ queryKey: myWithdrawalRequestsKey }),
    (queryClient) => void queryClient.invalidateQueries({ queryKey: myWithdrawalRequestsKey }),
  )
}
