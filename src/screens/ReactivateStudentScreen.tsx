import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { actionErrorText } from '../api/actionErrors'
import { useReactivateStudent, useStudentQuery, type EnrollmentType, type StudentProfile } from '../api/students'
import { ActionError } from '../components/ActionError'
import { DisabledReason } from '../components/DisabledReason'
import { Notice } from '../components/Notice'
import { RadioCardGroup } from '../components/RadioCardGroup'
import { useBackTarget } from '../layout/backTarget'
import { listFromState, type StudentNavState } from '../lib/navState'
import { formatMonthList } from '../lib/payments'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useOnline } from '../lib/useOnline'
import { useRouteId } from '../lib/useRouteId'
import screenStyles from './Screen.module.css'
import { StudentGate } from './StudentGate'

/** RF-46, DI-68, DI-110, DI-175: the lead teacher brings an inactive student back, with the type they choose. */
export function ReactivateStudentScreen() {
  const id = useRouteId()
  const student = useStudentQuery(id)
  return (
    <StudentGate
      id={id}
      query={student}
      loadingText="Cargando ficha…"
      errorTitle="No se pudo cargar la ficha."
    >
      {(profile) => <Reactivate student={profile} />}
    </StudentGate>
  )
}

function Reactivate({ student }: { student: StudentProfile }) {
  const location = useLocation()
  const navigate = useNavigate()
  const headingRef = useHeadingFocus()
  const online = useOnline()
  const reactivate = useReactivateStudent(student.id)
  /** Null until the teacher picks one: the type the student had is what is shown. */
  const [choice, setChoice] = useState<EnrollmentType | null>(null)
  const [error, setError] = useState<string | null>(null)

  const from = listFromState(location.state)
  const profileState: StudentNavState = from ? { from } : {}
  const profilePath = `/students/${student.id}`
  useBackTarget({ to: profilePath, label: `Ficha de ${student.name}`, state: profileState })

  const enrollmentType = choice ?? student.enrollmentType

  function onSubmit() {
    setError(null)
    reactivate.mutate(enrollmentType, {
      onSuccess: () => {
        const askForSlot = enrollmentType === 'MONTHLY' ? ' Asignale un turno fijo.' : ''
        const state: StudentNavState = {
          ...profileState,
          notice: { kind: 'success', text: `${student.name} está activo de nuevo.${askForSlot}` },
        }
        void navigate(profilePath, { replace: true, state })
      },
      onError: (failure) => setError(actionErrorText(failure)),
    })
  }

  return (
    <section className={screenStyles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Reactivar a {student.name}
      </h1>

      {student.active ? (
        <>
          {error && <ActionError text={error} />}
          <p className={screenStyles.empty}>El alumno ya está activo.</p>
          <Link className={screenStyles.secondaryButton} to={profilePath} state={profileState}>
            Volver a la ficha
          </Link>
        </>
      ) : (
        <form
          className={screenStyles.form}
          onSubmit={(event) => {
            event.preventDefault()
            onSubmit()
          }}
        >
          <p>Vuelve a estar activo desde hoy y puede entrar a la app.</p>
          <RadioCardGroup
            legend="Modalidad"
            value={enrollmentType}
            onChange={setChoice}
            options={[
              {
                value: 'MONTHLY',
                label: 'Mensual',
                description: 'La cuota corre desde hoy. Después le asignás un turno fijo.',
              },
              { value: 'DROP_IN', label: 'Clase suelta', description: 'Paga cada clase que reserva.' },
            ]}
          />

          {student.owedMonths.length > 0 && (
            <Notice
              kind="warning"
              text={`Adeuda ${formatMonthList(student.owedMonths)} de cuando era mensual. Se puede reactivar, pero hasta registrar ese pago no se le asigna turno fijo ni se le anotan clases sueltas.`}
            />
          )}

          {error && <ActionError text={error} />}

          <div className={screenStyles.actions}>
            {online ? (
              <button type="submit" className={screenStyles.button} disabled={reactivate.isPending}>
                {reactivate.isPending ? 'Reactivando…' : 'Reactivar'}
              </button>
            ) : (
              <DisabledReason
                primary
                label="Reactivar"
                reason="Sin conexión: hace falta internet para reactivar."
              />
            )}
          </div>
        </form>
      )}
    </section>
  )
}
