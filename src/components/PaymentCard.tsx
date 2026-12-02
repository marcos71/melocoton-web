import type { PaymentItem } from '../api/payments'
import { formatDate } from '../lib/format'
import { formatAmount, methodLabel, paymentDescription } from '../lib/payments'
import styles from '../screens/Payments.module.css'

type PaymentCardProps = {
  payment: PaymentItem
  /** The teacher's list names the student; the student's own list does not. */
  showStudent: boolean
}

/** A recorded payment as a plain card: it has nothing to open and no action (RN-06, DI-135). */
export function PaymentCard({ payment, showStudent }: PaymentCardProps) {
  const description = paymentDescription(payment)
  return (
    <li className={styles.card} tabIndex={-1}>
      <div className={styles.cardTop}>
        <span className={styles.name}>{showStudent ? payment.student.name : description}</span>
        <span className={styles.amount}>{formatAmount(payment.amount)}</span>
      </div>
      {showStudent && <p className={styles.text}>{description}</p>}
      <p className={styles.muted}>
        Pagado el {formatDate(payment.paidOn)} · {methodLabel(payment.method)}
      </p>
    </li>
  )
}
