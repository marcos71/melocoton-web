import { useEffect, useState, useSyncExternalStore } from 'react'
import { wakeGate, type WakeGate } from '../api/wake'
import styles from './ApiWakeNotice.module.css'

/** The notice only appears when the wait is noticeable. */
export const NOTICE_DELAY_MS = 2_000

/**
 * Tells the person that the server is waking up (the free hosting plan puts it to
 * sleep when idle). It is a status, not an error, so it uses no colour of its own.
 */
export function ApiWakeNotice({ gate = wakeGate }: { gate?: WakeGate }) {
  const state = useSyncExternalStore(gate.subscribe, gate.getState)
  const [waitedLongEnough, setWaitedLongEnough] = useState(false)

  useEffect(() => {
    if (state !== 'waking') return undefined
    const timer = setTimeout(() => setWaitedLongEnough(true), NOTICE_DELAY_MS)
    return () => {
      clearTimeout(timer)
      setWaitedLongEnough(false)
    }
  }, [state])

  if (state !== 'waking' || !waitedLongEnough) return null
  return (
    <div role="status" className={styles.notice}>
      <p className={styles.title}>Conectando con el servidor…</p>
      <p className={styles.body}>
        Si nadie usó la app en un rato, puede tardar hasta un minuto. No hace falta tocar nada.
      </p>
    </div>
  )
}
