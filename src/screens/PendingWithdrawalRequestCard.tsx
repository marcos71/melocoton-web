import { Link } from 'react-router'
import type { components } from '../api/schema'
import { StatusBadge } from '../components/StatusBadge'
import { requestedOn } from '../lib/makeups'
import { standingLabel } from '../lib/payments'
import styles from './Pending.module.css'
import screenStyles from './Screen.module.css'

type PendingWithdrawalRequest = components['schemas']['PendingWithdrawalRequestItem']

/** DI-96, DI-169: a withdrawal request waiting for the lead teacher. The payment standing is information only. */
export function PendingWithdrawalRequestCard({ request }: { request: PendingWithdrawalRequest }) {
  return (
    <li className={styles.row}>
      <h3 className={styles.name}>{request.studentName}</h3>
      <p className={styles.when}>Pedida el {requestedOn(request.createdAt)}</p>
      {request.reason && <p className={styles.reason}>{request.reason}</p>}
      {request.paymentStanding && (
        <StatusBadge variant={request.paymentStanding === 'IN_ARREARS' ? 'filled' : 'outline'}>
          {standingLabel(request.paymentStanding)}
        </StatusBadge>
      )}
      <Link
        className={`${screenStyles.secondaryButton} ${styles.fullWidth}`}
        to={`/pending/withdrawal-requests/${request.id}`}
        aria-label={`Resolver la baja de ${request.studentName}`}
      >
        Resolver baja
      </Link>
    </li>
  )
}
