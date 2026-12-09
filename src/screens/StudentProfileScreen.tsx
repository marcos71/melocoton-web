import { useCallback, useRef, useState } from 'react'
import { Link, useLocation } from 'react-router'
import { actionErrorText } from '../api/actionErrors'
import { useCancelDropInBooking } from '../api/bookings'
import { useActiveSlotsQuery } from '../api/slots'
import { useStudentQuery, type StudentProfile, type UpcomingLesson } from '../api/students'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DisabledReason } from '../components/DisabledReason'
import { Notice } from '../components/Notice'
import { PhoneLink } from '../components/PhoneLink'
import { StatusBadge } from '../components/StatusBadge'
import { useBackTarget } from '../layout/backTarget'
import {
  bookingTypeLabel,
  enrollmentLabel,
  formatDate,
  formatLessonDate,
  formatLongDate,
  formatSlot,
} from '../lib/format'
import { closedSpanDebt, formatMonthList, standingLabel } from '../lib/payments'
import { listFromState, noticeFromState, type NoticeData, type StudentNavState } from '../lib/navState'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useNow } from '../lib/useNow'
import { useRouteId } from '../lib/useRouteId'
import { useWideScreen } from '../lib/useWideScreen'
import { lessonStarted } from '../lib/workshopTime'
import { scheduledReason } from '../lib/withdrawals'
import screenStyles from './Screen.module.css'
import { ScheduledWithdrawalBlock } from './ScheduledWithdrawalBlock'
import styles from './StudentProfileScreen.module.css'
import { StudentGate } from './StudentGate'

const INACTIVE_REASON = 'El alumno está inactivo: no se le asignan turnos ni clases.'
const VISIBLE_LESSONS = 6

const CANCEL_ERRORS: Record<string, string> = {
  lesson_already_started: 'La clase ya empezó, así que no se puede cancelar.',
  status_conflict: 'La clase ya no está prevista, así que no se puede cancelar.',
  not_found: 'No encontramos esa clase. Actualizamos la lista.',
}

/** DI-46, CU-04: the student's data and upcoming classes, and the actions of the iteration. */
export function StudentProfileScreen() {
  const id = useRouteId()
  const student = useStudentQuery(id)
  return (
    <StudentGate
      id={id}
      query={student}
      loadingText="Cargando ficha…"
      errorTitle="No se pudo cargar la ficha."
    >
      {(profile) => <Profile student={profile} />}
    </StudentGate>
  )
}

function emptyLessonsText(student: StudentProfile): string {
  if (!student.active) return 'No tiene clases próximas.'
  if (student.enrollmentType === 'DROP_IN') return 'No tiene clases sueltas anotadas.'
  return student.fixedSlot
    ? 'No tiene clases próximas.'
    : 'No tiene clases próximas. Asignale un turno fijo para generarlas.'
}

type FixedSlotBlock =
  | { kind: 'inactive' }
  | { kind: 'scheduled'; date: string }
  | { kind: 'debt' }
  | { kind: 'noSlots' }
  | { kind: 'available' }

/** What the fixed-slot action shows. Order: inactive, scheduled withdrawal (DI-187), debt (DI-175), no slots. */
function fixedSlotBlock({
  active,
  scheduledDate,
  debt,
  noSlotsInWorkshop,
}: {
  active: boolean
  scheduledDate: string | null
  debt: string[]
  noSlotsInWorkshop: boolean
}): FixedSlotBlock {
  if (!active) return { kind: 'inactive' }
  if (scheduledDate) return { kind: 'scheduled', date: scheduledDate }
  if (debt.length > 0) return { kind: 'debt' }
  if (noSlotsInWorkshop) return { kind: 'noSlots' }
  return { kind: 'available' }
}

/** The "change" (has a fixed slot) or "assign" action, or the reason it is not offered. */
function FixedSlotAction({
  assigning,
  block,
  debt,
  studentId,
  childState,
}: {
  assigning: boolean
  block: FixedSlotBlock
  debt: string[]
  studentId: number
  childState: StudentNavState
}) {
  const label = assigning ? 'Asignar turno fijo' : 'Cambiar turno fijo'
  switch (block.kind) {
    case 'inactive':
      return <DisabledReason primary={assigning} label={label} reason={INACTIVE_REASON} />
    case 'scheduled':
      return (
        <DisabledReason
          primary={assigning}
          label={label}
          reason={scheduledReason(
            block.date,
            assigning ? 'no se le asigna turno fijo' : 'no se le cambia el turno fijo',
          )}
        />
      )
    case 'debt':
      return (
        <DebtBlocked
          primary={assigning}
          label={label}
          months={debt}
          doing="asignarle turno fijo"
          studentId={studentId}
        />
      )
    case 'noSlots':
      return (
        <DisabledReason primary label={label} reason="Todavía no hay turnos. Crealos en Turnos.">
          <Link className={screenStyles.secondaryButton} to="/slots">
            Ir a Turnos
          </Link>
        </DisabledReason>
      )
    case 'available':
      return (
        <Link
          className={assigning ? screenStyles.button : screenStyles.secondaryButton}
          to={`/students/${studentId}/fixed-slot`}
          state={childState}
        >
          {label}
        </Link>
      )
  }
}

/** DI-175: an action blocked by debt from a closed monthly span, with the way to pay it. */
function DebtBlocked({
  label,
  primary,
  months,
  doing,
  studentId,
}: {
  label: string
  primary?: boolean
  months: string[]
  doing: string
  studentId: number
}) {
  return (
    <DisabledReason
      primary={primary}
      label={label}
      reason={`Adeuda ${formatMonthList(months)} de cuando era mensual: registrá ese pago para ${doing}.`}
    >
      <Link
        className={screenStyles.secondaryButton}
        to={`/payments/new?student=${studentId}`}
        state={{ from: `/students/${studentId}` }}
      >
        Registrar pago
      </Link>
    </DisabledReason>
  )
}

function Profile({ student }: { student: StudentProfile }) {
  const location = useLocation()
  const focusOnEntering = useHeadingFocus()
  const headingRef = useRef<HTMLHeadingElement | null>(null)
  const setHeadingRef = useCallback(
    (element: HTMLHeadingElement | null) => {
      headingRef.current = element
      focusOnEntering(element)
    },
    [focusOnEntering],
  )
  const upcomingRef = useRef<HTMLHeadingElement>(null)
  const now = useNow()
  const wide = useWideScreen()
  const monthly = student.enrollmentType === 'MONTHLY'
  const dropIn = !monthly

  const [notice, setNotice] = useState<NoticeData | null>(() => noticeFromState(location.state))
  const [expanded, setExpanded] = useState(false)
  const [target, setTarget] = useState<UpcomingLesson | null>(null)
  const [cancelError, setCancelError] = useState<string | null>(null)
  const [scheduledError, setScheduledError] = useState<string | null>(null)
  const cancel = useCancelDropInBooking(student.id)
  const slots = useActiveSlotsQuery({ enabled: monthly && student.active && !student.fixedSlot })

  const listUrl = listFromState(location.state)
  useBackTarget({ to: listUrl ?? '/students', label: 'Alumnos' })
  const childState: StudentNavState = listUrl ? { from: listUrl } : {}
  const lessons = student.upcomingLessons
  const shown = wide || expanded ? lessons : lessons.slice(0, VISIBLE_LESSONS)
  const noSlotsInWorkshop = slots.isSuccess && slots.data.length === 0
  const debt = closedSpanDebt(student)
  /** DI-187: the date of the scheduled withdrawal; it comes before the debt, as the API checks it first. */
  const scheduledDate = student.active ? (student.withdrawalEffectiveDate ?? null) : null

  function confirmCancel() {
    if (!target) return
    const lesson = target
    setCancelError(null)
    cancel.mutate(lesson.bookingId, {
      onSuccess: () => {
        setTarget(null)
        setNotice({ kind: 'success', text: `Cancelamos la clase del ${formatLessonDate(lesson.lessonDate)}.` })
        upcomingRef.current?.focus()
      },
      onError: (error) => {
        setTarget(null)
        setCancelError(actionErrorText(error, { byCode: CANCEL_ERRORS }))
      },
    })
  }

  return (
    <section className={styles.page}>
      <div className={styles.titleBlock}>
        <h1 ref={setHeadingRef} tabIndex={-1} className={screenStyles.title}>
          {student.name}
        </h1>
        <div className={styles.badges}>
          <StatusBadge variant={student.active ? 'outline' : 'filled'}>
            {student.active ? 'Activo' : 'Inactivo'}
          </StatusBadge>
          {scheduledDate && <StatusBadge>Baja programada</StatusBadge>}
        </div>
      </div>

      {scheduledDate && (
        <ScheduledWithdrawalBlock
          studentId={student.id}
          studentName={student.name}
          effectiveDate={scheduledDate}
          onCancelled={(text) => {
            setScheduledError(null)
            setNotice({ kind: 'success', text })
            headingRef.current?.focus()
          }}
          onFailed={(text) => {
            setNotice(null)
            setScheduledError(text)
          }}
        />
      )}
      {scheduledError && <Notice kind="error" text={scheduledError} onClose={() => setScheduledError(null)} />}

      {!student.active && (
        <div className={styles.section}>
          <p className={styles.plain}>Está inactivo: no inicia sesión ni se le asignan clases.</p>
          <Link
            className={`${screenStyles.button} ${styles.fullWidth}`}
            to={`/students/${student.id}/reactivate`}
            state={childState}
          >
            Reactivar
          </Link>
        </div>
      )}

      {notice && <Notice {...notice} onClose={() => setNotice(null)} />}

      <div className={styles.columns}>
        <div className={styles.column}>
          <section className={styles.section} aria-labelledby="student-data">
            <h2 id="student-data" className={styles.sectionTitle}>
              Datos
            </h2>
            <dl className={styles.data}>
              <dt>Modalidad</dt>
              <dd>{enrollmentLabel(student.enrollmentType)}</dd>
              {monthly && student.monthlyStartDate && (
                <>
                  <dt>Ingreso</dt>
                  <dd>{formatDate(student.monthlyStartDate)}</dd>
                </>
              )}
              <dt>Teléfono</dt>
              <dd>
                <PhoneLink name={student.name} phone={student.phone} />
              </dd>
              <dt>Email</dt>
              <dd>{student.email}</dd>
            </dl>
            <Link className={screenStyles.secondaryButton} to={`/students/${student.id}/edit`} state={childState}>
              Editar datos
            </Link>
            <Link className={screenStyles.secondaryButton} to={`/pieces?student=${student.id}`}>
              Ver sus piezas
            </Link>
          </section>

          <section className={styles.section} aria-labelledby="student-payments">
            <h2 id="student-payments" className={styles.sectionTitle}>
              Pagos
            </h2>
            {student.paymentStanding ? (
              <div className={styles.paymentLine}>
                <StatusBadge variant={student.paymentStanding === 'IN_ARREARS' ? 'filled' : 'outline'}>
                  {standingLabel(student.paymentStanding)}
                </StatusBadge>
                {student.paymentStanding === 'IN_ARREARS' && (
                  <span>{formatMonthList(student.owedMonths)}</span>
                )}
              </div>
            ) : (
              <p className={styles.plain}>
                {student.active
                  ? 'Cada clase suelta figura con o sin pago previo.'
                  : 'No tiene Al día / Adeuda: nunca fue mensual.'}
              </p>
            )}
            <div className={styles.buttonRow}>
              {student.active ? (
                <Link
                  className={screenStyles.secondaryButton}
                  to={`/payments/new?student=${student.id}`}
                  state={{ from: `/students/${student.id}` }}
                >
                  Registrar pago
                </Link>
              ) : (
                <DisabledReason label="Registrar pago" reason="El alumno está inactivo: no se le registran pagos." />
              )}
              <Link
                className={screenStyles.secondaryButton}
                to={`/payments/students/${student.id}`}
                state={{ from: `/students/${student.id}` }}
              >
                Ver sus pagos
              </Link>
            </div>
          </section>

          {monthly && (
            <section className={styles.section} aria-labelledby="student-fixed-slot">
              <h2 id="student-fixed-slot" className={styles.sectionTitle}>
                Turno fijo
              </h2>
              {student.fixedSlot ? (
                <>
                  <p className={styles.plain}>{formatSlot(student.fixedSlot)}</p>
                  <FixedSlotAction
                    assigning={false}
                    block={fixedSlotBlock({ active: student.active, scheduledDate, debt, noSlotsInWorkshop: false })}
                    debt={debt}
                    studentId={student.id}
                    childState={childState}
                  />
                </>
              ) : (
                <>
                  <p className={styles.plain}>
                    <strong>Todavía no tiene turno fijo.</strong>
                  </p>
                  <FixedSlotAction
                    assigning
                    block={fixedSlotBlock({ active: student.active, scheduledDate, debt, noSlotsInWorkshop })}
                    debt={debt}
                    studentId={student.id}
                    childState={childState}
                  />
                </>
              )}
            </section>
          )}
        </div>

        <section className={styles.section} aria-labelledby="student-lessons">
          {cancelError && <Notice kind="error" text={cancelError} />}
          <h2
            id="student-lessons"
            ref={upcomingRef}
            tabIndex={-1}
            className={styles.sectionTitle}
          >
            Próximas clases
          </h2>

          {monthly && (
            <div className={styles.buttonRow}>
              <Link
                className={screenStyles.secondaryButton}
                to={`/students/${student.id}/calendar`}
                state={childState}
              >
                Ver calendario
              </Link>
              {student.active ? (
                <Link
                  className={screenStyles.secondaryButton}
                  to={`/students/${student.id}/makeup`}
                  state={childState}
                >
                  Pedir recuperación
                </Link>
              ) : (
                <DisabledReason label="Pedir recuperación" reason={INACTIVE_REASON} />
              )}
            </div>
          )}

          {dropIn && student.active && debt.length > 0 && (
            <DebtBlocked
              primary
              label="Anotar clase suelta"
              months={debt}
              doing="anotarle clases sueltas"
              studentId={student.id}
            />
          )}
          {dropIn &&
            debt.length === 0 &&
            (student.active ? (
              <Link
                className={screenStyles.button}
                to={`/students/${student.id}/drop-in/new`}
                state={childState}
              >
                Anotar clase suelta
              </Link>
            ) : (
              <DisabledReason primary label="Anotar clase suelta" reason={INACTIVE_REASON} />
            ))}

          {lessons.length === 0 && <p className={screenStyles.empty}>{emptyLessonsText(student)}</p>}

          {lessons.length > 0 && (
            <ul className={styles.lessons}>
              {shown.map((lesson) => {
                const started = lessonStarted(lesson.lessonDate, lesson.startTime, now)
                const cancellable = lesson.type === 'DROP_IN' && student.active
                return (
                  <li key={lesson.bookingId} className={styles.lesson}>
                    <div className={styles.lessonMain}>
                      <span className={styles.lessonDate}>
                        {formatLessonDate(lesson.lessonDate)} · {lesson.startTime} a {lesson.endTime}
                      </span>
                      <StatusBadge>{bookingTypeLabel(lesson.type)}</StatusBadge>
                    </div>
                    {cancellable && !started && (
                      <button
                        type="button"
                        className={screenStyles.secondaryButton}
                        aria-label={`Cancelar la clase suelta del ${formatLongDate(lesson.lessonDate)}, ${lesson.startTime}`}
                        onClick={() => {
                          setCancelError(null)
                          setTarget(lesson)
                        }}
                      >
                        Cancelar
                      </button>
                    )}
                    {cancellable && started && (
                      <p className={styles.started}>Ya empezó: no se puede cancelar.</p>
                    )}
                  </li>
                )
              })}
            </ul>
          )}

          {!wide && lessons.length > VISIBLE_LESSONS && (
            <button
              type="button"
              className={screenStyles.secondaryButton}
              aria-expanded={expanded}
              onClick={() => setExpanded((value) => !value)}
            >
              {expanded ? 'Ver menos clases' : `Ver las ${lessons.length} clases`}
            </button>
          )}
        </section>
      </div>

      {student.active && (
        <section className={styles.section} aria-labelledby="student-account">
          <h2 id="student-account" className={styles.sectionTitle}>
            Cuenta
          </h2>
          {scheduledDate ? (
            <>
              <DisabledReason
                label="Pasar a clase suelta"
                reason={scheduledReason(scheduledDate, 'no se le cambia la modalidad')}
              />
              <DisabledReason
                label="Dar de baja"
                reason={`Ya tiene la baja programada para el ${formatDate(scheduledDate)}.`}
              />
            </>
          ) : (
            <>
              <Link
                className={`${screenStyles.secondaryButton} ${styles.fullWidth}`}
                to={`/students/${student.id}/enrollment`}
                state={childState}
              >
                {monthly ? 'Pasar a clase suelta' : 'Pasar a mensual'}
              </Link>
              <Link
                className={`${screenStyles.secondaryButton} ${styles.fullWidth}`}
                to={`/students/${student.id}/withdraw`}
                state={childState}
              >
                Dar de baja
              </Link>
            </>
          )}
        </section>
      )}

      {target && (
        <ConfirmDialog
          title={`¿Cancelar la clase suelta del ${formatLongDate(target.lessonDate)}, ${target.startTime}?`}
          description="Se libera el lugar. No genera recuperación y, si la pagó, el pago no cambia."
          confirmLabel="Cancelar clase"
          pendingLabel="Cancelando…"
          cancelLabel="Volver"
          pending={cancel.isPending}
          onConfirm={confirmCancel}
          onCancel={() => setTarget(null)}
        />
      )}
    </section>
  )
}
