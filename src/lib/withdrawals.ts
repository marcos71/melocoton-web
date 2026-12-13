import type { WithdrawalImpact } from '../api/withdrawals'
import { formatDate } from './format'
import { workshopNow } from './workshopTime'

/** The workshop's date of an instant, written "2 de nov de 2026". */
export function formatInstantDate(instant: string): string {
  return formatDate(workshopNow(new Date(instant)).date)
}

/** Joins parts as "a, b y c". */
export function joinSpanish(parts: string[]): string {
  if (parts.length <= 1) return parts.join('')
  return `${parts.slice(0, -1).join(', ')} y ${parts[parts.length - 1]}`
}

/** The day before an ISO date, "2027-01-01" gives "2026-12-31". Done in UTC: no local-time day shift. */
export function lastDayBefore(date: string): string {
  const [year = 0, month = 1, day = 1] = date.split('-').map(Number)
  return new Date(Date.UTC(year, month - 1, day - 1)).toISOString().slice(0, 10)
}

/** Why an action is disabled while a withdrawal is scheduled: "Tiene la baja programada para el {fecha}: {what}." */
export function scheduledReason(date: string, what: string): string {
  return `Tiene la baja programada para el ${formatDate(date)}: ${what}.`
}

/** The phrases of the sentences that say what a withdrawal or an enrollment change cancels. */
export const FIXED_SLOT_RELEASED = 'se libera su turno fijo'
export const UPCOMING_LESSONS_CANCELLED = 'se cancelan sus próximas clases'
export const MAKEUP_REQUEST_CANCELLED = 'se cancela su solicitud de recuperación'

/** What the withdrawal cancels, as the parts of a sentence (the same for immediate and scheduled). */
function consequenceParts(impact: WithdrawalImpact): string[] {
  const hasRequest = impact.openMakeupRequest !== undefined && impact.openMakeupRequest !== null
  const hasFixedSlot = Boolean(impact.fixedSlot)
  const parts: string[] = []
  if (hasFixedSlot) parts.push(FIXED_SLOT_RELEASED)
  if (hasFixedSlot || impact.dropInBookings.length > 0 || impact.makeupBookings.length > 0) {
    parts.push(UPCOMING_LESSONS_CANCELLED)
  }
  if (hasRequest) parts.push(MAKEUP_REQUEST_CANCELLED)
  return parts
}

/** The sentence of the confirmation dialogs of S2 and S3: what happens, with no counts. */
export function withdrawalConfirmText(impact: WithdrawalImpact): string {
  const parts = consequenceParts(impact)
  const detail = parts.length > 0 ? `: ${joinSpanish(parts)}` : ''
  if (impact.effectiveDate) {
    const date = formatDate(impact.effectiveDate)
    const lastDay = formatDate(lastDayBefore(impact.effectiveDate))
    return `Sigue activo y viene a sus clases hasta el ${lastDay}. El ${date} queda inactivo${detail}. La podés cancelar desde su ficha.`
  }
  return `Queda inactivo ahora${detail}. Para que vuelva, hay que reactivarlo.`
}

/**
 * Title of the withdrawal dialog: it says "programar" only when the withdrawal is scheduled;
 * otherwise it is the title the screen already had.
 */
export function withdrawalConfirmTitle(name: string, impact: WithdrawalImpact, immediate: string): string {
  return impact.effectiveDate
    ? `¿Programar la baja de ${name} para el ${formatDate(impact.effectiveDate)}?`
    : immediate
}

export function withdrawalConfirmLabel(impact: WithdrawalImpact, immediate: string): string {
  return impact.effectiveDate ? 'Sí, programar la baja' : immediate
}

/** What the student reads once the teacher scheduled their withdrawal (DI-187). */
export function studentScheduledText(effectiveDate: string): string {
  return `Tu baja se aplica el ${formatDate(effectiveDate)}. Hasta el ${formatDate(lastDayBefore(effectiveDate))} seguís viniendo a tus clases.`
}

/** Why a student cannot ask for the withdrawal (CU-10): only a monthly student with a fixed slot can. */
export const CANNOT_REQUEST_REASON =
  'Solo un alumno mensual con turno fijo pide la baja. Si querés dejar el taller, avisale a la docente.'

/**
 * The one line of Inicio about the student's withdrawal (DI-246): a scheduled date comes before a
 * pending request (DI-187). `null` when there is nothing to say.
 */
export function withdrawalSummaryText(scheduledDate: string | null, hasPending: boolean): string | null {
  if (scheduledDate) return `Baja programada para el ${formatDate(scheduledDate)}`
  return hasPending ? 'Pediste la baja. Está pendiente.' : null
}
