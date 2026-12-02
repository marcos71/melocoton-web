import type { StudentPayments } from '../api/payments'
import { formatLessonDate } from '../lib/format'
import { formatMonthList, prepaymentLabel, standingLabel } from '../lib/payments'
import styles from '../screens/Payments.module.css'
import { PaymentCard } from './PaymentCard'
import { StatusBadge } from './StatusBadge'

type StudentPaymentsViewProps = {
  data: StudentPayments
  /** The student reads their own payments in the second person; the teacher reads them in the third. */
  voice: 'student' | 'teacher'
}

const TEXTS = {
  student: {
    standingTitle: 'Tu estado',
    upToDate: 'Estás al día.',
    owes: (months: string) => `Adeudás ${months}.`,
    inactive: 'Tu cuenta está inactiva: no se calcula Al día / Adeuda.',
    classesTitle: 'Tus clases sueltas',
    noClasses: 'No tenés clases sueltas.',
  },
  teacher: {
    standingTitle: 'Estado',
    upToDate: 'Está al día.',
    owes: (months: string) => `Adeuda ${months}.`,
    inactive: 'Está inactivo: no se calcula Al día / Adeuda.',
    classesTitle: 'Clases sueltas',
    noClasses: 'No tiene clases sueltas.',
  },
}

/**
 * What one student has paid and how they stand (CU-17 2c, RF-36, RN-11, RN-12). The standing and
 * the owed months always come from the API: the PWA never computes them.
 */
export function StudentPaymentsView({ data, voice }: StudentPaymentsViewProps) {
  const texts = TEXTS[voice]
  const standing = data.paymentStanding ?? null
  const classes = data.dropInBookings

  return (
    <>
      {data.enrollmentType === 'MONTHLY' && (
        <section className={styles.section} aria-labelledby="standing-title">
          <h2 id="standing-title" className={styles.sectionTitle}>
            {texts.standingTitle}
          </h2>
          {standing === null ? (
            <p className={styles.plain}>{texts.inactive}</p>
          ) : (
            <div className={styles.badges}>
              <StatusBadge variant={standing === 'IN_ARREARS' ? 'filled' : 'outline'}>
                {standingLabel(standing)}
              </StatusBadge>
              <p className={styles.plain}>
                {standing === 'UP_TO_DATE' ? texts.upToDate : texts.owes(formatMonthList(data.owedMonths))}
              </p>
            </div>
          )}
        </section>
      )}

      {data.enrollmentType === 'DROP_IN' && (
        <section className={styles.section} aria-labelledby="classes-title">
          <h2 id="classes-title" className={styles.sectionTitle}>
            {texts.classesTitle}
          </h2>
          {classes.length === 0 ? (
            <p className={styles.plain}>{texts.noClasses}</p>
          ) : (
            <ul className={styles.list}>
              {classes.map((booking) => (
                <li key={booking.id} className={styles.card}>
                  <div className={styles.cardTop}>
                    <span className={styles.name}>
                      {formatLessonDate(booking.lessonDate)} · {booking.startTime}
                    </span>
                    <StatusBadge variant={booking.prepaymentStatus === 'PREPAID' ? 'outline' : 'filled'}>
                      {prepaymentLabel(booking.prepaymentStatus)}
                    </StatusBadge>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <section className={styles.section} aria-labelledby="payments-title">
        <h2 id="payments-title" className={styles.sectionTitle}>
          Pagos registrados
        </h2>
        {data.payments.length === 0 ? (
          <p className={styles.plain}>Sin pagos registrados.</p>
        ) : (
          <ul className={styles.list}>
            {data.payments.map((payment) => (
              <PaymentCard key={payment.id} payment={payment} showStudent={false} />
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
