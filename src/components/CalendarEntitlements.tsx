import { readErrorText } from '../api/actionErrors'
import { useMakeupEntitlementsQuery, type Who } from '../api/makeups'
import { entitlementLabel, entitlementsToShow } from '../lib/makeups'
import { monthTitle } from '../lib/calendarMonth'
import styles from './CalendarView.module.css'
import { QueryError } from './QueryError'
import { StatusBadge } from './StatusBadge'

function absencesText(count: number): string {
  return count === 1 ? '1 falta para recuperar' : `${count} faltas para recuperar`
}

/** RF-13, DI-147: the recovery of each month, newest first. Hidden for a student without one (drop-in). */
export function CalendarEntitlements({ who }: { who: Who }) {
  const entitlements = useMakeupEntitlementsQuery(who)

  const shown = entitlements.data ? entitlementsToShow(entitlements.data) : []

  if (entitlements.isSuccess && shown.length === 0) return null

  return (
    <section className={styles.section} aria-labelledby="entitlements-title">
      <h2 id="entitlements-title" className={styles.sectionTitle}>
        Recuperación por mes
      </h2>
      {entitlements.isPending && <p role="status">Cargando la recuperación por mes…</p>}
      {entitlements.isError && (
        <QueryError
          title="No pudimos cargar la recuperación por mes"
          reason={readErrorText(entitlements.error)}
          onRetry={() => void entitlements.refetch()}
          retrying={entitlements.isFetching}
        />
      )}
      {entitlements.isSuccess && (
        <ul className={styles.list}>
          {shown.map((entitlement) => (
            <li key={entitlement.entitlementMonth} className={styles.card}>
              <div className={styles.cardTop}>
                <span className={styles.cardTitle}>{monthTitle(entitlement.entitlementMonth)}</span>
                <StatusBadge>{entitlementLabel(entitlement.status)}</StatusBadge>
              </div>
              {entitlement.recoverableAbsences > 0 && (
                <p className={styles.muted}>{absencesText(entitlement.recoverableAbsences)}</p>
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
