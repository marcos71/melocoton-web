import { useRef, useState } from 'react'
import { useRecordLateAttendance, type UnrecordedBookingItem } from '../api/pendingItems'
import type { AttendanceMark } from '../api/today'
import { savedText } from '../lib/attendance'
import {
  lateAttendanceFailure,
  mergeTrackedRows,
  type RowOutcome,
  type TrackedRow,
} from '../lib/lateAttendance'

/**
 * The late attendance of Pendientes (DI-106, DI-107). Every row marked in this visit is tracked
 * with its place in the list, so it stays on screen with its outcome after the refetch drops it.
 * The state is local: leaving the screen clears it.
 */
export function usePendingActions(items: UnrecordedBookingItem[]) {
  const mutation = useRecordLateAttendance()
  const [tracked, setTracked] = useState<TrackedRow[]>([])
  const counter = useRef(0)

  function setOutcome(bookingId: number, build: (id: number) => RowOutcome) {
    counter.current += 1
    const outcome = build(counter.current)
    setTracked((rows) => rows.map((row) => (row.item.bookingId === bookingId ? { ...row, outcome } : row)))
  }

  function markLate(item: UnrecordedBookingItem, index: number, mark: AttendanceMark) {
    const bookingId = item.bookingId
    // The snapshot goes in before the call: the refetch can land first and the row must not vanish.
    setTracked((rows) =>
      rows.some((row) => row.item.bookingId === bookingId)
        ? rows.map((row) => (row.item.bookingId === bookingId ? { ...row, outcome: null } : row))
        : [...rows, { item, index, outcome: null }],
    )
    mutation.mutate(
      { bookingId, status: mark },
      {
        onSuccess: (result) =>
          setOutcome(bookingId, (id) => ({
            id,
            kind: 'success',
            status: result.booking.status,
            text: savedText(item.student.name, result.booking.status),
          })),
        onError: (error) =>
          setOutcome(bookingId, (id) => ({ id, ...lateAttendanceFailure(error, item.student.name) })),
      },
    )
  }

  return {
    rows: mergeTrackedRows(items, tracked),
    saving: mutation.isPending
      ? { bookingId: mutation.variables.bookingId, mark: mutation.variables.status }
      : null,
    busy: mutation.isPending,
    markLate,
    markedCount: tracked.filter((row) => row.outcome?.kind === 'success').length,
  }
}
