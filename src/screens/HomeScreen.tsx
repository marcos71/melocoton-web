import { useState } from 'react'
import { useLocation } from 'react-router'
import { MyMakeupRequests } from '../components/MyMakeupRequests'
import { MyWithdrawalSummary } from '../components/MyWithdrawalSummary'
import { Notice } from '../components/Notice'
import { NextLessonSection, PaymentDebtNotice } from '../components/StudentHomeSections'
import { noticeFromState } from '../lib/navState'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import styles from './Screen.module.css'

/** The student's Inicio (CU-21, DI-244): the debt banner when the student owes, next lesson, requests and a row to Mi perfil while a withdrawal is open, in that order. */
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
      <PaymentDebtNotice />
      <NextLessonSection />
      <MyMakeupRequests />
      <MyWithdrawalSummary />
    </section>
  )
}
