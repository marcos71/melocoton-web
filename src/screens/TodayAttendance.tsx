import { useEffect, useRef, useState } from 'react'
import type { AttendanceMark, TodayBooking, TodayLesson } from '../api/today'
import { AttendanceTag } from '../components/AttendanceTag'
import { DisabledReason } from '../components/DisabledReason'
import {
  CORRECTION_DEADLINE_TEXT,
  OFFLINE_REASON,
  correctionBlockedText,
  correctionTarget,
  markLabel,
  markOptions,
} from '../lib/attendance'
import screenStyles from './Screen.module.css'
import styles from './Today.module.css'

type TodayAttendanceProps = {
  booking: TodayBooking
  lesson: Pick<TodayLesson, 'phase' | 'startTime'>
  online: boolean
  /** Another action is running: every button waits, and the tapped one reads "Guardando…". */
  busy: boolean
  /** The mark being saved on this booking, if any. */
  savingMark: AttendanceMark | null
  onMark: (mark: AttendanceMark) => void
  /** Set to describe each button with the student's name, so identical buttons are told apart. */
  describedBy: string
}

type MarkButtonProps = {
  mark: AttendanceMark
  label?: string
  primary: boolean
  option: ReturnType<typeof markOptions>[AttendanceMark]
  busy: boolean
  saving: boolean
  describedBy: string
  onMark: (mark: AttendanceMark) => void
}

/** A mark button, or the dotted one with its reason in text when the mark is not available. */
function MarkButton({ mark, label = markLabel(mark), primary, option, busy, saving, describedBy, onMark }: MarkButtonProps) {
  if (!option.enabled) return <DisabledReason label={label} reason={option.reason} primary={primary} />
  return (
    <button
      type="button"
      className={primary ? screenStyles.button : screenStyles.secondaryButton}
      aria-describedby={describedBy}
      disabled={busy}
      onClick={() => onMark(mark)}
    >
      {saving ? 'Guardando…' : label}
    </button>
  )
}

/**
 * The attendance zone of a student's card (CU-18, DI-49, DI-52, DI-103). Which buttons exist
 * follows `allowedMarks`; the PWA only words the reason a mark is not there.
 */
export function TodayAttendance({ booking, lesson, online, busy, savingMark, onMark, describedBy }: TodayAttendanceProps) {
  const options = markOptions(booking, lesson, online)
  const target = correctionTarget(booking)
  // The correction row belongs to the status it was opened on: when the status changes it closes by itself.
  const [correctingFrom, setCorrectingFrom] = useState<TodayBooking['status'] | null>(null)
  const correcting = target !== null && correctingFrom === booking.status
  const correctRef = useRef<HTMLButtonElement>(null)
  const restoreFocus = useRef(false)

  useEffect(() => {
    if (!correcting && restoreFocus.current) {
      restoreFocus.current = false
      correctRef.current?.focus()
    }
  }, [correcting])

  if (booking.status === 'SCHEDULED') {
    // DI-52: the safe option (Ausente) on the left, Presente on the right.
    return (
      <div className={styles.markRow}>
        {(['ABSENT', 'PRESENT'] as const).map((mark) => (
          <MarkButton
            key={mark}
            mark={mark}
            primary={mark === 'PRESENT'}
            option={options[mark]}
            busy={busy}
            saving={savingMark === mark}
            describedBy={describedBy}
            onMark={onMark}
          />
        ))}
      </div>
    )
  }

  return (
    <div className={styles.recorded}>
      <AttendanceTag status={booking.status} />
      {target === null ? (
        <p className={styles.hint}>{correctionBlockedText(booking)}</p>
      ) : (
        <>
          <p className={styles.hint}>{CORRECTION_DEADLINE_TEXT}</p>
          {correcting ? (
            <div className={styles.markRow}>
              <button
                type="button"
                className={screenStyles.secondaryButton}
                aria-describedby={describedBy}
                disabled={busy}
                onClick={() => {
                  restoreFocus.current = true
                  setCorrectingFrom(null)
                }}
              >
                Cancelar
              </button>
              <MarkButton
                mark={target}
                label={`Marcar ${markLabel(target)}`}
                primary
                option={options[target]}
                busy={busy}
                saving={savingMark === target}
                describedBy={describedBy}
                onMark={onMark}
              />
            </div>
          ) : online ? (
            <button
              ref={correctRef}
              type="button"
              className={screenStyles.secondaryButton}
              aria-describedby={describedBy}
              disabled={busy}
              onClick={() => setCorrectingFrom(booking.status)}
            >
              Corregir
            </button>
          ) : (
            <DisabledReason label="Corregir" reason={OFFLINE_REASON} />
          )}
        </>
      )}
    </div>
  )
}
