import { useRef, useState } from 'react'
import { Link } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import { useMakeupCandidatesQuery, useMyMakeupRequestsQuery, type MakeupRequest } from '../api/makeups'
import { useMyHomeQuery } from '../api/me'
import { recoverViewPath } from '../lib/calendarMonth'
import { formatLessonDate } from '../lib/format'
import { closeReasonText, countToRecover, openRequest,
  originText,
  requestStatusLabel,
  showRecoverHint,
} from '../lib/makeups'
import type { NoticeData } from '../lib/navState'
import { useOnline } from '../lib/useOnline'
import { MyMakeupRequestCard } from './MyMakeupRequestCard'
import styles from './MyMakeupRequests.module.css'
import { Notice } from './Notice'
import { QueryError } from './QueryError'
import { StatusBadge } from './StatusBadge'
import screenStyles from '../screens/Screen.module.css'

const SKELETON_ROWS = [0, 1]

/** "jue 29 de oct, 18:00" lowercase for a sentence. */
function shortDate(date: string): string {
  return formatLessonDate(date).toLowerCase()
}

/** The line under a closed request: where it ended up or why it closed. */
function closedLine(request: MakeupRequest): string | null {
  if (request.status === 'APPROVED') {
    const lesson = request.proposed ?? request.target
    return `Para el ${shortDate(lesson.lessonDate)}, ${lesson.startTime}`
  }
  const reason = closeReasonText(request, 'student')
  return reason ? `Motivo: ${reason}` : null
}

function recoverableText(count: number): string {
  return count === 1 ? 'Tenés 1 clase para recuperar' : `Tenés ${count} clases para recuperar`
}

/** CU-08, RF-44, RF-47, RN-19: the student's make-up requests, the open one first (DI-157). */
export function MyMakeupRequests() {
  const requests = useMyMakeupRequestsQuery()
  const candidates = useMakeupCandidatesQuery('me')
  const home = useMyHomeQuery()
  const online = useOnline()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const [notice, setNotice] = useState<NoticeData | null>(null)
  const [showPrevious, setShowPrevious] = useState(false)

  const all = requests.data ?? []
  const open = openRequest(all)
  const recoverable = countToRecover(candidates.data ?? [])
  const previous = all
    .filter((request) => request !== open)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))

  return (
    <section aria-labelledby="my-requests-heading" className={styles.section}>
      <h2 id="my-requests-heading" ref={headingRef} tabIndex={-1} className={styles.title}>
        Mis solicitudes
      </h2>

      {notice && <Notice {...notice} onClose={() => setNotice(null)} />}
      {!online && <Notice kind="info" text="Sin conexión: lo que ves puede no estar al día." />}

      {requests.isPending && (
        <>
          <p role="status">Cargando tus solicitudes…</p>
          <ul className={styles.skeletons} aria-hidden="true">
            {SKELETON_ROWS.map((row) => (
              <li key={row} className={styles.skeleton} />
            ))}
          </ul>
        </>
      )}

      {requests.isError && !requests.data && (
        <QueryError
          title="No pudimos cargar tus solicitudes"
          reason={readErrorText(requests.error)}
          onRetry={() => void requests.refetch()}
          retrying={requests.isFetching}
        />
      )}

      {requests.data && (
        <>
          {open ? (
            <ul className={styles.list}>
              <MyMakeupRequestCard
                key={open.id}
                request={open}
                onNotice={setNotice}
                focusHeading={() => headingRef.current?.focus()}
              />
            </ul>
          ) : candidates.isPending || home.isPending ? null : showRecoverHint(
              recoverable,
              home.data?.paymentStanding,
            ) ? (
            <Link className={screenStyles.linkRow} to={recoverViewPath('/calendar')}>
              <span>{recoverableText(recoverable)}</span>
              <strong>
                Recuperar <span aria-hidden="true">›</span>
              </strong>
            </Link>
          ) : (
            <p>No tenés solicitudes abiertas.</p>
          )}

          {previous.length > 0 && (
            <>
              <button
                type="button"
                className={`${screenStyles.secondaryButton} ${styles.toggle}`}
                aria-expanded={showPrevious}
                onClick={() => setShowPrevious((value) => !value)}
              >
                Anteriores ({previous.length})
              </button>
              {showPrevious && (
                <ul className={styles.list}>
                  {previous.map((request) => (
                    <li key={request.id} className={styles.card}>
                      <StatusBadge variant="filled">{requestStatusLabel(request.status)}</StatusBadge>
                      <p className={styles.name}>
                        {originText(request.original.kind, shortDate(request.original.lessonDate), 'myRequests')}
                      </p>
                      {closedLine(request) && <p>{closedLine(request)}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </>
          )}
        </>
      )}
    </section>
  )
}
