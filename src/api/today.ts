import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient, type ApiClient } from './client'
import { callApi, neverArrived } from './errors'
import type { components } from './schema'

export type TodayResponse = components['schemas']['TodayResponse']
export type TodayLesson = components['schemas']['TodayLessonResponse']
export type TodayBooking = components['schemas']['TodayBookingResponse']
export type TodayPiece = components['schemas']['TodayPieceResponse']
export type NextLesson = components['schemas']['NextLessonResponse']
export type AttendanceResult = components['schemas']['AttendanceResponse']
export type AttendanceMark = components['schemas']['RecordAttendanceRequest']['status']

export type RecordAttendanceInput = { bookingId: number; status: AttendanceMark }

export const todayQueryKey = ['today'] as const

/** Hoy refreshes by itself every minute: Presente opens at the start and the other teacher's marks show up (DI-103). */
export const TODAY_REFETCH_MS = 60_000

/** GET /api/v1/today (CU-05). */
export function getToday(client: ApiClient = apiClient): Promise<TodayResponse> {
  return callApi(() => client.GET('/api/v1/today'))
}

/** POST /api/v1/bookings/{id}/record-attendance (CU-18): marks or corrects. */
export function recordAttendance(
  { bookingId, status }: RecordAttendanceInput,
  client: ApiClient = apiClient,
): Promise<AttendanceResult> {
  return callApi(() =>
    client.POST('/api/v1/bookings/{id}/record-attendance', {
      params: { path: { id: bookingId } },
      body: { status },
    }),
  )
}

export function useTodayQuery() {
  return useQuery({
    queryKey: todayQueryKey,
    queryFn: () => getToday(),
    refetchInterval: TODAY_REFETCH_MS,
  })
}

/**
 * Both attendance actions run with `networkMode: 'always'`: offline they fail at once instead of
 * waiting for the connection and firing later, which would be an automatic retry. The mutation
 * stays pending until Hoy is fresh, so the card never shows the old state next to the new text.
 */
function useTodayMutation<Input>(send: (input: Input) => Promise<AttendanceResult>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: send,
    networkMode: 'always',
    onSuccess: () => queryClient.invalidateQueries({ queryKey: todayQueryKey }),
    // An API error or a timeout mean the card on screen may be old; a call that never arrived does not.
    onError: (error) =>
      neverArrived(error) ? undefined : queryClient.invalidateQueries({ queryKey: todayQueryKey }),
  })
}

export function useRecordAttendance() {
  return useTodayMutation((input: RecordAttendanceInput) => recordAttendance(input))
}
