import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient, type ApiClient } from './client'
import { callApi, neverArrived, retryRead } from './errors'
import type { components } from './schema'
import { refreshAfterStudentChange } from './studentRefresh'

export type LessonClosureImpact = components['schemas']['LessonClosureImpactResponse']
export type CloseLessonRequest = components['schemas']['CloseLessonRequest']
export type CloseLessonResult = components['schemas']['CloseLessonResponse']
export type ClosureDropIn = components['schemas']['ClosureDropInResponse']

export type CloseLessonInput = { slotId: number; lessonDate: string; reason: string }

/**
 * Outside `lessonsQueryKey` on purpose: refreshing the lessons after a close must not read the
 * preview again (same reasoning as `slotDeactivationImpactKey`).
 */
export const lessonClosureImpactKey = (slotId: number, lessonDate: string) =>
  ['lesson-closure-impact', slotId, lessonDate] as const

/** GET /api/v1/slots/{slotId}/lessons/{lessonDate}/closure-impact (CU-19, RF-51). */
export function getLessonClosureImpact(
  slotId: number,
  lessonDate: string,
  client: ApiClient = apiClient,
): Promise<LessonClosureImpact> {
  return callApi(() =>
    client.GET('/api/v1/slots/{slotId}/lessons/{lessonDate}/closure-impact', {
      params: { path: { slotId, lessonDate } },
    }),
  )
}

/** POST /api/v1/slots/{slotId}/lessons/{lessonDate}/close (CU-19, RF-51, RN-17). */
export function closeLesson(
  slotId: number,
  lessonDate: string,
  body: CloseLessonRequest,
  client: ApiClient = apiClient,
): Promise<CloseLessonResult> {
  return callApi(() =>
    client.POST('/api/v1/slots/{slotId}/lessons/{lessonDate}/close', {
      params: { path: { slotId, lessonDate } },
      body,
    }),
  )
}

/** Read fresh on every entry to the impact step (`gcTime: 0`): it is a preview of what the close will do. */
export function useLessonClosureImpactQuery(slotId: number | null, lessonDate: string | null) {
  return useQuery({
    queryKey: lessonClosureImpactKey(slotId ?? 0, lessonDate ?? ''),
    queryFn: () => getLessonClosureImpact(slotId ?? 0, lessonDate ?? ''),
    enabled: slotId !== null && lessonDate !== null,
    retry: retryRead,
    gcTime: 0,
  })
}

/**
 * `networkMode: 'always'` makes it fail at once when offline. A close changes bookings, requests,
 * make-ups and calendars, so everything a student change refreshes is refreshed, also after an
 * error that may have reached the API (a timeout, a conflict). The action is never retried.
 */
export function useCloseLesson() {
  const queryClient = useQueryClient()
  const refresh = () => refreshAfterStudentChange(queryClient)
  return useMutation({
    mutationFn: ({ slotId, lessonDate, reason }: CloseLessonInput) =>
      closeLesson(slotId, lessonDate, { reason }),
    networkMode: 'always',
    onSuccess: (_result, { slotId, lessonDate }) => {
      // The lesson is closed: its preview is over. After an error it stays, for a screen that retries.
      queryClient.removeQueries({ queryKey: lessonClosureImpactKey(slotId, lessonDate) })
      void refresh()
    },
    onError: (error) => {
      if (!neverArrived(error)) void refresh()
    },
  })
}
