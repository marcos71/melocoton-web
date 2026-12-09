import type { QueryClient } from '@tanstack/react-query'
import { lessonsQueryKey } from './lessons'
import { pendingItemsQueryKey } from './pendingItems'
import {
  enrollmentChangeImpactKey,
  enrollmentChangeImpactRootKey,
  makeupsKey,
  paymentsQueryKey,
  paymentStandingsRootKey,
  studentDetailKey,
  studentDirectoryRootKey,
  studentPaymentsKey,
  studentsListKey,
  studentsQueryKey,
  withdrawalsKey,
} from './queryKeys'
import { slotsQueryKey } from './slots'
import { todayQueryKey } from './today'

/**
 * What a teacher's action on a student changes elsewhere (withdraw, apply, reactivate, enrollment
 * change): the lists, the pending items, who owes, the slots and lessons, and the student's own data.
 *
 * `detailWritten`: the caller already stored the fresh profile, so the detail is only marked stale
 * (`refetchType: 'none'`) instead of being read again.
 */
export function refreshAfterStudentChange(
  queryClient: QueryClient,
  studentId?: number,
  { detailWritten = false }: { detailWritten?: boolean } = {},
) {
  const refetchDetail = !(detailWritten && studentId !== undefined)
  const keys = [
    studentsListKey,
    studentDirectoryRootKey,
    pendingItemsQueryKey,
    paymentStandingsRootKey,
    slotsQueryKey,
    lessonsQueryKey,
    todayQueryKey,
    withdrawalsKey,
    // The calendar shows the fixed bookings a withdrawal cancels or an undo generates again.
    makeupsKey,
    // Without a student (an applied request has none), every student's data and payments are old.
    studentId === undefined ? paymentsQueryKey : studentPaymentsKey(studentId),
    studentId === undefined ? enrollmentChangeImpactRootKey : enrollmentChangeImpactKey(studentId),
  ]
  const detailKey = studentId === undefined ? studentsQueryKey : studentDetailKey(studentId)
  return Promise.all([
    ...keys.map((queryKey) => queryClient.invalidateQueries({ queryKey })),
    queryClient.invalidateQueries({ queryKey: detailKey, refetchType: refetchDetail ? 'active' : 'none' }),
  ])
}
