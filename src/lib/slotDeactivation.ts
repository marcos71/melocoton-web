import type { SlotDeactivationImpact } from '../api/slots'
import { joinSpanish } from './withdrawals'

export type FixedStudent = SlotDeactivationImpact['fixedStudents'][number]
export type LeavingStudent = FixedStudent & { withdrawalEffectiveDate: string }

/** Whether deactivating the slot affects nobody. */
export function isNothing(impact: SlotDeactivationImpact): boolean {
  return (
    impact.fixedStudents.length === 0 &&
    impact.makeupBookings.length === 0 &&
    impact.openRequests.length === 0 &&
    impact.dropInBookings.length === 0
  )
}

function isLeaving(student: FixedStudent): student is LeavingStudent {
  return Boolean(student.withdrawalEffectiveDate)
}

/**
 * DI-191: a fixed student with a scheduled withdrawal leaves now (`leaving`); the rest only lose the
 * slot (`staying`). Only a staying student can have a pending withdrawal request (`withRequest`).
 */
export function splitFixed(impact: SlotDeactivationImpact) {
  const staying: FixedStudent[] = []
  const leaving: LeavingStudent[] = []
  for (const student of impact.fixedStudents) {
    if (isLeaving(student)) leaving.push(student)
    else staying.push(student)
  }
  return { staying, leaving, withRequest: staying.filter((student) => student.pendingWithdrawalRequest) }
}

/** The names of the students, as "a, b y c". */
export const names = (students: FixedStudent[]) => joinSpanish(students.map((student) => student.name))

/** DI-190: the request line of the review, and its clause in the dialog and the Done state. */
export function requestsText(withRequest: FixedStudent[], one: string, many: string): string {
  return withRequest.length === 1 ? one : many
}

/** The sentence of the confirmation: who loses the fixed slot, what is cancelled, what is given back. */
export function confirmText(impact: SlotDeactivationImpact): string {
  const { staying, leaving, withRequest } = splitFixed(impact)
  const hasLessons =
    impact.fixedStudents.length > 0 || impact.makeupBookings.length > 0 || impact.dropInBookings.length > 0
  const returned = impact.makeupBookings.length
  const stayingClause =
    staying.length === 0
      ? []
      : [`${staying.length === 1 ? '1 alumno queda' : `${staying.length} alumnos quedan`} sin turno fijo`]
  const leavingClause =
    leaving.length === 0
      ? []
      : [
          leaving.length === 1
            ? '1 alumno con baja programada queda inactivo desde hoy'
            : `${leaving.length} alumnos con baja programada quedan inactivos desde hoy`,
        ]
  const students = [...stayingClause, ...leavingClause].join(' y ')
  const parts = [
    students ? `${students}; ` : '',
    hasLessons ? 'se cancelan las clases de este turno que no empezaron' : 'no se cancela ninguna clase',
    returned > 0
      ? ` y se ${returned === 1 ? 'devuelve 1 recuperación' : `devuelven ${returned} recuperaciones`}`
      : '',
    withRequest.length > 0
      ? `, ${requestsText(
          withRequest,
          `se cierra la solicitud de baja de ${names(withRequest)}`,
          `se cierran las solicitudes de baja de ${names(withRequest)}`,
        )}`
      : '',
    '. No se puede volver a activar.',
  ]
  const text = parts.join('')
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`
}
