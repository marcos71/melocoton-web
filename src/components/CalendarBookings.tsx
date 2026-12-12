import { useRef } from 'react'
import { readErrorText } from '../api/actionErrors'
import { useCalendarQuery, type CalendarBooking, type Who } from '../api/makeups'
import { formatNumericDate, formatDayInMonth, monthOnlyName } from '../lib/calendarMonth'
import { formatLessonDate, bookingTypeLabel } from '../lib/format'
import { cancellationReasonLabel, type Voice } from '../lib/makeups'
import {
  OFFLINE_CANCEL_REASON,
  STARTED_CANCEL_REASON,
} from '../lib/cancelMakeupTexts'
import { lessonStarted } from '../lib/workshopTime'
import screenStyles from '../screens/Screen.module.css'
import { AttendanceTag } from './AttendanceTag'
import { CancelMakeupDialog } from './CancelMakeupDialog'
import styles from './CalendarView.module.css'
import { DisabledReason } from './DisabledReason'
import { Notice } from './Notice'
import { QueryError } from './QueryError'
import { StatusBadge } from './StatusBadge'
import { useCancelMakeupFlow } from './useCancelMakeupFlow'

const SKELETONS = [0, 1, 2]

type CalendarBookingsProps = {
  who: Who
  voice: Voice
  /** The month shown (yyyy-MM). */
  month: string
  currentMonth: boolean
  online: boolean
  now: Date
}

const TEXTS = {
  student: {
    loading: 'Cargando tus clases…',
    error: 'No pudimos cargar tus clases',
    empty: (month: string) => `No tenés clases en ${month}.`,
    noSlot: 'Si todavía no tenés turno, consultá con el taller.',
    deadline: (date: string) => `Podés pedirla hasta el ${date}`,
    exceptionalDeadline: (date: string) => `Recuperación excepcional: podés pedirla hasta el ${date}`,
  },
  teacher: {
    loading: 'Cargando las clases…',
    error: 'No pudimos cargar las clases',
    empty: (month: string) => `No tiene clases en ${month}.`,
    noSlot: null,
    deadline: (date: string) => `Se puede pedir hasta el ${date}`,
    exceptionalDeadline: (date: string) => `Recuperación excepcional: se puede pedir hasta el ${date}`,
  },
}

/**
 * The extra lines a booking shows (RF-12, CU-06 4a, DI-215): the deadline of an absence, the lesson a
 * make-up recovers, why it closed, what the teacher wrote and the deadline of its exceptional make-up.
 */
function extraLines(booking: CalendarBooking, voice: Voice): string[] {
  const texts = TEXTS[voice]
  const lines: string[] = []
  if (booking.status === 'ABSENT_RECOVERABLE' && booking.requestDeadline) {
    lines.push(texts.deadline(formatNumericDate(booking.requestDeadline)))
  }
  if (booking.type === 'MAKEUP' && booking.originalLessonDate) {
    lines.push(`Recupera la clase del ${formatLessonDate(booking.originalLessonDate).toLowerCase()}`)
  }
  const closed = booking.status === 'CANCELLED' || booking.status === 'MADE_UP'
  if (closed && booking.cancellationReason) {
    lines.push(`Motivo: ${cancellationReasonLabel(booking.cancellationReason, voice)}`)
  }
  const teacherText = booking.closureReason?.trim()
  if (teacherText) lines.push(`Lo que indicó la docente: ${teacherText}`)
  if (
    booking.status === 'CANCELLED' &&
    booking.cancellationReason === 'WORKSHOP_CLOSURE' &&
    booking.requestDeadline
  ) {
    lines.push(texts.exceptionalDeadline(formatNumericDate(booking.requestDeadline)))
  }
  return lines
}

/** CU-06, CU-09: the month's classes, with the cancellation of a make-up that has not started. */
export function CalendarBookings({ who, voice, month, currentMonth, online, now }: CalendarBookingsProps) {
  const calendar = useCalendarQuery(who, month)
  const headingRef = useRef<HTMLHeadingElement>(null)
  const flow = useCancelMakeupFlow(who, voice, headingRef)
  const texts = TEXTS[voice]
  const monthName = monthOnlyName(month)

  function cancelAction(booking: CalendarBooking) {
    if (lessonStarted(booking.lessonDate, booking.startTime, now)) {
      return <DisabledReason label="Cancelar recuperación" reason={STARTED_CANCEL_REASON} />
    }
    if (!online) return <DisabledReason label="Cancelar recuperación" reason={OFFLINE_CANCEL_REASON} />
    return (
      <button
        type="button"
        className={`${screenStyles.secondaryButton} ${styles.cardAction}`}
        onClick={(event) => flow.open(booking, event.currentTarget)}
      >
        Cancelar recuperación
      </button>
    )
  }

  return (
    <section className={styles.section} aria-labelledby="month-classes-title">
      {flow.notice && <Notice {...flow.notice} onClose={flow.dismissNotice} />}
      <h2 id="month-classes-title" ref={headingRef} tabIndex={-1} className={styles.sectionTitle}>
        Clases de {monthName}
      </h2>

      {calendar.isPending && (
        <>
          <p role="status">{texts.loading}</p>
          <ul className={styles.skeletons} aria-hidden="true">
            {SKELETONS.map((row) => (
              <li key={row} className={styles.skeleton} />
            ))}
          </ul>
        </>
      )}
      {calendar.isError && (
        <QueryError
          title={texts.error}
          reason={readErrorText(calendar.error)}
          onRetry={() => void calendar.refetch()}
          retrying={calendar.isFetching}
        />
      )}
      {calendar.isSuccess && calendar.data.length === 0 && (
        <div className={styles.empty}>
          <p>{texts.empty(monthName)}</p>
          {currentMonth && texts.noSlot && <p>{texts.noSlot}</p>}
        </div>
      )}
      {calendar.isSuccess && calendar.data.length > 0 && (
        <ul className={styles.list}>
          {calendar.data.map((booking) => {
            const extra = extraLines(booking, voice)
            const canCancel = booking.type === 'MAKEUP' && booking.status === 'SCHEDULED'
            return (
              <li key={booking.id} className={styles.card}>
                <span className={styles.cardTitle}>
                  {formatDayInMonth(booking.lessonDate)} · {booking.startTime} a {booking.endTime}
                </span>
                <div className={styles.badges}>
                  <StatusBadge>{bookingTypeLabel(booking.type)}</StatusBadge>
                  <AttendanceTag status={booking.status} />
                </div>
                {extra.map((line, index) => (
                  <p key={index} className={styles.muted}>
                    {line}
                  </p>
                ))}
                {canCancel && <div className={styles.cardActionDisabled}>{cancelAction(booking)}</div>}
              </li>
            )
          })}
        </ul>
      )}

      {flow.target && (
        <CancelMakeupDialog
          booking={flow.target}
          late={flow.late}
          voice={voice}
          pending={flow.pending}
          onConfirm={flow.confirm}
          onCancel={flow.close}
        />
      )}
    </section>
  )
}
