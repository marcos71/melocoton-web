import type { EnrollmentChangeImpact } from '../api/students'
import {
  FIXED_SLOT_RELEASED,
  joinSpanish,
  MAKEUP_REQUEST_CANCELLED,
  UPCOMING_LESSONS_CANCELLED,
} from './withdrawals'

function dropInClassesText(count: number): string {
  return count === 1 ? '1 clase suelta' : `${count} clases sueltas`
}

/** Whether the change cancels something, so the teacher confirms first. */
export function needsConfirm(impact: EnrollmentChangeImpact): boolean {
  if (impact.to === 'MONTHLY') return impact.dropInBookings.length > 0
  return (
    Boolean(impact.fixedSlot) ||
    impact.makeupBookings.length > 0 ||
    Boolean(impact.openMakeupRequest) ||
    impact.pendingWithdrawalRequest
  )
}

/** The sentence of the confirmation dialog: what the change cancels or closes. */
export function confirmText(impact: EnrollmentChangeImpact): string {
  const parts: string[] = []
  if (impact.to === 'MONTHLY') {
    parts.push(`se cancelan ${dropInClassesText(impact.dropInBookings.length)}`)
  } else {
    if (impact.fixedSlot) parts.push(FIXED_SLOT_RELEASED)
    if (impact.fixedSlot || impact.makeupBookings.length > 0) parts.push(UPCOMING_LESSONS_CANCELLED)
    if (impact.openMakeupRequest) parts.push(MAKEUP_REQUEST_CANCELLED)
    if (impact.pendingWithdrawalRequest) parts.push('se cierra su solicitud de baja')
  }
  const text = joinSpanish(parts)
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`
}
