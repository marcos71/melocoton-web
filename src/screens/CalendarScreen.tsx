import { useMyMakeupRequestsQuery } from '../api/makeups'
import { useMyPaymentsQuery } from '../api/payments'
import { CalendarView } from '../components/CalendarView'
import { openRequest } from '../lib/makeups'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import styles from './Screen.module.css'

/**
 * CU-06, CU-07, CU-09: the student's own calendar (wireframe 3 with DI-48). The payment and the open
 * request only prevent a request that would fail; if they are not loaded the API still validates.
 */
export function CalendarScreen() {
  const headingRef = useHeadingFocus()
  const payments = useMyPaymentsQuery()
  const requests = useMyMakeupRequestsQuery()

  return (
    <section className={styles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
        Calendario
      </h1>
      <CalendarView
        who="me"
        voice="student"
        payment={
          payments.data
            ? { standing: payments.data.paymentStanding ?? null, owedMonths: payments.data.owedMonths }
            : null
        }
        hasOpenRequest={requests.data !== undefined && openRequest(requests.data) !== undefined}
        requestPath={(bookingId) => `/calendar/makeup?absence=${bookingId}`}
      />
    </section>
  )
}
