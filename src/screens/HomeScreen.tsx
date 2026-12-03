import { MyMakeupRequests } from '../components/MyMakeupRequests'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import styles from './Screen.module.css'

/** The student's Inicio; for now only "Mis solicitudes" (DI-157): iteration 7 adds the rest around it. */
export function HomeScreen() {
  const headingRef = useHeadingFocus()
  return (
    <section className={styles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
        Inicio
      </h1>
      <MyMakeupRequests />
    </section>
  )
}
