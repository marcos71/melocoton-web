import type { CalendarBooking } from '../api/makeups'
import { monthOnlyName } from './calendarMonth'
import { formatLessonDate } from './format'
import { entitlementMonthOf, type Voice } from './makeups'

/** Texts of the make-up cancellation (CU-09, DI-22): what it costs depends on the 24 hours (RN-08). */

type Cancellable = Pick<CalendarBooking, 'lessonDate' | 'startTime' | 'originalLessonDate'>

/** "la recuperación de octubre": the month of the absence the make-up recovers. */
function recoveryOf(booking: Cancellable): string {
  return booking.originalLessonDate
    ? `la recuperación de ${monthOnlyName(entitlementMonthOf(booking.originalLessonDate))}`
    : 'la recuperación del mes'
}

export type CancelDialogTexts = {
  title: string
  description: string
  confirmLabel: string
}

/** The dialog's content: the price of cancelling now, in the voice of who reads it. */
export function cancelDialogTexts(booking: Cancellable, late: boolean, voice: Voice): CancelDialogTexts {
  const title = `¿Cancelar la recuperación del ${formatLessonDate(booking.lessonDate).toLowerCase()}, ${booking.startTime}?`
  const recovery = recoveryOf(booking)
  if (!late) {
    return {
      title,
      description: `Faltan más de 24 horas: ${voice === 'student' ? 'se te devuelve' : 'se le devuelve'} ${recovery}.`,
      confirmLabel: 'Cancelar recuperación',
    }
  }
  const absence = booking.originalLessonDate
    ? `${voice === 'student' ? 'la' : 'su'} ausencia del ${formatLessonDate(booking.originalLessonDate).toLowerCase()}`
    : `${voice === 'student' ? 'la' : 'su'} ausencia`
  return {
    title,
    description: `Faltan menos de 24 horas: no ${voice === 'student' ? 'se te devuelve' : 'se le devuelve'} ${recovery} y ${absence} pasa a No recuperable.`,
    confirmLabel: 'Cancelar igual',
  }
}

/** The success text, after "Listo:". */
export function cancelSuccessText(booking: Cancellable, entitlementRestored: boolean, voice: Voice): string {
  const recovery = recoveryOf(booking)
  return entitlementRestored
    ? `Recuperación cancelada. ${voice === 'student' ? 'Se te devolvió' : 'Se le devolvió'} ${recovery}.`
    : `Recuperación cancelada. No se devolvió ${recovery}: la ausencia quedó No recuperable.`
}

/** Error texts of the cancellation by API code. */
export const CANCEL_ERRORS: Record<string, string> = {
  lesson_already_started: 'La clase ya empezó: no se puede cancelar.',
  status_conflict: 'Esa recuperación ya no está prevista.',
}

export const OFFLINE_CANCEL_REASON = 'Sin conexión: conectate para cancelar la recuperación.'
export const STARTED_CANCEL_REASON = 'Ya empezó: no se puede cancelar.'
