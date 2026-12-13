import { Link } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import { useMyHomeQuery } from '../api/me'
import { bookingTypeLabel, formatLongDateCapitalized } from '../lib/format'
import { formatMonthList } from '../lib/payments'
import screenStyles from '../screens/Screen.module.css'
import { QueryError } from './QueryError'
import styles from './StudentHomeSections.module.css'

/*
 * The blocks of the student's Inicio that one read feeds (CU-21, DI-244, DI-245). Each calls
 * `useMyHomeQuery()`: it is the same query, so there is a single request. Standing and owed months
 * come from the API: the PWA never computes them (RN-12).
 */

/** CU-21: the next lesson, read only. */
export function NextLessonSection() {
  const home = useMyHomeQuery()
  const nextLesson = home.data?.nextLesson ?? null

  return (
    <section aria-labelledby="next-lesson-heading" className={styles.section}>
      <h2 id="next-lesson-heading" className={styles.title}>
        Próxima clase
      </h2>

      {home.isPending && (
        <>
          <p role="status">Cargando tu inicio…</p>
          <div className={styles.skeleton} aria-hidden="true" />
        </>
      )}

      {home.isError && !home.data && (
        <QueryError
          title="No pudimos cargar tu inicio"
          reason={readErrorText(home.error)}
          onRetry={() => void home.refetch()}
          retrying={home.isFetching}
        />
      )}

      {home.data && nextLesson && (
        <div className={styles.card}>
          <p className={styles.date}>{formatLongDateCapitalized(nextLesson.lessonDate)}</p>
          <p>
            {nextLesson.startTime} a {nextLesson.endTime} · {bookingTypeLabel(nextLesson.type)} · Prevista
          </p>
          <Link className={`${screenStyles.secondaryButton} ${styles.fullWidth}`} to="/calendar">
            Ver calendario
          </Link>
        </div>
      )}

      {home.data && !nextLesson && (
        <div className={styles.card}>
          <p>Todavía no tenés clases asignadas.</p>
          <p className={styles.muted}>Consultá con el taller.</p>
        </div>
      )}
    </section>
  )
}

/** RN-12, DI-245: the debt banner; nothing while up to date, loading, failing or without a standing. */
export function PaymentDebtNotice() {
  const home = useMyHomeQuery().data
  if (home?.paymentStanding !== 'IN_ARREARS') return null

  return (
    <section aria-labelledby="payment-debt-heading" className={styles.debt}>
      <h2 id="payment-debt-heading">Adeudás {formatMonthList(home.owedMonths)}</h2>
      <p>Mientras adeudes no podés pedir recuperaciones.</p>
      <Link className={styles.debtButton} to="/payments">
        Ver mis pagos
      </Link>
    </section>
  )
}
