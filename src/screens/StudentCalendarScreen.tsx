import { usePendingItemsQuery } from '../api/pendingItems'
import { useStudentQuery, type StudentProfile } from '../api/students'
import { CalendarView } from '../components/CalendarView'
import { Notice } from '../components/Notice'
import { useBackTarget } from '../layout/backTarget'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useRouteId } from '../lib/useRouteId'
import styles from './Screen.module.css'
import { StudentGate } from './StudentGate'

const INACTIVE_REASON =
  'Está inactivo: no se le piden recuperaciones. Sus ausencias se conservan y su plazo sigue corriendo.'

function StudentCalendarBody({ student }: { student: StudentProfile }) {
  const headingRef = useHeadingFocus()
  const pending = usePendingItemsQuery()
  useBackTarget({ to: `/students/${student.id}`, label: student.name })
  // E12: only a PENDING request shows here; a COUNTER_PROPOSED one falls back to the API's 409.
  const hasOpenRequest =
    pending.data?.makeupRequests.items.some((item) => item.student.id === student.id) ?? false

  return (
    <section className={styles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
        Calendario de {student.name}
      </h1>
      {!student.active && <Notice kind="info" text="Está inactivo: ves su historial de clases." />}
      <CalendarView
        who={student.id}
        voice="teacher"
        payment={{ standing: student.paymentStanding ?? null, owedMonths: student.owedMonths }}
        hasOpenRequest={hasOpenRequest}
        blockedReason={student.active ? undefined : INACTIVE_REASON}
        requestPath={(bookingId) => `/students/${student.id}/makeup?absence=${bookingId}`}
      />
    </section>
  )
}

/** CU-07, T-b: the lead teacher's view of a student's calendar, where she can cancel a make-up (CU-09). */
export function StudentCalendarScreen() {
  const id = useRouteId()
  const student = useStudentQuery(id)
  return (
    <StudentGate
      id={id}
      query={student}
      loadingText="Cargando alumno…"
      errorTitle="No pudimos cargar al alumno"
    >
      {(loaded) => <StudentCalendarBody student={loaded} />}
    </StudentGate>
  )
}
