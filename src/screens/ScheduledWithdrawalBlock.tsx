import { useState } from 'react'
import { actionErrorText } from '../api/actionErrors'
import { useCancelScheduledWithdrawal } from '../api/withdrawals'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DisabledReason } from '../components/DisabledReason'
import { formatDate } from '../lib/format'
import { useNow } from '../lib/useNow'
import { useOnline } from '../lib/useOnline'
import { lastDayBefore } from '../lib/withdrawals'
import { workshopToday } from '../lib/workshopTime'
import screenStyles from './Screen.module.css'
import styles from './StudentProfileScreen.module.css'

const APPLIES_TODAY = 'La baja se aplica hoy: ya no se puede cancelar.'
const NOT_SCHEDULED_ANYMORE = 'La baja ya no está programada: puede que ya se haya aplicado.'

type ScheduledWithdrawalBlockProps = {
  studentId: number
  studentName: string
  /** The 1st of the month the withdrawal takes effect. */
  effectiveDate: string
  onCancelled: (text: string) => void
  onFailed: (text: string) => void
}

/** DI-187, RF-21: the profile's block of a scheduled withdrawal, with the way to undo it. */
export function ScheduledWithdrawalBlock({
  studentId,
  studentName,
  effectiveDate,
  onCancelled,
  onFailed,
}: ScheduledWithdrawalBlockProps) {
  const online = useOnline()
  // DI-193: from the effective date on the API rejects the undo, so the screen does not offer it.
  const appliesToday = workshopToday(useNow()) >= effectiveDate
  const cancel = useCancelScheduledWithdrawal(studentId)
  const [confirming, setConfirming] = useState(false)

  function confirm() {
    cancel.mutate(undefined, {
      onSuccess: () => {
        setConfirming(false)
        onCancelled(`Cancelamos la baja programada de ${studentName}.`)
      },
      onError: (error) => {
        setConfirming(false)
        onFailed(actionErrorText(error, { byCode: { status_conflict: NOT_SCHEDULED_ANYMORE } }))
      },
    })
  }

  return (
    <div className={styles.section}>
      <p className={styles.plain}>
        Se da de baja el {formatDate(effectiveDate)}. Viene a sus clases hasta el{' '}
        {formatDate(lastDayBefore(effectiveDate))}.
      </p>
      {online && appliesToday ? (
        <DisabledReason label="Cancelar baja programada" reason={APPLIES_TODAY} />
      ) : online ? (
        <button
          type="button"
          className={`${screenStyles.secondaryButton} ${styles.fullWidth}`}
          onClick={() => setConfirming(true)}
        >
          Cancelar baja programada
        </button>
      ) : (
        <DisabledReason
          label="Cancelar baja programada"
          reason="Sin conexión: hace falta internet para cancelar la baja programada."
        />
      )}

      {confirming && (
        <ConfirmDialog
          title={`¿Cancelar la baja programada de ${studentName}?`}
          description="Sigue en el taller y se le vuelven a generar sus clases fijas. Las recuperaciones y solicitudes que se cancelaron no vuelven: si las quiere, hay que pedirlas de nuevo."
          confirmLabel="Sí, cancelar la baja"
          pendingLabel="Cancelando…"
          cancelLabel="Volver"
          pending={cancel.isPending}
          onConfirm={confirm}
          onCancel={() => setConfirming(false)}
        />
      )}
    </div>
  )
}
