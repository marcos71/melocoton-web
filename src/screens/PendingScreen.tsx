import { readErrorText } from '../api/actionErrors'
import { usePendingItemsQuery } from '../api/pendingItems'
import { Notice } from '../components/Notice'
import { QueryError } from '../components/QueryError'
import { useBackTarget } from '../layout/backTarget'
import { ALL_MARKED_TEXT, LATE_HINT } from '../lib/lateAttendance'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useOnline } from '../lib/useOnline'
import styles from './Pending.module.css'
import { PendingRow } from './PendingRow'
import screenStyles from './Screen.module.css'
import { usePendingActions } from './usePendingActions'

const SKELETON_ROWS = [0, 1, 2]

/** CU-18, DI-94, DI-95, DI-106: the bookings nobody marked in the last 30 days. Only the account menu opens it. */
export function PendingScreen() {
  useBackTarget({ to: '/today', label: 'Hoy' })
  const headingRef = useHeadingFocus()
  const online = useOnline()
  const pending = usePendingItemsQuery()
  const serverItems = pending.data?.unrecordedBookings.items ?? []
  const { rows, saving, busy, markLate } = usePendingActions(serverItems)

  return (
    <section className={screenStyles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Pendientes
      </h1>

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

      {pending.data && (
        <section aria-labelledby="unrecorded-heading" className={styles.group}>
          <h2 id="unrecorded-heading" className={styles.groupTitle}>
            Reservas sin registrar ({pending.data.unrecordedBookings.count})
          </h2>
          {rows.length === 0 && (
            <p className={screenStyles.empty}>
              No quedaron reservas sin registrar en los últimos 30 días.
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
