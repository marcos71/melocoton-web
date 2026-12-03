import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import { ApiError } from '../api/errors'
import { useMakeupRequestQuery, type MakeupRequestDetail } from '../api/makeups'
import { QueryError } from '../components/QueryError'
import { useBackTarget } from '../layout/backTarget'
import { closeReasonText, requestStatusLabel } from '../lib/makeups'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import styles from './Screen.module.css'

type MakeupRequestGateProps = {
  id: number
  title: string
  back: { to: string; label: string }
  children: (detail: MakeupRequestDetail) => ReactNode
}

/**
 * What the three screens of a request share: the heading, the way back and the states of reading
 * it (loading, error, not found). Its content is drawn only once the detail is loaded.
 */
export function MakeupRequestGate({ id, title, back, children }: MakeupRequestGateProps) {
  const headingRef = useHeadingFocus()
  const query = useMakeupRequestQuery(id)
  useBackTarget(back)

  const notFound =
    !Number.isInteger(id) || (query.error instanceof ApiError && query.error.status === 404)

  return (
    <section className={styles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
        {title}
      </h1>
      {notFound ? (
        <>
          <p className={styles.empty}>No encontramos esa solicitud.</p>
          <Link className={styles.secondaryButton} to="/pending">
            Ir a Pendientes
          </Link>
        </>
      ) : query.data ? (
        children(query.data)
      ) : query.isError ? (
        <QueryError
          title="No pudimos cargar la solicitud"
          reason={readErrorText(query.error)}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : (
        <p role="status">Cargando la solicitud…</p>
      )}
    </section>
  )
}

/** RF-16: only a Pendiente request can be resolved; the API returns the effective status. */
export function RequestNotPending({ detail }: { detail: MakeupRequestDetail }) {
  const { request, student } = detail
  const reason = closeReasonText(request, 'teacher')
  return (
    <>
      <p className={styles.empty}>Esta solicitud ya no está pendiente.</p>
      <p>
        {student.name} · {requestStatusLabel(request.status)}
        {reason && ` · Motivo: ${reason}`}
      </p>
      <Link className={styles.secondaryButton} to="/pending">
        Ir a Pendientes
      </Link>
    </>
  )
}
