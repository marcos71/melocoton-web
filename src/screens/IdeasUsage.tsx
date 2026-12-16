import { readErrorText } from '../api/actionErrors'
import type { AssistantUsage } from '../api/assistant'
import { QueryError } from '../components/QueryError'
import { counterText, renewalText } from '../lib/assistant'
import styles from './Ideas.module.css'

type UsageState =
  | { status: 'loading' }
  | { status: 'error'; error: unknown; onRetry: () => void; retrying: boolean }
  | { status: 'ready'; usage: AssistantUsage }

/** The card of 10a: how many queries were used this month and when they renew (RF-68, DI-52). */
export function IdeasUsage({ state }: { state: UsageState }) {
  if (state.status === 'loading') {
    return (
      <div>
        <p role="status">Cargando tus consultas…</p>
        <div className={styles.usageSkeleton} aria-hidden="true" />
      </div>
    )
  }
  if (state.status === 'error') {
    return (
      <QueryError
        title="No pudimos cargar tus consultas"
        reason={readErrorText(state.error)}
        onRetry={state.onRetry}
        retrying={state.retrying}
      />
    )
  }
  return (
    <div className={styles.usage}>
      <p className={styles.usageCount}>{counterText(state.usage)}</p>
      <p className={styles.muted}>{renewalText(state.usage.renewsOn)}</p>
    </div>
  )
}
