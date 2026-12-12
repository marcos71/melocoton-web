import { Link } from 'react-router'
import type { components } from '../api/schema'
import { formatLessonDate } from '../lib/format'
import { originText, requestedOn } from '../lib/makeups'
import { standingLabel } from '../lib/payments'
import styles from './Pending.module.css'
import screenStyles from './Screen.module.css'

type PendingMakeupRequest = components['schemas']['PendingMakeupRequestItem']

/** DI-96, DI-154: a make-up request waiting for the lead teacher. The payment standing is information only (RN-13). */
export function PendingMakeupRequestCard({ request }: { request: PendingMakeupRequest }) {
  const { student, original, target } = request
  return (
    <li className={styles.row}>
      <h3 className={styles.name}>{student.name}</h3>
      <p>{originText(original.kind, formatLessonDate(original.lessonDate), 'pending')}</p>
      <p>
        Pide: {formatLessonDate(target.lessonDate)}, {target.startTime} a {target.endTime}
      </p>
      {request.paymentStanding && <p>Pago: {standingLabel(request.paymentStanding)}</p>}
      <p className={styles.when}>Pedida el {requestedOn(request.createdAt)}</p>
      <Link
        className={`${screenStyles.secondaryButton} ${styles.fullWidth}`}
        to={`/pending/makeup-requests/${request.id}`}
        aria-label={`Resolver la solicitud de ${student.name}`}
      >
        Resolver
      </Link>
    </li>
  )
}
