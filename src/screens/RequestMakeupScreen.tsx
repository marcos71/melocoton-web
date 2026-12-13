import { useState, type ReactNode } from 'react'
import { Link } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import { useMyMakeupRequestsQuery, type MakeupRequest } from '../api/makeups'
import { useMyPaymentsQuery } from '../api/payments'
import { MakeupRequestFlow } from '../components/MakeupRequestFlow'
import { Notice } from '../components/Notice'
import { QueryError } from '../components/QueryError'
import { useBackTarget } from '../layout/backTarget'
import { recoverViewPath } from '../lib/calendarMonth'
import { formatLessonDate } from '../lib/format'
import { openRequest, requestStatusLabel } from '../lib/makeups'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import flow from '../components/MakeupRequestFlow.module.css'
import styles from './Screen.module.css'

/** CU-07, RF-14, RF-15, DI-48: the student asks to recover an absence. */
export function RequestMakeupScreen() {
  const payments = useMyPaymentsQuery()
  const requests = useMyMakeupRequestsQuery()
  const [sent, setSent] = useState<MakeupRequest | null>(null)

  if (sent) return <RequestSent request={sent} />
  if (payments.isPending || requests.isPending) return <Loading />
  // A failed read of the prevention data does not block: the API checks everything anyway.
  if (payments.isError && requests.isError) {
    return (
      <Shell>
        <QueryError
          title="No pudimos cargar tus datos"
          reason={readErrorText(payments.error)}
          onRetry={() => {
            void payments.refetch()
            void requests.refetch()
          }}
          retrying={payments.isFetching || requests.isFetching}
        />
      </Shell>
    )
  }
  return (
    <MakeupRequestFlow
      who="me"
      voice="student"
      standing={
        payments.isSuccess
          ? { standing: payments.data.paymentStanding ?? null, owedMonths: payments.data.owedMonths }
          : null
      }
      hasOpenRequest={requests.isSuccess && openRequest(requests.data) !== undefined}
      onDone={setSent}
    />
  )
}

function Shell({ children }: { children?: ReactNode }) {
  const headingRef = useHeadingFocus()
  useBackTarget({ to: recoverViewPath('/calendar'), label: 'Calendario' })
  return (
    <section className={styles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
        Pedir recuperación
      </h1>
      {children}
    </section>
  )
}

function Loading() {
  return (
    <Shell>
      <p role="status">Cargando…</p>
    </Shell>
  )
}

/** 4d: the request is Pendiente; the answer is read in Inicio. */
function RequestSent({ request }: { request: MakeupRequest }) {
  return (
    <Shell>
      <Notice
        kind="success"
        text="Solicitud enviada. Quedó Pendiente. La respuesta la ves en Inicio, en Mis solicitudes."
      />
      <dl className={flow.summary}>
        <div>
          <dt>Recuperás</dt>
          <dd>{formatLessonDate(request.original.lessonDate)}</dd>
        </div>
        <div>
          <dt>Fecha pedida</dt>
          <dd>
            {formatLessonDate(request.target.lessonDate)} · {request.target.startTime}
          </dd>
        </div>
        <div>
          <dt>Estado</dt>
          <dd>{requestStatusLabel(request.status)}</dd>
        </div>
      </dl>
      <p className={flow.note}>Solo te escribimos por email si la docente te propone otra fecha.</p>
      <div className={styles.actions}>
        <Link className={styles.button} to="/home">
          Ver mis solicitudes
        </Link>
        <Link className={styles.secondaryButton} to={recoverViewPath('/calendar')}>
          Volver al calendario
        </Link>
      </div>
    </Shell>
  )
}
