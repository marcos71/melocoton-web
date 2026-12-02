import { readErrorText } from '../api/actionErrors'
import { useMyPaymentsQuery } from '../api/payments'
import { QueryError } from '../components/QueryError'
import { StudentPaymentsView } from '../components/StudentPaymentsView'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import styles from './Payments.module.css'
import screenStyles from './Screen.module.css'

/** RF-36, RN-11, RN-12: the student's own payments and their Al día / Adeuda. */
export function MyPaymentsScreen() {
  const headingRef = useHeadingFocus()
  const payments = useMyPaymentsQuery()

  return (
    <section className={styles.page}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Pagos
      </h1>
      {payments.isPending && <p role="status">Cargando pagos…</p>}
      {payments.isError && (
        <QueryError
          title="No pudimos cargar tus pagos"
          reason={readErrorText(payments.error)}
          onRetry={() => void payments.refetch()}
          retrying={payments.isFetching}
        />
      )}
      {payments.isSuccess && <StudentPaymentsView data={payments.data} voice="student" />}
    </section>
  )
}
