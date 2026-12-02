import { Link, useSearchParams } from 'react-router'
import { ViewTabs } from '../components/ViewTabs'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { PaymentStandingsList } from './PaymentStandingsList'
import { PaymentsList } from './PaymentsList'
import styles from './Payments.module.css'
import screenStyles from './Screen.module.css'

type View = 'payments' | 'students'

const VIEW_OPTIONS: { value: View; label: string }[] = [
  { value: 'payments', label: 'Pagos registrados' },
  { value: 'students', label: 'Quién adeuda' },
]

const VIEW_HINTS: Record<View, string> = {
  payments: 'Todos los pagos, del más reciente al más viejo.',
  students: 'Alumnos mensuales activos con su estado de pago.',
}

/** CU-17, RF-35, RF-37, DI-129, DI-138: the lead teacher's Pagos tab. Pagos (the history) is the default view. */
export function PaymentsScreen() {
  const headingRef = useHeadingFocus()
  const [params, setParams] = useSearchParams()
  const view: View = params.get('view') === 'students' ? 'students' : 'payments'

  return (
    <section className={styles.page}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Pagos
      </h1>
      <div className={styles.rowActions}>
        <Link className={screenStyles.button} to="/payments/new">
          Registrar pago
        </Link>
      </div>
      <ViewTabs
        label="Listas de pagos"
        options={VIEW_OPTIONS}
        value={view}
        // Each view has its own filters: switching starts it clean.
        onChange={(value) =>
          setParams(value === 'students' ? { view: 'students' } : {}, { replace: true })
        }
      >
        <p className={styles.muted}>{VIEW_HINTS[view]}</p>
        {view === 'students' ? <PaymentStandingsList /> : <PaymentsList />}
      </ViewTabs>
    </section>
  )
}
