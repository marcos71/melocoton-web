import { useState } from 'react'
import { Link } from 'react-router'
import { actionErrorText, readErrorText } from '../api/actionErrors'
import { useCancelMyWithdrawalRequest, useMyWithdrawalRequestsQuery } from '../api/withdrawals'
import { CANNOT_REQUEST_REASON, formatInstantDate, studentScheduledText } from '../lib/withdrawals'
import { useOnline } from '../lib/useOnline'
import screenStyles from '../screens/Screen.module.css'
import { ActionError } from './ActionError'
import { ConfirmDialog } from './ConfirmDialog'
import { DisabledReason } from './DisabledReason'
import styles from './MyWithdrawal.module.css'
import { Notice } from './Notice'
import { QueryError } from './QueryError'
import { StatusBadge } from './StatusBadge'

/** CU-10, RF-20, DI-176, DI-246: the student's "Baja del taller" on Mi perfil: the pending request, or how to ask for one. */
export function MyWithdrawal() {
  const requests = useMyWithdrawalRequestsQuery()
  const cancel = useCancelMyWithdrawalRequest()
  const online = useOnline()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [cancelled, setCancelled] = useState(false)

  // Only the pending request is shown: there is no history (DI-176).
  const pending = requests.data?.items.find((item) => item.status === 'PENDING')
  /** DI-187: once the teacher scheduled it, it comes before the request and there is nothing to do. */
  const scheduledDate = requests.data?.withdrawalEffectiveDate ?? null

  function confirmCancel() {
    if (!pending) return
    setError(null)
    cancel.mutate(pending.id, {
      onSuccess: () => {
        setConfirming(false)
        setCancelled(true)
      },
      onError: (failure) => {
        setConfirming(false)
        setError(actionErrorText(failure))
      },
    })
  }

  return (
    <section aria-labelledby="my-withdrawal-heading" className={styles.section}>
      <h2 id="my-withdrawal-heading" className={styles.title}>
        Baja del taller
      </h2>

      {cancelled && <Notice kind="success" text="Cancelaste la solicitud de baja." onClose={() => setCancelled(false)} />}
      {error && <ActionError text={error} />}

      {requests.isPending && (
        <>
          <p role="status">Cargando tu baja…</p>
          <div className={styles.skeleton} aria-hidden="true" />
        </>
      )}

      {requests.isError && !requests.data && (
        <QueryError
          title="No pudimos cargar tu baja"
          reason={readErrorText(requests.error)}
          onRetry={() => void requests.refetch()}
          retrying={requests.isFetching}
        />
      )}

      {requests.data && scheduledDate && (
        <div className={styles.card}>
          <StatusBadge>Baja programada</StatusBadge>
          <p>{studentScheduledText(scheduledDate)}</p>
        </div>
      )}

      {requests.data && !scheduledDate && pending && (
        <div className={styles.card}>
          <StatusBadge variant="filled">Pendiente</StatusBadge>
          <p>
            Pediste la baja el {formatInstantDate(pending.createdAt)}. Hasta que la docente la aplique,
            seguís viniendo a tu turno y podés cancelarla.
          </p>
          {online ? (
            <button
              type="button"
              className={`${screenStyles.secondaryButton} ${styles.fullWidth}`}
              onClick={() => setConfirming(true)}
            >
              Cancelar la solicitud de baja
            </button>
          ) : (
            <DisabledReason
              label="Cancelar la solicitud de baja"
              reason="Sin conexión: hace falta internet para cancelar la solicitud."
            />
          )}
        </div>
      )}

      {requests.data && !scheduledDate && !pending && requests.data.canRequest && (
        online ? (
          <Link className={`${screenStyles.secondaryButton} ${styles.fullWidth}`} to="/home/withdrawal">
            Solicitar baja
          </Link>
        ) : (
          <DisabledReason
            label="Solicitar baja"
            reason="Sin conexión: hace falta internet para solicitar la baja."
          />
        )
      )}

      {requests.data && !scheduledDate && !pending && !requests.data.canRequest && (
        <DisabledReason label="Solicitar baja" reason={CANNOT_REQUEST_REASON} />
      )}

      {confirming && (
        <ConfirmDialog
          title="¿Cancelar la solicitud de baja?"
          description="Seguís en el taller con tu turno fijo."
          confirmLabel="Sí, cancelar"
          pendingLabel="Cancelando…"
          cancelLabel="Volver"
          pending={cancel.isPending}
          onConfirm={confirmCancel}
          onCancel={() => setConfirming(false)}
        />
      )}
    </section>
  )
}
