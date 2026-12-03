import { useLocation, useNavigate } from 'react-router'
import { usePendingItemsQuery } from '../api/pendingItems'
import { useStudentQuery, type StudentProfile } from '../api/students'
import { MakeupRequestFlow } from '../components/MakeupRequestFlow'
import { useBackTarget } from '../layout/backTarget'
import { listFromState, type StudentNavState } from '../lib/navState'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useRouteId } from '../lib/useRouteId'
import styles from './Screen.module.css'
import { StudentGate } from './StudentGate'

/** CU-07 (4k), RF-14: the lead teacher asks for a make-up on the student's behalf. */
export function StudentRequestMakeupScreen() {
  const id = useRouteId()
  const student = useStudentQuery(id)
  return (
    <StudentGate
      id={id}
      query={student}
      loadingText="Cargando ficha…"
      errorTitle="No se pudo cargar la ficha."
    >
      {(profile) => <OnBehalfFlow student={profile} />}
    </StudentGate>
  )
}

function OnBehalfFlow({ student }: { student: StudentProfile }) {
  const navigate = useNavigate()
  const location = useLocation()
  const headingRef = useHeadingFocus()
  const pending = usePendingItemsQuery()
  useBackTarget({ to: `/students/${student.id}`, label: student.name })

  if (!student.active) {
    return (
      <section className={styles.screen}>
        <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
          Pedir recuperación
        </h1>
        <p className={styles.empty}>El alumno está inactivo: no se le asignan turnos ni clases.</p>
      </section>
    )
  }
  if (pending.isPending) {
    return (
      <section className={styles.screen}>
        <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
          Pedir recuperación
        </h1>
        <p role="status">Cargando…</p>
      </section>
    )
  }
  // The open-request check only sees PENDING requests (E12); the API's 409 covers the rest.
  const hasOpenRequest =
    pending.data?.makeupRequests.items.some((item) => item.student.id === student.id) ?? false
  const from = listFromState(location.state)

  return (
    <MakeupRequestFlow
      who={student.id}
      voice="teacher"
      studentName={student.name}
      standing={{ standing: student.paymentStanding ?? null, owedMonths: student.owedMonths }}
      hasOpenRequest={hasOpenRequest}
      onDone={() => {
        const state: StudentNavState = {
          ...(from ? { from } : {}),
          notice: {
            kind: 'success',
            text: `Solicitud enviada para ${student.name}. Quedó Pendiente: la resolvés desde Pendientes.`,
          },
        }
        void navigate(`/students/${student.id}`, { replace: true, state })
      }}
    />
  )
}
