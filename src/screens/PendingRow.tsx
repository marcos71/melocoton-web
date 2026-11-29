import { useEffect, useRef, useState } from 'react'
import type { AttendanceMark } from '../api/today'
import { AttendanceTag } from '../components/AttendanceTag'
import { DisabledReason } from '../components/DisabledReason'
import { Notice } from '../components/Notice'
import { PhoneLink } from '../components/PhoneLink'
import { OFFLINE_REASON, markLabel } from '../lib/attendance'
import { formatCompactDate } from '../lib/format'
import { lateConfirmText, type PendingRowModel } from '../lib/lateAttendance'
import styles from './Pending.module.css'
import screenStyles from './Screen.module.css'

type PendingRowProps = {
  model: PendingRowModel
  online: boolean
  /** Another action is running: every button waits. */
  busy: boolean
  /** The mark being saved on this row, if any. */
  savingMark: AttendanceMark | null
  onMark: (mark: AttendanceMark) => void
}

/** The outcome of an action, where the focus goes because the buttons that had it may be gone (DI-103). */
function Feedback({ outcome }: { outcome: NonNullable<PendingRowModel['outcome']> }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [outcome.id])

  return (
    <div ref={ref} tabIndex={-1} className={styles.feedback}>
      {outcome.kind === 'error' ? (
        <Notice kind="error" text={outcome.text} />
      ) : (
        // Success and notice (DI-109) share the neutral box: neither is an error.
        <p role="status" className={styles.saved}>
          {outcome.text}
        </p>
      )}
    </div>
  )
}

/**
 * A booking nobody marked (CU-18, DI-106, DI-107). Tapping a mark asks for confirmation in place
 * because the mark is final; the row stays on screen with its outcome until the person leaves.
 */
export function PendingRow({ model, online, busy, savingMark, onMark }: PendingRowProps) {
  const { item, listed, outcome } = model
  const nameId = `pending-name-${item.bookingId}`
  const whenId = `pending-when-${item.bookingId}`
  const describedBy = `${nameId} ${whenId}`
  const outcomeId = outcome?.id ?? 0

  // The prompt belongs to the outcome it was opened on: a new outcome, or the row leaving the list, closes it.
  const [opened, setOpened] = useState<{ mark: AttendanceMark; outcomeId: number } | null>(null)
  const confirming = listed && opened?.outcomeId === outcomeId ? opened.mark : null
  const absentRef = useRef<HTMLButtonElement>(null)
  const presentRef = useRef<HTMLButtonElement>(null)
  const promptRef = useRef<HTMLParagraphElement>(null)
  const restoreFocus = useRef<AttendanceMark | null>(null)

  useEffect(() => {
    if (confirming) {
      promptRef.current?.focus()
    } else if (restoreFocus.current) {
      const button = restoreFocus.current === 'PRESENT' ? presentRef : absentRef
      restoreFocus.current = null
      button.current?.focus()
    }
  }, [confirming])

  // A success or a notice (DI-109) closes the row: the mark is final or it was never ours to save.
  const settled = outcome?.kind === 'success' || outcome?.kind === 'notice'

  function markButton(mark: AttendanceMark) {
    const primary = mark === 'PRESENT'
    if (!online) return <DisabledReason label={markLabel(mark)} reason={OFFLINE_REASON} primary={primary} />
    return (
      <button
        ref={primary ? presentRef : absentRef}
        type="button"
        className={primary ? screenStyles.button : screenStyles.secondaryButton}
        aria-describedby={describedBy}
        disabled={busy}
        onClick={() => setOpened({ mark, outcomeId })}
      >
        {markLabel(mark)}
      </button>
    )
  }

  function actions() {
    if (!listed || settled) return null
    if (confirming === null) {
      // DI-52: the safe option (Ausente) on the left, Presente on the right.
      return (
        <div className={styles.markRow}>
          {markButton('ABSENT')}
          {markButton('PRESENT')}
        </div>
      )
    }
    const label = `Marcar ${markLabel(confirming)}`
    return (
      <>
        <p ref={promptRef} tabIndex={-1} className={styles.prompt}>
          {lateConfirmText(item.student.name, confirming)}
        </p>
        <div className={styles.markRow}>
          <button
            type="button"
            className={screenStyles.secondaryButton}
            aria-describedby={describedBy}
            disabled={busy}
            onClick={() => {
              restoreFocus.current = confirming
              setOpened(null)
            }}
          >
            Cancelar
          </button>
          {online ? (
            <button
              type="button"
              className={screenStyles.button}
              aria-describedby={describedBy}
              disabled={busy}
              onClick={() => onMark(confirming)}
            >
              {savingMark === confirming ? 'Guardando…' : label}
            </button>
          ) : (
            <DisabledReason label={label} reason={OFFLINE_REASON} primary />
          )}
        </div>
      </>
    )
  }

  return (
    <li className={styles.row}>
      <p id={nameId} className={styles.name}>
        {item.student.name}
      </p>
      <p id={whenId} className={styles.when}>
        {formatCompactDate(item.lessonDate)} · {item.startTime} a {item.endTime}
      </p>
      {outcome?.kind === 'success' ? (
        <AttendanceTag status={outcome.status} />
      ) : (
        listed && outcome?.kind !== 'notice' && <AttendanceTag status="UNRECORDED" />
      )}
      <PhoneLink name={item.student.name} phone={item.student.phone} />
      {actions()}
      {outcome && <Feedback outcome={outcome} />}
    </li>
  )
}
