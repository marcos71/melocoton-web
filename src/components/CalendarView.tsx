import { useSearchParams } from 'react-router'
import type { Who } from '../api/makeups'
import { monthFromParam, monthOnlyTitle, monthTitle, shiftMonth } from '../lib/calendarMonth'
import type { Voice } from '../lib/makeups'
import { monthName } from '../lib/makeups'
import { useNow } from '../lib/useNow'
import { useOnline } from '../lib/useOnline'
import { workshopToday } from '../lib/workshopTime'
import { CalendarAbsences, type PaymentSituation } from './CalendarAbsences'
import { CalendarBookings } from './CalendarBookings'
import { CalendarEntitlements } from './CalendarEntitlements'
import styles from './CalendarView.module.css'
import { Notice } from './Notice'

type CalendarViewProps = {
  who: Who
  /** The student reads about themselves; the lead teacher reads about the student. */
  voice: Voice
  /** The student's payment situation, or `null` while it is not known (the API still validates). */
  payment: PaymentSituation | null
  hasOpenRequest: boolean
  /** A reason that stops every request, such as an inactive student (CU-07 3c). */
  blockedReason?: string
  /** Where "Pedir recuperación" goes for an absence. */
  requestPath: (bookingId: number) => string
}

/**
 * CU-06, CU-07, CU-09, RF-12, RF-13, DI-48, DI-158: a student's calendar as a list, shared by both
 * roles. The month lives in `?month=yyyy-MM`; the absences to recover go above it.
 */
export function CalendarView({ who, voice, payment, hasOpenRequest, blockedReason, requestPath }: CalendarViewProps) {
  const now = useNow()
  const online = useOnline()
  const [params, setParams] = useSearchParams()
  const month = monthFromParam(params.get('month'), now)
  const currentMonth = month === workshopToday(now).slice(0, 7)
  const previous = shiftMonth(month, -1)
  const next = shiftMonth(month, 1)

  function goTo(target: string) {
    setParams({ month: target }, { replace: true })
  }

  return (
    <div className={styles.view}>
      {!online && <Notice kind="info" text="Sin conexión: lo que ves puede no estar al día." />}

      <CalendarAbsences
        who={who}
        voice={voice}
        payment={payment}
        hasOpenRequest={hasOpenRequest}
        blockedReason={blockedReason}
        online={online}
        now={now}
        requestPath={requestPath}
      />

      <nav className={styles.monthNav} aria-label="Mes del calendario">
        <button
          type="button"
          className={`${styles.monthButton} ${styles.previous}`}
          aria-label={`Mes anterior: ${monthName(previous)}`}
          onClick={() => goTo(previous)}
        >
          <span aria-hidden="true">‹ </span>
          {monthOnlyTitle(previous)}
        </button>
        <h2 className={styles.monthTitle}>{monthTitle(month)}</h2>
        <button
          type="button"
          className={`${styles.monthButton} ${styles.next}`}
          aria-label={`Mes siguiente: ${monthName(next)}`}
          onClick={() => goTo(next)}
        >
          {monthOnlyTitle(next)}
          <span aria-hidden="true"> ›</span>
        </button>
      </nav>

      <CalendarBookings who={who} voice={voice} month={month} currentMonth={currentMonth} online={online} now={now} />
      <CalendarEntitlements who={who} />
    </div>
  )
}
