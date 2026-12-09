import { useState } from 'react'
import { Link, useLocation, useNavigate } from 'react-router'
import { actionErrorText, readErrorText } from '../api/actionErrors'
import { ApiError } from '../api/errors'
import {
  useChangeEnrollmentType,
  useEnrollmentChangeImpactQuery,
  useStudentQuery,
  type EnrollmentChangeImpact,
  type EnrollmentType,
  type StudentProfile,
} from '../api/students'
import { ActionError } from '../components/ActionError'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DisabledReason } from '../components/DisabledReason'
import { ExplainerCard } from '../components/ExplainerCard'
import { Notice } from '../components/Notice'
import { QueryError } from '../components/QueryError'
import { useBackTarget } from '../layout/backTarget'
import { formatLessonDate, formatSlot } from '../lib/format'
import { listFromState, type StudentNavState } from '../lib/navState'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useOnline } from '../lib/useOnline'
import { useRouteId } from '../lib/useRouteId'
import { joinSpanish, scheduledReason } from '../lib/withdrawals'
import { workshopToday } from '../lib/workshopTime'
import screenStyles from './Screen.module.css'
import { StudentGate } from './StudentGate'

type Target = {
  title: string
  /** After "Pasar a {nombre} a": "clase suelta" / "mensual". */
  inDialog: string
  /** After "{nombre} ahora es": "mensual" / "de clase suelta". */
  inNotice: string
}

const TARGETS: Record<EnrollmentType, Target> = {
  DROP_IN: { title: 'Pasar a clase suelta', inDialog: 'clase suelta', inNotice: 'de clase suelta' },
  MONTHLY: { title: 'Pasar a mensual', inDialog: 'mensual', inNotice: 'mensual' },
}

const INACTIVE_TEXT = 'El alumno está inactivo: no se le cambia la modalidad.'

function dropInClassesText(count: number): string {
  return count === 1 ? '1 clase suelta' : `${count} clases sueltas`
}

/** "17/11/2026", for the day a monthly span starts. */
function numericDate(date: string): string {
  const [year = '', month = '', day = ''] = date.split('-')
  return `${day}/${month}/${year}`
}

/** Whether the change cancels something, so the teacher confirms first. */
function needsConfirm(impact: EnrollmentChangeImpact): boolean {
  if (impact.to === 'MONTHLY') return impact.dropInBookings.length > 0
  return (
    Boolean(impact.fixedSlot) ||
    impact.makeupBookings.length > 0 ||
    Boolean(impact.openMakeupRequest) ||
    impact.pendingWithdrawalRequest
  )
}

function confirmText(impact: EnrollmentChangeImpact): string {
  const parts: string[] = []
  if (impact.to === 'MONTHLY') {
    parts.push(`se cancelan ${dropInClassesText(impact.dropInBookings.length)}`)
  } else {
    if (impact.fixedSlot) parts.push('se libera su turno fijo')
    if (impact.fixedSlot || impact.makeupBookings.length > 0) parts.push('se cancelan sus próximas clases')
    if (impact.openMakeupRequest) parts.push('se cancela su solicitud de recuperación')
    if (impact.pendingWithdrawalRequest) parts.push('se cierra su solicitud de baja')
  }
  const text = joinSpanish(parts)
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}.`
}

/** RF-05, D-26, DI-171, DI-178: the lead teacher moves a student to the other enrollment type. */
export function ChangeEnrollmentScreen() {
  const id = useRouteId()
  const student = useStudentQuery(id)
  return (
    <StudentGate
      id={id}
      query={student}
      loadingText="Cargando ficha…"
      errorTitle="No se pudo cargar la ficha."
    >
      {(profile) => <Change student={profile} />}
    </StudentGate>
  )
}

function Change({ student }: { student: StudentProfile }) {
  const location = useLocation()
  const headingRef = useHeadingFocus()
  const from = listFromState(location.state)
  const profileState: StudentNavState = from ? { from } : {}
  const profilePath = `/students/${student.id}`
  useBackTarget({ to: profilePath, label: `Ficha de ${student.name}`, state: profileState })

  // Fixed on arrival: the profile changes under the screen when the action succeeds.
  const [target] = useState<EnrollmentType>(student.enrollmentType === 'MONTHLY' ? 'DROP_IN' : 'MONTHLY')

  return (
    <section className={screenStyles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        {TARGETS[target].title}
      </h1>
      {!student.active ? (
        <Blocked text={INACTIVE_TEXT} profilePath={profilePath} profileState={profileState} />
      ) : student.withdrawalEffectiveDate ? (
        <Blocked
          text={scheduledReason(student.withdrawalEffectiveDate, 'no se le cambia la modalidad')}
          profilePath={profilePath}
          profileState={profileState}
        />
      ) : (
        <ChangeForm student={student} target={target} profileState={profileState} />
      )}
    </section>
  )
}

function Blocked({
  text,
  profilePath,
  profileState,
}: {
  text: string
  profilePath: string
  profileState: StudentNavState
}) {
  return (
    <>
      <p className={screenStyles.empty}>{text}</p>
      <Link className={screenStyles.secondaryButton} to={profilePath} state={profileState}>
        Volver a la ficha
      </Link>
    </>
  )
}

function ImpactRows({ impact }: { impact: EnrollmentChangeImpact }) {
  if (impact.to === 'MONTHLY') {
    return (
      <>
        <p>Ingreso como mensual: hoy, {numericDate(workshopToday(new Date()))}.</p>
        {impact.dropInBookings.length > 0 && (
          <section aria-labelledby="drop-ins-cancelled" className={screenStyles.listSection}>
            <h2 id="drop-ins-cancelled" className={screenStyles.sectionTitle}>
              Clases sueltas que se cancelan
            </h2>
            <ul className={screenStyles.plainList}>
              {impact.dropInBookings.map(({ lesson, prepaid }) => (
                <li key={lesson.bookingId}>
                  {formatLessonDate(lesson.lessonDate)} · {lesson.startTime} · {prepaid ? 'Pagada' : 'Sin pagar'}
                </li>
              ))}
            </ul>
          </section>
        )}
        <Notice
          kind="info"
          text="Los pagos ya registrados no cambian. Después asignale un turno fijo."
        />
      </>
    )
  }
  const rows = [
    ...(impact.fixedSlot
      ? [`Su turno fijo (${formatSlot(impact.fixedSlot)}) se libera y se cancelan sus clases de ese turno.`]
      : []),
    ...(impact.makeupBookings.length > 0
      ? [`Recuperaciones reservadas: ${impact.makeupBookings.length}. Se le devuelve el derecho.`]
      : []),
    ...(impact.openMakeupRequest
      ? [`Su solicitud de recuperación del ${formatLessonDate(impact.openMakeupRequest.lessonDate)} se cancela.`]
      : []),
    ...(impact.pendingWithdrawalRequest ? ['Su solicitud de baja se cierra: deja de ser mensual.'] : []),
  ]
  return (
    <>
      {rows.length > 0 && <ExplainerCard title="Qué cambia" items={rows} />}
      <Notice
        kind="info"
        text="Sus ausencias se conservan, pero no las puede recuperar mientras sea de clase suelta. Si debe cuotas, la deuda se mantiene."
      />
    </>
  )
}

function ChangeForm({
  student,
  target,
  profileState,
}: {
  student: StudentProfile
  target: EnrollmentType
  profileState: StudentNavState
}) {
  const navigate = useNavigate()
  const online = useOnline()
  const impact = useEnrollmentChangeImpactQuery(student.id, target)
  const change = useChangeEnrollmentType(student.id)
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const profilePath = `/students/${student.id}`
  const { title, inDialog, inNotice } = TARGETS[target]
  const conflict = impact.error instanceof ApiError && impact.error.status === 409

  function apply() {
    setError(null)
    change.mutate(target, {
      onSuccess: (result) => {
        const closed = result.closedWithdrawalRequests > 0 ? ' Cerramos su solicitud de baja.' : ''
        const state: StudentNavState = {
          ...profileState,
          notice: {
            kind: 'success',
            text: `${student.name} ahora es ${inNotice}.${closed}`,
          },
        }
        void navigate(profilePath, { replace: true, state })
      },
      onError: (failure) => {
        setConfirming(false)
        setError(actionErrorText(failure, { byCode: { withdrawal_scheduled: 'Ya tiene la baja programada.' } }))
      },
    })
  }

  function onClick() {
    if (!impact.data) return
    if (needsConfirm(impact.data)) setConfirming(true)
    else apply()
  }

  if (conflict) {
    return (
      <>
        {error && <ActionError text={error} />}
        <Blocked text={readErrorText(impact.error)} profilePath={profilePath} profileState={profileState} />
      </>
    )
  }

  return (
    <>
      {impact.isPending && <p role="status">Calculando a quién afecta…</p>}
      {impact.isError && !impact.data && (
        <QueryError
          title="No pudimos calcular a quién afecta"
          reason={readErrorText(impact.error)}
          onRetry={() => void impact.refetch()}
          retrying={impact.isFetching}
        />
      )}
      {impact.data && <ImpactRows impact={impact.data} />}

      {error && <ActionError text={error} />}

      <div className={screenStyles.actions}>
        {!online ? (
          <DisabledReason
            primary
            label={title}
            reason={`Sin conexión: hace falta internet para ${title.charAt(0).toLowerCase()}${title.slice(1)}.`}
          />
        ) : impact.data ? (
          <button type="button" className={screenStyles.button} disabled={change.isPending} onClick={onClick}>
            {change.isPending && !confirming ? 'Guardando…' : title}
          </button>
        ) : (
          <DisabledReason primary label={title} reason="Primero hay que calcular a quién afecta." />
        )}
      </div>

      {confirming && impact.data && (
        <ConfirmDialog
          title={`¿Pasar a ${student.name} a ${inDialog}?`}
          description={confirmText(impact.data)}
          confirmLabel={`Sí, pasar a ${inDialog}`}
          pendingLabel="Guardando…"
          cancelLabel="Volver"
          pending={change.isPending}
          onConfirm={apply}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  )
}
