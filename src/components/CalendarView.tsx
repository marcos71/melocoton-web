import { useSearchParams } from 'react-router'
import { useMakeupCandidatesQuery, useMakeupEntitlementsQuery, type Who } from '../api/makeups'
import { monthFromParam, monthOnlyTitle, monthTitle, RECOVER_VIEW, shiftMonth, VIEW_PARAM } from '../lib/calendarMonth'
import type { Voice } from '../lib/makeups'
import { countToRecover, entitlementsToShow, monthName } from '../lib/makeups'
import { useNow } from '../lib/useNow'
import { useOnline } from '../lib/useOnline'
import { workshopToday } from '../lib/workshopTime'
import { CalendarAbsences, type PaymentSituation } from './CalendarAbsences'
import { CalendarBookings } from './CalendarBookings'
import { CalendarEntitlements } from './CalendarEntitlements'
import styles from './CalendarView.module.css'
import { Notice } from './Notice'
import { ViewTabs } from './ViewTabs'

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

type CalendarMode = 'classes' | 'recover'

const TEXTS = {
  student: { classes: 'Mis clases', nothingToRecover: 'No tenés clases para recuperar.' },
  teacher: { classes: 'Clases', nothingToRecover: 'No tiene clases para recuperar.' },
}

/**
 * CU-06, CU-07, CU-09, RF-12, RF-13, DI-48, DI-158, DI-247: a student's calendar, shared by both
 * roles, in two views picked with view tabs (ViewTabs, DI-138): the classes of a month (`?month=yyyy-MM`) and what
 * there is to recover (`?view=recuperar`).
 */
export function CalendarView({ who, voice, payment, hasOpenRequest, blockedReason, requestPath }: CalendarViewProps) {
  const now = useNow()
  const online = useOnline()
  const [params, setParams] = useSearchParams()
  const month = monthFromParam(params.get('month'), now)
  const currentMonth = month === workshopToday(now).slice(0, 7)
  const previous = shiftMonth(month, -1)
  const next = shiftMonth(month, 1)
  const texts = TEXTS[voice]

  const candidates = useMakeupCandidatesQuery(who)
  const entitlements = useMakeupEntitlementsQuery(who)
  const mode: CalendarMode = params.get(VIEW_PARAM) === RECOVER_VIEW ? 'recover' : 'classes'
  // "Recuperar (N)" only when the count is known and there is something to recover.
  const toRecover = candidates.isSuccess ? countToRecover(candidates.data) : 0
  const nothingToRecover =
    candidates.isSuccess &&
    candidates.data.length === 0 &&
    entitlements.isSuccess &&
    entitlementsToShow(entitlements.data).length === 0

  function change(update: (next: URLSearchParams) => void) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        update(next)
        return next
      },
      { replace: true },
    )
  }

  function goTo(target: string) {
    change((next) => next.set('month', target))
  }

  function showMode(target: CalendarMode) {
    change((next) => (target === 'recover' ? next.set(VIEW_PARAM, RECOVER_VIEW) : next.delete(VIEW_PARAM)))
  }

  return (
    <div className={styles.view}>
      {!online && <Notice kind="info" text="Sin conexión: lo que ves puede no estar al día." />}

      <ViewTabs
        label="Vista del calendario"
        value={mode}
        onChange={showMode}
        options={[
          { value: 'classes', label: texts.classes },
          { value: 'recover', label: toRecover > 0 ? `Recuperar (${toRecover})` : 'Recuperar' },
        ]}
      >
        {mode === 'classes' ? (
          <>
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
          </>
        ) : (
          <>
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
            <CalendarEntitlements who={who} />
            {nothingToRecover && (
              <div className={styles.empty}>
                <p>{texts.nothingToRecover}</p>
              </div>
            )}
          </>
        )}
      </ViewTabs>
    </div>
  )
}
