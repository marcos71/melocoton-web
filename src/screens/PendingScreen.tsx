import { useState } from 'react'
import { useLocation } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import { usePendingItemsQuery } from '../api/pendingItems'
import { useSession } from '../auth/session'
import { Notice } from '../components/Notice'
import { QueryError } from '../components/QueryError'
import { useBackTarget } from '../layout/backTarget'
import { ALL_MARKED_TEXT, LATE_HINT } from '../lib/lateAttendance'
import { noticeFromState } from '../lib/navState'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useOnline } from '../lib/useOnline'
import styles from './Pending.module.css'
import { PendingMakeupRequestCard } from './PendingMakeupRequestCard'
import { PendingRow } from './PendingRow'
import { PendingWithdrawalRequestCard } from './PendingWithdrawalRequestCard'
import screenStyles from './Screen.module.css'
import { usePendingActions } from './usePendingActions'

const SKELETON_ROWS = [0, 1, 2]

/** CU-18, DI-94, DI-95, DI-106: the bookings nobody marked in the last 30 days. Only the account menu opens it. */
export function PendingScreen() {
  useBackTarget({ to: '/today', label: 'Hoy' })
  const headingRef = useHeadingFocus()
  const { user } = useSession()
  const location = useLocation()
  const [notice, setNotice] = useState(() => noticeFromState(location.state))
  const online = useOnline()
  const pending = usePendingItemsQuery()
  const serverItems = pending.data?.unrecordedBookings.items ?? []
  const { rows, saving, busy, markLate } = usePendingActions(serverItems)

  return (
    <section className={screenStyles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Pendientes
      </h1>

      {notice && <Notice {...notice} onClose={() => setNotice(null)} />}

      {!online && (
        <Notice kind="info" text="Sin conexión: lo que ves puede no estar al día." />
      )}

      {pending.isPending && (
        <>
          <p role="status">Cargando los pendientes…</p>
          <ul className={styles.skeletons} aria-hidden="true">
            {SKELETON_ROWS.map((row) => (
              <li key={row} className={styles.skeleton} />
            ))}
          </ul>
        </>
      )}

      {pending.isError && !pending.data && (
        <QueryError
          title="No pudimos cargar los pendientes"
          reason={readErrorText(pending.error)}
          onRetry={() => void pending.refetch()}
          retrying={pending.isFetching}
        />
      )}

      {pending.data && user?.role === 'LEAD_TEACHER' && (
        <section aria-labelledby="requests-heading" className={styles.group}>
          <h2 id="requests-heading" className={styles.groupTitle}>
            Solicitudes de recuperación ({pending.data.makeupRequests.count})
          </h2>
          {pending.data.makeupRequests.items.length === 0 ? (
            <p className={screenStyles.empty}>
              No hay solicitudes pendientes. Cuando alguien pida una recuperación, aparece acá.
            </p>
          ) : (
            <>
              <p className={styles.hint}>
                Vencen al inicio de la clase pedida: arriba, la que vence primero.
              </p>
              <ul className={styles.list}>
                {pending.data.makeupRequests.items.map((request) => (
                  <PendingMakeupRequestCard key={request.id} request={request} />
                ))}
              </ul>
            </>
          )}
        </section>
      )}

      {pending.data && user?.role === 'LEAD_TEACHER' && (
        <section aria-labelledby="withdrawals-heading" className={styles.group}>
          <h2 id="withdrawals-heading" className={styles.groupTitle}>
            Solicitudes de baja ({pending.data.withdrawalRequests.count})
          </h2>
          {pending.data.withdrawalRequests.items.length === 0 ? (
            <p className={screenStyles.empty}>No hay solicitudes de baja.</p>
          ) : (
            <ul className={styles.list}>
              {pending.data.withdrawalRequests.items.map((request) => (
                <PendingWithdrawalRequestCard key={request.id} request={request} />
              ))}
            </ul>
          )}
        </section>
      )}

      {pending.data && (
        <section aria-labelledby="unrecorded-heading" className={styles.group}>
          <h2 id="unrecorded-heading" className={styles.groupTitle}>
            Asistencia sin marcar ({pending.data.unrecordedBookings.count})
          </h2>
          {rows.length === 0 && (
            <p className={screenStyles.empty}>
              No quedó asistencia sin marcar en los últimos 30 días.
            </p>
          )}
          {rows.length > 0 && serverItems.length === 0 && <p role="status">{ALL_MARKED_TEXT}</p>}
          {serverItems.length > 0 && <p className={styles.hint}>{LATE_HINT}</p>}
          {rows.length > 0 && (
            <ul className={styles.list}>
              {rows.map((model, index) => (
                <PendingRow
                  key={model.item.bookingId}
                  model={model}
                  online={online}
                  busy={busy}
                  savingMark={saving?.bookingId === model.item.bookingId ? saving.mark : null}
                  onMark={(mark) => markLate(model.item, index, mark)}
                />
              ))}
            </ul>
          )}
        </section>
      )}
    </section>
  )
}
