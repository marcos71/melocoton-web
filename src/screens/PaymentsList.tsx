import { useRef } from 'react'
import { useSearchParams } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import { usePaymentsQuery, type PaymentFilters } from '../api/payments'
import { useStudentDirectoryQuery } from '../api/students'
import { PaymentCard } from '../components/PaymentCard'
import { QueryError } from '../components/QueryError'
import { SelectField } from '../components/SelectField'
import { StatusFilter } from '../components/StatusFilter'
import { StudentPicker } from '../components/StudentPicker'
import { formatPeriodTitle, recentPeriods } from '../lib/payments'
import { workshopToday } from '../lib/workshopTime'
import { PaymentsLoadMore } from './PaymentsLoadMore'
import styles from './Payments.module.css'
import screenStyles from './Screen.module.css'

type UrlConcept = 'ALL' | 'MONTHLY_FEE' | 'DROP_IN_CLASS'

const CONCEPT_OPTIONS: { value: UrlConcept; label: string }[] = [
  { value: 'ALL', label: 'Todos' },
  { value: 'MONTHLY_FEE', label: 'Mensualidad' },
  { value: 'DROP_IN_CLASS', label: 'Clase suelta' },
]
const SKELETON_CARDS = [0, 1, 2]
/** DI-132: the month filter offers the current month and the 11 before it. */
const MONTHS_OFFERED = 12

/** An invalid value in the URL is ignored, so the API never gets a malformed filter. */
function parseConcept(raw: string | null): UrlConcept {
  return raw === 'MONTHLY_FEE' || raw === 'DROP_IN_CLASS' ? raw : 'ALL'
}

function parseStudent(raw: string | null): number | null {
  return raw !== null && /^[1-9]\d{0,14}$/.test(raw) ? Number(raw) : null
}

/** The payments of every student, newest first (CU-17 2a), with filters in the URL (DI-129, DI-132). */
export function PaymentsList() {
  const [params, setParams] = useSearchParams()
  const listRef = useRef<HTMLUListElement>(null)
  const months = recentPeriods(workshopToday(new Date()), MONTHS_OFFERED)

  const concept = parseConcept(params.get('concept'))
  const studentId = parseStudent(params.get('student'))
  const rawPeriod = params.get('period')
  // The API's `period` only matches monthly fees (DI-120), so it only counts with Mensualidad.
  const period =
    concept === 'MONTHLY_FEE' && rawPeriod !== null && months.includes(rawPeriod) ? rawPeriod : null

  const filters: PaymentFilters = {
    ...(studentId === null ? {} : { studentId }),
    ...(concept === 'ALL' ? {} : { concept }),
    ...(period === null ? {} : { period }),
  }
  const hasFilters = Object.keys(filters).length > 0
  const directory = useStudentDirectoryQuery('ALL')
  const payments = usePaymentsQuery(filters)

  function setParam(name: string, value: string | null) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (value === null) next.delete(name)
        else next.set(name, value)
        if (name === 'concept' && value !== 'MONTHLY_FEE') next.delete('period')
        return next
      },
      { replace: true },
    )
  }

  const items = payments.data ?? []
  const hasData = payments.data !== undefined

  return (
    <>
      <div className={styles.filters}>
        <StudentPicker
          label="Alumno"
          students={directory.data}
          state={directory.isPending ? 'loading' : directory.isError ? 'error' : 'ready'}
          onRetry={() => void directory.refetch()}
          value={studentId}
          onChange={(id) => setParam('student', id === null ? null : String(id))}
          allOptionLabel="Todos los alumnos"
        />
        <StatusFilter
          label="Concepto"
          options={CONCEPT_OPTIONS}
          value={concept}
          onChange={(value) => setParam('concept', value === 'ALL' ? null : value)}
        />
        {concept === 'MONTHLY_FEE' && (
          <SelectField
            label="Mes"
            value={period ?? ''}
            onChange={(event) => setParam('period', event.target.value || null)}
          >
            <option value="">Todos los meses</option>
            {months.map((month) => (
              <option key={month} value={month}>
                {formatPeriodTitle(month)}
              </option>
            ))}
          </SelectField>
        )}
      </div>

      {payments.isPending && (
        <div>
          <p role="status">Cargando pagos…</p>
          <ul className={styles.list} aria-hidden="true">
            {SKELETON_CARDS.map((card) => (
              <li key={card} className={styles.skeleton} />
            ))}
          </ul>
        </div>
      )}

      {payments.isError && !hasData && (
        <QueryError
          title="No pudimos cargar los pagos"
          reason={readErrorText(payments.error)}
          onRetry={() => void payments.refetch()}
          retrying={payments.isFetching}
        />
      )}

      {hasData && items.length === 0 && (
        <div className={screenStyles.empty}>
          {hasFilters ? (
            <div className={styles.empty}>
              <p className={styles.emptyText}>No hay pagos con estos filtros.</p>
              <button
                type="button"
                className={screenStyles.secondaryButton}
                onClick={() => setParams({}, { replace: true })}
              >
                Ver todos los pagos
              </button>
            </div>
          ) : (
            <p className={styles.emptyText}>Sin pagos registrados.</p>
          )}
        </div>
      )}

      {items.length > 0 && (
        <>
          <ul ref={listRef} className={styles.list}>
            {items.map((payment) => (
              <PaymentCard key={payment.id} payment={payment} showStudent />
            ))}
          </ul>
          <PaymentsLoadMore query={payments} listRef={listRef} />
        </>
      )}
    </>
  )
}
