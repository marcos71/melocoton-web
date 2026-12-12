import { z } from 'zod'
import { ApiError } from '../api/errors'
import type { LessonClosureImpact } from '../api/lessonClosure'
import type { Lesson } from '../api/lessons'
import { formatLongDate } from './format'
import { normalizeTime } from './slotRules'
import { joinSpanish } from './withdrawals'
import { addDays, lessonStarted } from './workshopTime'

export const CLOSURE_REASON_MAX = 500

/** The lessons the teacher can close: today and the next 27 days (4 weeks, DI-234). */
export const CLOSE_WINDOW_DAYS = 28

const DAYS_PER_WEEK = 7

/** CU-19, RF-51: the reason the students will read. */
export const closureReasonSchema = z
  .string()
  .trim()
  .min(1, 'Escribí el motivo.')
  .max(CLOSURE_REASON_MAX, `Hasta ${CLOSURE_REASON_MAX} caracteres.`)

export const closureFormSchema = z.object({ reason: closureReasonSchema })
export type ClosureReasonValues = z.infer<typeof closureFormSchema>

export const CLOSE_TIMEOUT_TEXT =
  'La API tardó demasiado. No sabemos si se cerró: probá de nuevo; si ya se cerró, te lo decimos.'

/** What the pick step shows when the API refuses the lesson (9e) and what it forgets. */
export type ClosureFailure =
  | { kind: 'pick'; text: string; footer: string; clear: 'date' | 'slot' }
  | { kind: 'reason'; message: string }

/** DI-236: the refusals that send the teacher back to the first step; `null` for any other error. */
export function closureFailure(error: unknown, lessonDate: string): ClosureFailure | null {
  if (!(error instanceof ApiError)) return null
  switch (error.code) {
    case 'lesson_already_started':
      return {
        kind: 'pick',
        clear: 'date',
        text: 'Esa clase ya empezó',
        footer: 'Solo se pueden cerrar clases que no empezaron. Elegí otra fecha.',
      }
    case 'lesson_already_closed':
      return {
        kind: 'pick',
        clear: 'date',
        text: 'Esa clase ya está cerrada',
        footer: `Ya existe un cierre para el ${formatLongDate(lessonDate)}.`,
      }
    case 'invalid_lesson_date':
      return {
        kind: 'pick',
        clear: 'date',
        text: 'Esa fecha no se puede cerrar',
        footer: 'Elegí otra fecha del calendario.',
      }
    case 'status_conflict':
    case 'not_found':
      return { kind: 'pick', clear: 'slot', text: 'Ese turno ya no está activo', footer: 'Elegí otro turno.' }
    case 'validation_error':
      return { kind: 'reason', message: error.message }
    default:
      return null
  }
}

type Count = { count: number; one: string; many: string }

function phrase({ count, one, many }: Count): string | null {
  if (count === 0) return null
  return count === 1 ? one : many.replace('{n}', String(count))
}

/**
 * The sentence of the confirmation: what the close does, from the non-zero counts only.
 * "Se cancelan 3 reservas y se devuelve 1 recuperación."
 */
export function closureConfirmText(impact: LessonClosureImpact): string {
  const parts = [
    phrase({ count: impact.fixedBookings, one: 'se cancela 1 reserva', many: 'se cancelan {n} reservas' }),
    phrase({
      count: impact.dropIns.length,
      one: 'se anula 1 clase suelta',
      many: 'se anulan {n} clases sueltas',
    }),
    phrase({
      count: impact.makeupBookings,
      one: 'se devuelve 1 recuperación',
      many: 'se devuelven {n} recuperaciones',
    }),
    phrase({ count: impact.openRequests, one: 'se cancela 1 solicitud', many: 'se cancelan {n} solicitudes' }),
  ].filter((part): part is string => part !== null)
  if (parts.length === 0) return 'Nadie queda afectado.'
  const sentence = joinSpanish(parts)
  return `${sentence.charAt(0).toUpperCase()}${sentence.slice(1)}.`
}

export type LessonDayState = 'closable' | 'closed' | 'started' | 'unavailable'

/** What a day of the calendar offers (DI-224, DI-234): closed, then started, then closable, else not available. */
export function lessonDayState(lesson: Lesson, now: Date): LessonDayState {
  if (lesson.closed) return 'closed'
  if (lessonStarted(lesson.lessonDate, normalizeTime(lesson.startTime), now)) return 'started'
  return lesson.closable ? 'closable' : 'unavailable'
}

export type ClosureDay = {
  /** yyyy-MM-dd; null for a cell outside the window. */
  date: string | null
  /** The first day of the window and every day 1 carry their month. */
  showMonth: boolean
}

function isoWeekday(date: string): number {
  const weekday = new Date(`${date}T00:00:00Z`).getUTCDay()
  return weekday === 0 ? DAYS_PER_WEEK : weekday
}

/** Monday-first weeks covering today .. today + 27, padded with empty cells (DI-234). */
export function closureWeeks(today: string): ClosureDay[][] {
  const last = addDays(today, CLOSE_WINDOW_DAYS - 1)
  const first = addDays(today, -(isoWeekday(today) - 1))
  const end = addDays(last, DAYS_PER_WEEK - isoWeekday(last))
  const weeks: ClosureDay[][] = []
  for (let monday = first; monday <= end; monday = addDays(monday, DAYS_PER_WEEK)) {
    weeks.push(
      Array.from({ length: DAYS_PER_WEEK }, (_, offset) => {
        const date = addDays(monday, offset)
        if (date < today || date > last) return { date: null, showMonth: false }
        return { date, showMonth: date === today || date.endsWith('-01') }
      }),
    )
  }
  return weeks
}
