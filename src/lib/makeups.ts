import type { CalendarBooking, MakeupCandidate, MakeupEntitlement, MakeupRequest } from '../api/makeups'
import type { StudentHome } from '../api/me'
import { formatNumericDate, monthOnlyName } from './calendarMonth'
import { formatLessonDate, MONTHS } from './format'
import { formatMonthList, formatPeriod } from './payments'
import { addDays, workshopNow, workshopToday } from './workshopTime'

/** Texts and rules of the make-up screens (CU-06 to CU-09). The PWA never decides what the API allows. */

/** Who reads the text: the student about themselves, or the lead teacher about the student. */
export type Voice = 'student' | 'teacher'

export type EntitlementStatus = MakeupEntitlement['status']
export type RequestStatus = MakeupRequest['status']
export type CloseReason = NonNullable<MakeupRequest['closeReason']>
/** ABSENCE: an absence to recover (RN-01). EXCEPTIONAL: a lesson the workshop closed (RF-63, D-36). */
export type OriginKind = MakeupCandidate['kind']
export type CancellationReason = NonNullable<CalendarBooking['cancellationReason']>

const ENTITLEMENT_LABELS: Record<EntitlementStatus, string> = {
  AVAILABLE: 'Disponible',
  RESERVED: 'En curso',
  CONSUMED: 'Usado',
  EXPIRED: 'Vencido',
}

/** DI-147: the state of a month's recovery. */
export function entitlementLabel(status: EntitlementStatus): string {
  return ENTITLEMENT_LABELS[status]
}

/** DI-166: only the months with something to recover, or with a recovery in progress, are listed (newest first). */
export function entitlementsToShow(entitlements: readonly MakeupEntitlement[]): MakeupEntitlement[] {
  return entitlements
    .filter((entitlement) => entitlement.recoverableAbsences > 0 || entitlement.status === 'RESERVED')
    .sort((a, b) => b.entitlementMonth.localeCompare(a.entitlementMonth))
}

const REQUEST_STATUS_LABELS: Record<RequestStatus, string> = {
  PENDING: 'Pendiente',
  COUNTER_PROPOSED: 'Contrapropuesta',
  APPROVED: 'Aprobada',
  REJECTED: 'Rechazada',
  CANCELLED: 'Cancelada',
}

export function requestStatusLabel(status: RequestStatus): string {
  return REQUEST_STATUS_LABELS[status]
}

const CLOSE_REASON_TEXTS: Record<Exclude<CloseReason, 'REJECTION'>, Record<Voice, string>> = {
  EXPIRED: {
    student: 'venció. No usaste tu recuperación del mes.',
    teacher: 'venció. No usó su recuperación del mes.',
  },
  CANCELLATION: { student: 'se canceló.', teacher: 'se canceló.' },
  BOOKING_CANCELLED: { student: 'se canceló la recuperación.', teacher: 'se canceló la recuperación.' },
  TARGET_UNAVAILABLE: {
    student: 'la clase propuesta ya no estaba disponible.',
    teacher: 'la clase propuesta ya no estaba disponible.',
  },
  WORKSHOP_CLOSURE: { student: 'cierre del taller.', teacher: 'cierre del taller.' },
  SLOT_DEACTIVATED: { student: 'se desactivó el turno.', teacher: 'se desactivó el turno.' },
  WITHDRAWAL: { student: 'baja.', teacher: 'baja.' },
  ENROLLMENT_CHANGE: { student: 'cambio de modalidad.', teacher: 'cambio de modalidad.' },
}

/**
 * Why a closed request closed, to follow "Motivo: ". A rejection shows the teacher's own words
 * (plain text, DI-153). `null` while the request is open or approved.
 */
export function closeReasonText(
  request: Pick<MakeupRequest, 'closeReason' | 'reason'> & { original: { kind: OriginKind } },
  voice: Voice,
): string | null {
  const { closeReason, reason } = request
  if (closeReason === null || closeReason === undefined) return null
  if (closeReason === 'REJECTION') return reason?.trim() ? reason : 'se rechazó.'
  if (closeReason === 'EXPIRED' && request.original.kind === 'EXCEPTIONAL') return 'venció.'
  return CLOSE_REASON_TEXTS[closeReason][voice]
}

const CANCELLATION_LABELS: Record<CancellationReason, Record<Voice, string>> = {
  STUDENT: { student: 'La cancelaste', teacher: 'Cancelada por el alumno' },
  TEACHER: { student: 'La canceló la docente', teacher: 'La canceló la docente' },
  WORKSHOP_CLOSURE: { student: 'Cierre del taller', teacher: 'Cierre del taller' },
  WITHDRAWAL: { student: 'Baja', teacher: 'Baja' },
  ENROLLMENT_CHANGE: { student: 'Cambio de modalidad', teacher: 'Cambio de modalidad' },
  SLOT_DEACTIVATED: { student: 'Turno desactivado', teacher: 'Turno desactivado' },
}

/** RF-12: why a booking was cancelled, to follow "Motivo: ". */
export function cancellationReasonLabel(reason: CancellationReason, voice: Voice): string {
  return CANCELLATION_LABELS[reason][voice]
}

/** "octubre 2026" from "2026-10". */
export function monthName(month: string): string {
  return formatPeriod(month)
}

/** Only the month: "octubre" from "2026-10". */
function monthOnly(month: string | null | undefined): string {
  return MONTHS[Number((month ?? '').split('-')[1]) - 1] ?? ''
}

/** The month (yyyy-MM) of the recovery a lesson counts against. */
export function entitlementMonthOf(lessonDate: string): string {
  return lessonDate.slice(0, 7)
}

export const OFFLINE_REQUEST_REASON = 'Sin conexión: conectate para pedir la recuperación.'

export type BlockLink = { to: string; label: string }

export type RequestBlock = { reason: string; link: BlockLink | null }

/** Where each way out of a block lives (they depend on who is asking). */
export type BlockPaths = { payments: string; requests: string }

/** The months a student owes, as the reason shown where a make-up cannot be requested. */
export function arrearsText(owedMonths: readonly string[], voice: Voice): string {
  const months = owedMonths.length > 0 ? formatMonthList(owedMonths) : 'la mensualidad'
  return voice === 'student'
    ? `Adeudás ${months}. Cuando la docente registre tu pago vas a poder pedirla.`
    : `Adeuda ${months}.`
}

/** The way out of an arrears block. */
export function paymentsLink(to: string, voice: Voice): BlockLink {
  return { to, label: voice === 'student' ? 'Ver mi estado de pago' : 'Ver sus pagos' }
}

/** The way out of an open-request block. */
export function requestsLink(to: string, voice: Voice): BlockLink {
  return { to, label: voice === 'student' ? 'Ir a Mis solicitudes' : 'Ir a Pendientes' }
}

/**
 * The first reason a make-up cannot be requested now, in the order of CU-07, with the way out when
 * there is one (arrears: payments; open request: requests; offline: none), or `null` when it can.
 */
export function requestBlock(
  {
    standing,
    owedMonths,
    hasOpenRequest,
    online,
  }: {
    standing: StudentHome['paymentStanding'] | null
    owedMonths: readonly string[]
    hasOpenRequest: boolean
    online: boolean
  },
  voice: Voice,
  paths: BlockPaths,
): RequestBlock | null {
  if (standing === 'IN_ARREARS') {
    return { reason: arrearsText(owedMonths, voice), link: paymentsLink(paths.payments, voice) }
  }
  if (hasOpenRequest) {
    return {
      reason:
        voice === 'student'
          ? 'Ya tenés una solicitud abierta. Esperá la respuesta o cancelala desde Inicio.'
          : 'Ya tiene una solicitud pendiente: resolvela en Pendientes.',
      link: requestsLink(paths.requests, voice),
    }
  }
  return online ? null : { reason: OFFLINE_REQUEST_REASON, link: null }
}

/** "dd/mm" of a date (yyyy-MM-dd). */
function dayAndMonth(date: string): string {
  const [, month = '', day = ''] = date.split('-')
  return `${day}/${month}`
}

/** Why this lesson cannot be chosen now (D-60, CP-05), or `undefined` when it can. */
export function candidateUnavailableReason(
  candidate: Pick<MakeupCandidate, 'kind' | 'entitlementMonth' | 'entitlementStatus' | 'requestableFrom'>,
  today: string,
  voice: Voice,
): string | undefined {
  if (candidate.kind === 'EXCEPTIONAL') {
    // DI-217: for an exceptional, the status is the exceptional's own, never the month's.
    if (candidate.entitlementStatus === 'RESERVED') {
      return 'La recuperación de esta clase ya está reservada.'
    }
    if (candidate.entitlementStatus !== 'AVAILABLE') return 'Esa clase no se puede recuperar.'
  } else if (candidate.entitlementStatus === 'RESERVED') {
    return `La recuperación de ${monthOnly(candidate.entitlementMonth)} ya está reservada para otra clase.`
  }
  if (candidate.requestableFrom > today) {
    const from =
      candidate.requestableFrom === addDays(today, 1)
        ? 'mañana'
        : `el ${dayAndMonth(candidate.requestableFrom)}`
    return voice === 'student' ? `La podés pedir desde ${from}.` : `Se puede pedir desde ${from}.`
  }
  return undefined
}

/**
 * DI-244, DI-247: how many candidates are still to recover. A candidate whose recovery is already
 * reserved is not counted, and an exceptional counts only while its own status is AVAILABLE.
 * One that can only be requested from a later date still counts.
 */
export function countToRecover(candidates: Pick<MakeupCandidate, 'kind' | 'entitlementStatus'>[]): number {
  return candidates.filter((candidate) =>
    candidate.kind === 'EXCEPTIONAL'
      ? candidate.entitlementStatus === 'AVAILABLE'
      : candidate.entitlementStatus !== 'RESERVED',
  ).length
}

/**
 * DI-248: Inicio offers "Recuperar" only when something is left to recover and the student is not in
 * arrears (the debt banner already says why). The standing comes from the API (RN-12).
 */
export function showRecoverHint(
  recoverable: number,
  standing: StudentHome['paymentStanding'] | undefined,
): boolean {
  return recoverable > 0 && standing !== 'IN_ARREARS'
}

/** DI-240: what a candidate is and until when it can be requested, under its date. */
export function candidateSubtitle(candidate: Pick<MakeupCandidate, 'kind' | 'requestDeadline'>): string {
  const until = `hasta el ${formatNumericDate(candidate.requestDeadline)}`
  return candidate.kind === 'EXCEPTIONAL'
    ? `Cancelada por cierre del taller · Recuperación excepcional · ${until}`
    : `Ausente a recuperar · ${until}`
}

/** "no usa tu recuperación de octubre": an exceptional never spends the month's right (RN-01, RF-63). */
export function exceptionalNote(lessonDate: string, voice: Voice): string {
  const month = monthOnlyName(entitlementMonthOf(lessonDate))
  return `no usa ${voice === 'student' ? 'tu' : 'su'} recuperación de ${month}`
}

/** DI-218: what the request recovers, on Pendientes or on Mis solicitudes; `date` is already formatted. */
export function originText(kind: OriginKind, date: string, place: 'pending' | 'myRequests'): string {
  if (place === 'pending') {
    return kind === 'EXCEPTIONAL' ? `Clase cerrada del ${date} · Recuperación excepcional` : `Ausencia del ${date}`
  }
  return kind === 'EXCEPTIONAL' ? `Recuperación excepcional del ${date}` : `Recuperación del ${date}`
}

/** DI-202: what the lead teacher confirms when approving; `date` is already formatted. */
export function approveDialogText(
  kind: OriginKind,
  studentName: string,
  date: string,
  startTime: string,
): string {
  const reservation = `Reservás lugar a ${studentName} el ${date}, ${startTime}.`
  return kind === 'EXCEPTIONAL'
    ? `${reservation} Es una recuperación excepcional: no usa su recuperación del mes. Si se cancela con menos de 24 horas, no se le devuelve.`
    : `${reservation} Si se cancela con menos de 24 horas, el derecho no se devuelve.`
}

/** The request still waiting for an answer: there is at most one (RN-19). */
export function openRequest<T extends Pick<MakeupRequest, 'status'>>(
  requests: readonly T[],
): T | undefined {
  return requests.find((entry) => entry.status === 'PENDING' || entry.status === 'COUNTER_PROPOSED')
}

function timeLeftText(totalMinutes: number): string {
  const hours = Math.floor(totalMinutes / 60)
  const minutes = totalMinutes % 60
  return hours > 0 ? `${hours} h ${minutes} min` : `${minutes} min`
}

/**
 * RN-19: how long the student has to answer a counter-proposal ("Quedan 23 h 12 min para responder")
 * and when it expires ("Vence mañana a las 09:30"), in the workshop zone. `null` once it expired.
 */
export function counterProposalDeadline(
  expiresAt: string,
  now: Date,
): { left: string; until: string } | null {
  const expires = new Date(expiresAt)
  const minutesLeft = Math.floor((expires.getTime() - now.getTime()) / 60_000)
  if (minutesLeft <= 0) return null
  const { date, time } = workshopNow(expires)
  const today = workshopToday(now)
  const day =
    date === today
      ? 'hoy'
      : date === addDays(today, 1)
        ? 'mañana'
        : `el ${formatLessonDate(date).toLowerCase()}`
  return {
    left: `Quedan ${timeLeftText(minutesLeft)} para responder`,
    until: `Vence ${day} a las ${time}`,
  }
}

/** "Quedan 3 lugares", the room a lesson has left. */
export function spotsText(freeSpots: number): string {
  if (freeSpots <= 0) return 'No quedan lugares'
  return freeSpots === 1 ? 'Queda 1 lugar' : `Quedan ${freeSpots} lugares`
}

/** "30/10": the day a request was made, on the workshop's clock. */
export function requestedOn(createdAt: string): string {
  const [, month = '', day = ''] = workshopNow(new Date(createdAt)).date.split('-')
  return `${day}/${month}`
}

/** A name that closes a sentence: "Lucía P." already carries its period. */
export function nameEndingSentence(name: string): string {
  return name.endsWith('.') ? name : `${name}.`
}
