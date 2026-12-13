import { Link } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import { useMakeupCandidatesQuery, type MakeupCandidate, type Who } from '../api/makeups'
import { attendanceLabel } from '../lib/attendance'
import { formatNumericDate } from '../lib/calendarMonth'
import { capitalize, formatLessonDate } from '../lib/format'
import {
  candidateUnavailableReason,
  exceptionalNote,
  OFFLINE_REQUEST_REASON,
  requestBlock,
  type Voice,
} from '../lib/makeups'
import type { PaymentStanding } from '../lib/payments'
import { workshopToday } from '../lib/workshopTime'
import screenStyles from '../screens/Screen.module.css'
import styles from './CalendarView.module.css'
import { DisabledReason } from './DisabledReason'
import { QueryError } from './QueryError'
import { StatusBadge } from './StatusBadge'

export type PaymentSituation = {
  standing: PaymentStanding | null
  owedMonths: readonly string[]
}

type CalendarAbsencesProps = {
  who: Who
  voice: Voice
  payment: PaymentSituation | null
  hasOpenRequest: boolean
  /** A reason that stops every request, such as an inactive student: shown once, with no per-row control. */
  blockedReason?: string
  online: boolean
  now: Date
  requestPath: (bookingId: number) => string
}

const TEXTS = {
  student: {
    loading: 'Cargando tus clases a recuperar…',
    error: 'No pudimos cargar tus clases a recuperar',
    deadline: (date: string) => `Podés pedirla hasta el ${date}`,
  },
  teacher: {
    loading: 'Cargando las clases a recuperar…',
    error: 'No pudimos cargar las clases a recuperar',
    deadline: (date: string) => `Se puede pedir hasta el ${date}`,
  },
}

// The cards only show the reason: the way out is the flow's own notice.
const NO_LINKS = { payments: '', requests: '' }

/** The first reason this absence cannot be requested now, checked in the order of CU-07. */
function absenceBlockReason(
  candidate: MakeupCandidate,
  { voice, payment, hasOpenRequest, online, now }: Omit<CalendarAbsencesProps, 'who' | 'requestPath' | 'blockedReason'>,
): string | null {
  return (
    requestBlock(
      {
        standing: payment?.standing ?? null,
        owedMonths: payment?.owedMonths ?? [],
        hasOpenRequest,
        online: true,
      },
      voice,
      NO_LINKS,
    )?.reason ??
    candidateUnavailableReason(candidate, workshopToday(now), voice) ??
    (online ? null : OFFLINE_REQUEST_REASON)
  )
}

/** DI-48, DI-241, DI-247: the lessons that can still be recovered, first in the Recuperar view. Hidden when there are none. */
export function CalendarAbsences(props: CalendarAbsencesProps) {
  const { who, voice, requestPath, blockedReason } = props
  const candidates = useMakeupCandidatesQuery(who)
  const texts = TEXTS[voice]

  if (candidates.isSuccess && candidates.data.length === 0) return null

  return (
    <section className={styles.section} aria-labelledby="absences-title">
      <h2 id="absences-title" className={styles.sectionTitle}>
        Clases a recuperar
      </h2>
      {blockedReason && <p>{blockedReason}</p>}
      {candidates.isPending && <p role="status">{texts.loading}</p>}
      {candidates.isError && (
        <QueryError
          title={texts.error}
          reason={readErrorText(candidates.error)}
          onRetry={() => void candidates.refetch()}
          retrying={candidates.isFetching}
        />
      )}
      {candidates.isSuccess && (
        <ul className={styles.list}>
          {candidates.data.map((candidate) => {
            const reason = blockedReason ? null : absenceBlockReason(candidate, props)
            return (
              <li key={candidate.bookingId} className={styles.card}>
                <div className={styles.cardTop}>
                  <span className={styles.cardTitle}>{formatLessonDate(candidate.lessonDate)}</span>
                  <StatusBadge>
                    {attendanceLabel(candidate.kind === 'EXCEPTIONAL' ? 'CANCELLED' : 'ABSENT_RECOVERABLE')}
                  </StatusBadge>
                </div>
                {candidate.kind === 'EXCEPTIONAL' && (
                  <>
                    <p className={styles.muted}>Recuperación excepcional. Clase cerrada por el taller.</p>
                    <p className={styles.muted}>
                      {capitalize(exceptionalNote(candidate.lessonDate, voice))}.
                    </p>
                  </>
                )}
                <p className={styles.muted}>{texts.deadline(formatNumericDate(candidate.requestDeadline))}</p>
                {blockedReason ? null : reason === null ? (
                  <Link
                    className={`${screenStyles.secondaryButton} ${styles.cardAction}`}
                    to={requestPath(candidate.bookingId)}
                  >
                    Pedir recuperación
                  </Link>
                ) : (
                  <div className={styles.cardActionDisabled}>
                    <DisabledReason label="Pedir recuperación" reason={reason} />
                  </div>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
