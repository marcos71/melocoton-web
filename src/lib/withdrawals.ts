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

/** The sentence of the confirmation dialogs of S2 and S3: what happens, with no counts. */
export function withdrawalConfirmText(impact: WithdrawalImpact): string {
  const hasRequest = impact.openMakeupRequest !== undefined && impact.openMakeupRequest !== null
  const hasFixedSlot = Boolean(impact.fixedSlot)
  const parts: string[] = []
  if (hasFixedSlot) parts.push('se libera su turno fijo')
  if (hasFixedSlot || impact.dropInBookings.length > 0 || impact.makeupBookings.length > 0) {
    parts.push('se cancelan sus próximas clases')
  }
  if (hasRequest) parts.push('se cancela su solicitud de recuperación')
  const detail = parts.length > 0 ? `: ${joinSpanish(parts)}` : ''
  return `Queda inactivo ahora${detail}. Para que vuelva, hay que reactivarlo.`
}

/** Why a student cannot ask for the withdrawal (CU-10): only a monthly student with a fixed slot can. */
export const CANNOT_REQUEST_REASON =
  'Solo un alumno mensual con turno fijo pide la baja. Si querés dejar el taller, avisale a la docente.'
