import { useEffect, useId, useRef } from 'react'
import type { AttendanceMark, TodayBooking, TodayLesson, TodayPiece } from '../api/today'
import { Notice } from '../components/Notice'
import { PhoneLink } from '../components/PhoneLink'
import { StatusBadge } from '../components/StatusBadge'
import { bookingTypeLabel } from '../lib/format'
import { standingLabel } from '../lib/payments'
import styles from './Today.module.css'
import { TodayAttendance } from './TodayAttendance'
import { TodayPieces } from './TodayPieces'
import type { CardFeedback, PendingAttendance } from './useTodayActions'

type TodayStudentCardProps = {
  booking: TodayBooking
  lesson: Pick<TodayLesson, 'phase' | 'startTime'>
  online: boolean
  /** The feedback of the last action, only when it belongs to this card. */
  feedback: CardFeedback | null
  /** The attendance action in flight, on any card: they all wait for it. */
  pending: PendingAttendance | null
  onMark: (mark: AttendanceMark) => void
  piecesOpen: boolean
  onTogglePieces: () => void
  onAdvance: (piece: TodayPiece, opener: HTMLElement) => void
}

/** The feedback of an action: where the focus goes, because the buttons that had it may be gone (DI-103). */
function Feedback({ feedback }: { feedback: CardFeedback }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [feedback.id])

  const { notice } = feedback
  return (
    <div ref={ref} tabIndex={-1} className={styles.feedback}>
      {notice.kind === 'error' ? (
        <Notice {...notice} />
      ) : (
        <p role="status" className={styles.saved}>
          {notice.text}
        </p>
      )}
    </div>
  )
}

/** One student of the lesson in Hoy (DI-92): name, type, phone, attendance and the feedback of the last action. */
export function TodayStudentCard({
  booking,
  lesson,
  online,
  feedback,
  pending,
  onMark,
  piecesOpen,
  onTogglePieces,
  onAdvance,
}: TodayStudentCardProps) {
  const nameId = useId()
  const { student } = booking
  const mine = pending?.bookingId === booking.id ? pending.action : null
  return (
    <li className={styles.card}>
      <div className={styles.cardHeader} data-testid="card-header">
        <h2 id={nameId} className={styles.name}>
          {student.name}
        </h2>
        <StatusBadge>{bookingTypeLabel(booking.type)}</StatusBadge>
      </div>
      {(booking.prepaymentStatus === 'NOT_PREPAID' || booking.paymentStanding) && (
        <div className={styles.tags}>
          {booking.prepaymentStatus === 'NOT_PREPAID' && (
            <StatusBadge variant="filled">Sin pago previo</StatusBadge>
          )}
          {booking.paymentStanding && (
            <StatusBadge variant={booking.paymentStanding === 'IN_ARREARS' ? 'filled' : 'outline'}>
              {standingLabel(booking.paymentStanding)}
            </StatusBadge>
          )}
        </div>
      )}
      <PhoneLink name={student.name} phone={student.phone} />
      <TodayAttendance
        booking={booking}
        lesson={lesson}
        online={online}
        busy={pending !== null}
        savingMark={mine}
        onMark={onMark}
        describedBy={nameId}
      />
      {feedback && <Feedback feedback={feedback} />}
      <TodayPieces
        pieces={booking.pieces}
        studentName={student.name}
        open={piecesOpen}
        online={online}
        onToggle={onTogglePieces}
        onAdvance={onAdvance}
      />
    </li>
  )
}
