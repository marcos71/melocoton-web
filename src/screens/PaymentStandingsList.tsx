import { Link, useSearchParams } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import {
  usePaymentStandingsQuery,
  type PaymentStanding,
  type StandingFilter,
} from '../api/payments'
import { QueryError } from '../components/QueryError'
import { StatusBadge } from '../components/StatusBadge'
import { StatusFilter } from '../components/StatusFilter'
import { formatMonthList, standingLabel } from '../lib/payments'
import styles from './Payments.module.css'
import screenStyles from './Screen.module.css'

type UrlStanding = StandingFilter | 'ALL'

const STANDING_OPTIONS: { value: UrlStanding; label: string }[] = [
  { value: 'IN_ARREARS', label: 'Adeudan' },
  { value: 'UP_TO_DATE', label: 'Al día' },
  { value: 'ALL', label: 'Todos' },
]

const EMPTY_TEXTS: Record<UrlStanding, string> = {
  IN_ARREARS: 'Nadie adeuda: todos los alumnos activos están al día.',
  UP_TO_DATE: 'Ningún alumno mensual activo está al día.',
  ALL: 'No hay alumnos con cuota.',
}

const SKELETON_CARDS = [0, 1, 2]

/** Adeudan is the default (CU-17 2b); an invalid value in the URL is ignored. */
function parseStanding(raw: string | null): UrlStanding {
  return raw === 'UP_TO_DATE' || raw === 'ALL' ? raw : 'IN_ARREARS'
}

function countText(count: number): string {
  return count === 1 ? '1 alumno' : `${count} alumnos`
}

function StandingCard({ entry }: { entry: PaymentStanding }) {
  const owes = entry.standing === 'IN_ARREARS'
  return (
    <li className={styles.card}>
      <div className={styles.cardTop}>
        <Link className={styles.nameLink} to={`/payments/students/${entry.student.id}`}>
          {entry.student.name}
        </Link>
        <StatusBadge variant={owes ? 'filled' : 'outline'}>{standingLabel(entry.standing)}</StatusBadge>
      </div>
      {owes && <p className={styles.text}>Adeuda {formatMonthList(entry.owedMonths)}.</p>}
      {owes && (
        <Link
          className={screenStyles.secondaryButton}
          to={`/payments/new?student=${entry.student.id}`}
          aria-label={`Registrar pago de ${entry.student.name}`}
        >
          Registrar pago
        </Link>
      )}
    </li>
  )
}

/** Who owes and who is up to date, active students with a fee; drop-in ones only when they owe months from a past monthly span (CU-17 2b, RN-12, DI-174). */
export function PaymentStandingsList() {
  const [params, setParams] = useSearchParams()
  const standing = parseStanding(params.get('standing'))
  const query = usePaymentStandingsQuery(standing === 'ALL' ? undefined : standing)

  function changeStanding(value: UrlStanding) {
    setParams(
      (previous) => {
        const next = new URLSearchParams(previous)
        if (value === 'IN_ARREARS') next.delete('standing')
        else next.set('standing', value)
        return next
      },
      { replace: true },
    )
  }

  return (
    <>
      <StatusFilter
        label="Estado de pago"
        options={STANDING_OPTIONS}
        value={standing}
        onChange={changeStanding}
      />
      <p className={styles.muted}>
        Alumnos activos con cuota. Los de clase suelta figuran solo si deben meses de cuando eran mensuales.
      </p>

      {query.isPending && (
        <div>
          <p role="status">Cargando alumnos…</p>
          <ul className={styles.list} aria-hidden="true">
            {SKELETON_CARDS.map((card) => (
              <li key={card} className={styles.skeleton} />
            ))}
          </ul>
        </div>
      )}

      {query.isError && (
        <QueryError
          title="No pudimos cargar los alumnos"
          reason={readErrorText(query.error)}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      )}

      {query.isSuccess && query.data.length === 0 && (
        <p className={screenStyles.empty}>{EMPTY_TEXTS[standing]}</p>
      )}

      {query.isSuccess && query.data.length > 0 && (
        <>
          <p aria-live="polite" className={styles.count}>
            {countText(query.data.length)}
          </p>
          <ul className={styles.list}>
            {query.data.map((entry) => (
              <StandingCard key={entry.student.id} entry={entry} />
            ))}
          </ul>
        </>
      )}
    </>
  )
}
