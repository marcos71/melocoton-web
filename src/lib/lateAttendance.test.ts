import { ApiError, NETWORK_ERROR } from '../api/errors'
import type { UnrecordedBookingItem } from '../api/pendingItems'
import {
  LATE_TIMEOUT_TEXT,
  lateAttendanceFailure,
  lateConfirmText,
  mergeTrackedRows,
  type RowOutcome,
  type TrackedRow,
} from './lateAttendance'

function item(bookingId: number): UnrecordedBookingItem {
  return {
    bookingId,
    slotId: 1,
    lessonDate: '2026-11-03',
    startTime: '18:00',
    endTime: '20:00',
    student: { id: bookingId, name: `Alumna ${bookingId}`, phone: '1155550000' },
  }
}

const OUTCOME: RowOutcome = { id: 1, kind: 'error', text: 'x' }
const ids = (rows: { item: UnrecordedBookingItem }[]) => rows.map((row) => row.item.bookingId)

describe('lateAttendanceFailure', () => {
  const NAME = 'Ana P.'

  it('DI106_unreachableSaysNothingWasSaved', () => {
    const error = new ApiError(0, NETWORK_ERROR, 'x', { reason: 'unreachable' })
    const failure = lateAttendanceFailure(error, NAME)
    expect(failure.kind).toBe('error')
    expect(failure.text).toContain('No se guardó nada.')
  })

  it('DI106_timeoutUsesTheTextThatIsTrueInBothOutcomes', () => {
    const error = new ApiError(0, NETWORK_ERROR, 'x', { reason: 'timeout' })
    expect(lateAttendanceFailure(error, NAME)).toEqual({ kind: 'error', text: LATE_TIMEOUT_TEXT })
  })

  it('DI106_aServerFailureHasItsOwnText', () => {
    expect(lateAttendanceFailure(new ApiError(500, 'internal', 'x'), NAME)).toEqual({
      kind: 'error',
      text: 'Algo falló en la API. Probá de nuevo en un rato.',
    })
  })

  it('DI109_statusConflictIsANoticeWithTheStudentsName', () => {
    const failure = lateAttendanceFailure(new ApiError(409, 'status_conflict', 'La marcó otra persona.'), NAME)
    expect(failure).toEqual({
      kind: 'notice',
      text: 'La asistencia de Ana P. ya estaba cargada, seguramente por la otra docente. Tu marca no se guardó.',
    })
    expect(failure.text).not.toContain('La marcó otra persona.')
  })

  it('DI109_otherConflictsKeepTheApiMessageAsAnError', () => {
    expect(
      lateAttendanceFailure(new ApiError(409, 'late_attendance_window_closed', 'Pasaron 30 días.'), NAME),
    ).toEqual({ kind: 'error', text: 'Pasaron 30 días.' })
    expect(
      lateAttendanceFailure(new ApiError(409, 'attendance_correction_blocked', 'No se corrige.'), NAME),
    ).toEqual({ kind: 'error', text: 'No se corrige.' })
  })
})

describe('lateConfirmText', () => {
  it('DI107_namesTheStudentAndTheMark', () => {
    expect(lateConfirmText('Ana P.', 'PRESENT')).toBe(
      '¿Marcar a Ana P. como Presente? Después no se puede corregir.',
    )
    expect(lateConfirmText('Ana P.', 'ABSENT')).toBe(
      '¿Marcar a Ana P. como Ausente? Después no se puede corregir.',
    )
  })
})

describe('mergeTrackedRows', () => {
  const track = (bookingId: number, index: number, outcome: RowOutcome | null = null): TrackedRow => ({
    item: item(bookingId),
    index,
    outcome,
  })

  it('DI106_withoutTrackedRowsItIsTheServerList', () => {
    const rows = mergeTrackedRows([item(1), item(2)], [])
    expect(ids(rows)).toEqual([1, 2])
    expect(rows.every((row) => row.listed && row.outcome === null)).toBe(true)
  })

  it('DI106_aTrackedRowStillListedCarriesItsOutcome', () => {
    const rows = mergeTrackedRows([item(1), item(2)], [track(2, 1, OUTCOME)])
    expect(rows.map((row) => row.outcome)).toEqual([null, OUTCOME])
    expect(rows.map((row) => row.listed)).toEqual([true, true])
  })

  it('DI107_aGoneRowKeepsItsPlaceInTheMiddle', () => {
    const rows = mergeTrackedRows([item(1), item(3)], [track(2, 1, OUTCOME)])
    expect(ids(rows)).toEqual([1, 2, 3])
    expect(rows[1]).toMatchObject({ listed: false, outcome: OUTCOME })
  })

  it('DI107_aGoneRowPastTheEndGoesLast', () => {
    const rows = mergeTrackedRows([item(1)], [track(2, 5, OUTCOME)])
    expect(ids(rows)).toEqual([1, 2])
  })

  it('DI107_severalGoneRowsKeepTheirOrder', () => {
    const rows = mergeTrackedRows([item(2), item(4)], [track(3, 2), track(1, 0)])
    expect(ids(rows)).toEqual([1, 2, 3, 4])
  })

  it('DI107_whenEverythingIsGoneAllRowsStay', () => {
    const rows = mergeTrackedRows([], [track(2, 1), track(1, 0)])
    expect(ids(rows)).toEqual([1, 2])
    expect(rows.every((row) => !row.listed)).toBe(true)
  })
})
