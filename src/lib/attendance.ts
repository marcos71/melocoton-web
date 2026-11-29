import type { AttendanceMark, TodayBooking, TodayLesson } from '../api/today'

/**
 * Texts of the attendance zone of Hoy (CU-18, DI-49, DI-103). The buttons follow `allowedMarks`, which the
 * API decides (RN-16 and its cutoff are never computed here): this module only phrases the reason a mark is not available.
 */

export type AttendanceStatus = TodayBooking['status']

const LABELS: Record<AttendanceStatus, string> = {
  SCHEDULED: 'Prevista',
  PRESENT: 'Presente',
  ABSENT: 'Ausente',
  ABSENT_RECOVERABLE: 'Ausente a recuperar',
  MADE_UP: 'Recuperada',
  CANCELLED: 'Cancelada',
  NOT_RECOVERABLE: 'No recuperable',
  UNRECORDED: 'Sin registrar',
}

/** The word of a state (DI-104: tags show only the text, no symbols). */
export function attendanceLabel(status: AttendanceStatus): string {
  return LABELS[status]
}

export const OFFLINE_REASON = 'Sin conexión. No se puede registrar ahora.'
export const CLOSED_REASON = 'Ya no se puede registrar.'
/** DI-70: the line under a recorded status. */
export const CORRECTION_DEADLINE_TEXT = 'Se puede corregir hasta las 23:59.'

export type MarkOption = { enabled: true } | { enabled: false; reason: string }

/** Per mark: enabled, or the reason in text for the disabled button (prevent before showing the error). */
export function markOptions(
  booking: Pick<TodayBooking, 'allowedMarks'>,
  lesson: Pick<TodayLesson, 'phase' | 'startTime'>,
  online: boolean,
): Record<AttendanceMark, MarkOption> {
  const option = (mark: AttendanceMark): MarkOption => {
    if (!online) return { enabled: false, reason: OFFLINE_REASON }
    if (booking.allowedMarks.includes(mark)) return { enabled: true }
    if (mark === 'PRESENT' && lesson.phase === 'UPCOMING') {
      return { enabled: false, reason: `Presente se habilita a las ${lesson.startTime}.` }
    }
    return { enabled: false, reason: CLOSED_REASON }
  }
  return { PRESENT: option('PRESENT'), ABSENT: option('ABSENT') }
}

/** The mark Corregir would apply: the opposite of the recorded one, only when the API still allows it. */
export function correctionTarget(
  booking: Pick<TodayBooking, 'status' | 'allowedMarks'>,
): AttendanceMark | null {
  const opposite: AttendanceMark | null =
    booking.status === 'PRESENT'
      ? 'ABSENT'
      : booking.status === 'ABSENT' || booking.status === 'ABSENT_RECOVERABLE'
        ? 'PRESENT'
        : null
  return opposite !== null && booking.allowedMarks.includes(opposite) ? opposite : null
}

/** DI-70, CU-18: nobody marked it by 23:59, so Hoy has no buttons; it is loaded from Pendientes. */
export const UNRECORDED_HINT = 'Nadie la marcó. Se carga desde Pendientes.'

/** Why a booking past SCHEDULED has no Corregir. */
export function correctionBlockedText(booking: Pick<TodayBooking, 'type' | 'status'>): string {
  if (booking.status === 'UNRECORDED') return UNRECORDED_HINT
  return booking.type === 'MAKEUP'
    ? 'No se corrige: es una recuperación.'
    : 'Esta asistencia ya no se puede corregir.'
}

/** The label of a mark on its button: "Ausente" or "Presente". */
export function markLabel(mark: AttendanceMark): string {
  return mark === 'PRESENT' ? 'Presente' : 'Ausente'
}

/** "Guardado. Mateo R. quedó Ausente a recuperar." */
export function savedText(name: string, status: AttendanceStatus): string {
  return `Guardado. ${name} quedó ${attendanceLabel(status)}.`
}
