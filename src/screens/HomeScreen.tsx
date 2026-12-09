import { useState } from 'react'
import { useLocation } from 'react-router'
import { MyMakeupRequests } from '../components/MyMakeupRequests'
import { MyWithdrawal } from '../components/MyWithdrawal'
import { Notice } from '../components/Notice'
import { noticeFromState } from '../lib/navState'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import styles from './Screen.module.css'

/** The student's Inicio; for now only "Mis solicitudes" (DI-157): iteration 7 adds the rest around it. */
export function HomeScreen() {
  const headingRef = useHeadingFocus()
  const location = useLocation()
  const [notice, setNotice] = useState(() => noticeFromState(location.state))
  return (
    <section className={styles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
        Inicio
      </h1>
      {notice && <Notice {...notice} onClose={() => setNotice(null)} />}
      <MyMakeupRequests />
      <MyWithdrawal />
    </section>
  )
}
