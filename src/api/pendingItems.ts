import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient, type ApiClient } from './client'
import { callApi, neverArrived } from './errors'
import type { components } from './schema'
import { todayQueryKey, type AttendanceResult, type RecordAttendanceInput } from './today'

export type PendingItems = components['schemas']['PendingItemsResponse']
export type UnrecordedBookingsGroup = components['schemas']['UnrecordedBookingsGroup']
export type UnrecordedBookingItem = components['schemas']['UnrecordedBookingItem']

export const pendingItemsQueryKey = ['pending-items'] as const

/** GET /api/v1/pending-items (DI-94, DI-95): bookings that were never marked, newest first. */
export function listPendingItems(client: ApiClient = apiClient): Promise<PendingItems> {
  return callApi(() => client.GET('/api/v1/pending-items'))
}

/** `enabled` keeps the account menu from asking when the person is a student. */
export function usePendingItemsQuery({ enabled = true }: { enabled?: boolean } = {}) {
  return useQuery({
    queryKey: pendingItemsQueryKey,
    queryFn: () => listPendingItems(),
    enabled,
  })
}

/** POST /api/v1/bookings/{id}/late-attendance (DI-106): the one final mark of an unrecorded booking. */
export function recordLateAttendance(
  { bookingId, status }: RecordAttendanceInput,
  client: ApiClient = apiClient,
): Promise<AttendanceResult> {
  return callApi(() =>
    client.POST('/api/v1/bookings/{id}/late-attendance', {
      params: { path: { id: bookingId } },
      body: { status },
    }),
  )
}

/**
 * `networkMode: 'always'` makes it fail at once when offline instead of firing later (that would be
 * an automatic retry). It stays pending until the list is fresh, and Hoy is refreshed too because a
 * lesson that just closed may still be cached there.
 */
export function useRecordLateAttendance() {
  const queryClient = useQueryClient()
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: pendingItemsQueryKey }),
      queryClient.invalidateQueries({ queryKey: todayQueryKey }),
    ])
  return useMutation({
    mutationFn: (input: RecordAttendanceInput) => recordLateAttendance(input),
    networkMode: 'always',
    onSuccess: refresh,
    // An API error or a timeout mean the list on screen may be old; a call that never arrived does not.
    onError: (error) => (neverArrived(error) ? undefined : refresh()),
  })
}
