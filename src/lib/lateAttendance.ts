import { actionErrorText } from '../api/actionErrors'
import { ApiError } from '../api/errors'
import type { UnrecordedBookingItem } from '../api/pendingItems'
import type { AttendanceMark } from '../api/today'
import { markLabel, type AttendanceStatus } from './attendance'

/** Texts and pure helpers of the late attendance on Pendientes (DI-106, DI-107). */

export const LATE_HINT =
  'Nadie marcó la asistencia de estas clases. Podés cargarla hasta 30 días después de la clase; una vez marcada, no se puede corregir.'

export const ALL_MARKED_TEXT = 'Listo: no quedan reservas sin registrar en los últimos 30 días.'

/** One sentence that is true whether the call saved or not. */
export const LATE_TIMEOUT_TEXT =
  'La API tardó demasiado. No sabemos si se guardó. Si la reserva sigue con los botones, intentá de nuevo.'

export function lateConfirmText(name: string, mark: AttendanceMark): string {
  return `¿Marcar a ${name} como ${markLabel(mark)}? Después no se puede corregir.`
}

/** DI-109: the PWA's own text when someone else already loaded the attendance (not an error). */
export function alreadyRecordedText(name: string): string {
  return `La asistencia de ${name} ya estaba cargada, seguramente por la otra docente. Tu marca no se guardó.`
}

/** A failed late mark: a `status_conflict` is a notice with the PWA's text (DI-109); the rest keeps the API message. */
export type LateFailure = { kind: 'notice'; text: string } | { kind: 'error'; text: string }

export function lateAttendanceFailure(error: unknown, name: string): LateFailure {
  if (error instanceof ApiError && error.code === 'status_conflict') {
    return { kind: 'notice', text: alreadyRecordedText(name) }
  }
  return { kind: 'error', text: actionErrorText(error, { onTimeout: LATE_TIMEOUT_TEXT }) }
}

export type RowOutcome = { id: number } & (
  | { kind: 'success'; status: AttendanceStatus; text: string }
  | LateFailure
)

/** A row the person acted on in this visit, with the place it had in the list. */
export type TrackedRow = { item: UnrecordedBookingItem; index: number; outcome: RowOutcome | null }

export type PendingRowModel = {
  item: UnrecordedBookingItem
  /** False once the server list no longer has it: it stays in place until the person leaves. */
  listed: boolean
  outcome: RowOutcome | null
}

/**
 * The server list in the server's order, with the tracked rows that dropped out of it put back at
 * their old position, so the confirmation is read where the person tapped.
 */
export function mergeTrackedRows(items: UnrecordedBookingItem[], tracked: TrackedRow[]): PendingRowModel[] {
  const outcomeOf = new Map(tracked.map((row) => [row.item.bookingId, row.outcome]))
  const rows: PendingRowModel[] = items.map((item) => ({
    item,
    listed: true,
    outcome: outcomeOf.get(item.bookingId) ?? null,
  }))
  const listedIds = new Set(items.map((item) => item.bookingId))
  const gone = tracked
    .filter((row) => !listedIds.has(row.item.bookingId))
    .sort((a, b) => a.index - b.index)
  for (const row of gone) {
    rows.splice(Math.min(row.index, rows.length), 0, { item: row.item, listed: false, outcome: row.outcome })
  }
  return rows
}
