import { Link, useLocation } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import { useStudentPaymentsQuery } from '../api/payments'
import { useStudentQuery, type StudentProfile } from '../api/students'
import { DisabledReason } from '../components/DisabledReason'
import { QueryError } from '../components/QueryError'
import { StudentPaymentsView } from '../components/StudentPaymentsView'
import { useBackTarget } from '../layout/backTarget'
import { fichaFromState } from '../lib/navState'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useRouteId } from '../lib/useRouteId'
import styles from './Payments.module.css'
import screenStyles from './Screen.module.css'
import { StudentGate } from './StudentGate'

function StudentPaymentsBody({ student }: { student: StudentProfile }) {
  const location = useLocation()
  const headingRef = useHeadingFocus()
  const payments = useStudentPaymentsQuery(student.id)
  const from = fichaFromState(location.state)
  useBackTarget(
    from === null
      ? { to: '/payments', label: 'Pagos' }
      : { to: from, label: `Ficha de ${student.name}` },
  )

  return (
    <section className={styles.page}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Pagos de {student.name}
      </h1>
      {student.active ? (
        <div className={styles.rowActions}>
          <Link className={screenStyles.button} to={`/payments/new?student=${student.id}`}>
            Registrar pago
          </Link>
        </div>
      ) : (
        <DisabledReason primary label="Registrar pago" reason="El alumno está inactivo: no se le registran pagos." />
      )}
      {payments.isPending && <p role="status">Cargando pagos…</p>}
      {payments.isError && (
        <QueryError
          title="No pudimos cargar los pagos"
          reason={readErrorText(payments.error)}
          onRetry={() => void payments.refetch()}
          retrying={payments.isFetching}
        />
      )}
      {payments.isSuccess && <StudentPaymentsView data={payments.data} voice="teacher" />}
    </section>
  )
}

/** CU-17 2c, DI-130: what one student has paid, for the lead teacher. */
export function StudentPaymentsScreen() {
  const id = useRouteId()
  const student = useStudentQuery(id)
  return (
    <StudentGate id={id} query={student} loadingText="Cargando alumno…" errorTitle="No pudimos cargar al alumno">
      {(loaded) => <StudentPaymentsBody student={loaded} />}
    </StudentGate>
  )
}
