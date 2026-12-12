import { useId, type FormEventHandler } from 'react'
import type { FieldErrors, UseFormRegisterReturn } from 'react-hook-form'
import { readErrorText } from '../api/actionErrors'
import type { ClosureDropIn, LessonClosureImpact } from '../api/lessonClosure'
import type { Lesson } from '../api/lessons'
import type { SlotItem } from '../api/slots'
import { ActionError } from '../components/ActionError'
import { DisabledReason } from '../components/DisabledReason'
import { LessonCalendar } from '../components/LessonCalendar'
import { PhoneLink } from '../components/PhoneLink'
import { QueryError } from '../components/QueryError'
import { SelectField } from '../components/SelectField'
import { TextAreaField } from '../components/TextAreaField'
import { formatLongDateCapitalized, formatSlot } from '../lib/format'
import { CLOSURE_REASON_MAX, type ClosureReasonValues } from '../lib/lessonClosure'
import { normalizeSlotTime, normalizeTime } from '../lib/slotRules'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import styles from './CloseLesson.module.css'
import screenStyles from './Screen.module.css'

const SKELETON_ROWS = [0, 1, 2]

export type PickError = { text: string; footer: string }

type Read<T> = {
  data: T | undefined
  isPending: boolean
  isError: boolean
  isFetching: boolean
  error: unknown
  refetch: () => unknown
}

/** "Jueves 19 de noviembre · 18:00 a 20:00". */
function lessonHeading(lesson: Pick<Lesson, 'lessonDate' | 'startTime' | 'endTime'>): string {
  return `${formatLongDateCapitalized(lesson.lessonDate)} · ${normalizeTime(lesson.startTime)} a ${normalizeTime(lesson.endTime)}`
}

type PickStepProps = {
  slots: SlotItem[]
  slotId: number | null
  onSlotChange: (slotId: number | null) => void
  lessons: Read<Lesson[]>
  today: string
  now: Date
  /** The day chosen in the calendar, when it can still be closed. */
  date: string | null
  onSelectDate: (date: string) => void
  reason: UseFormRegisterReturn
  reasonLength: number
  errors: FieldErrors<ClosureReasonValues>
  pickError: PickError | null
  online: boolean
  onSubmit: FormEventHandler<HTMLFormElement>
}

/** 9a, CU-19 step 1: the slot, the day on the calendar and the reason the students will read. */
export function PickStep(props: PickStepProps) {
  const { slots, slotId, onSlotChange, lessons, reason, reasonLength, errors, pickError, online } = props
  return (
    <form className={screenStyles.form} noValidate onSubmit={props.onSubmit}>
      <p>Solo clases que todavía no empezaron.</p>
      <SelectField
        label="Turno"
        value={slotId ?? ''}
        onChange={(event) => onSlotChange(event.target.value === '' ? null : Number(event.target.value))}
      >
        <option value="">Elegí un turno</option>
        {slots.map((slot) => (
          <option key={slot.id} value={slot.id}>
            {formatSlot(normalizeSlotTime(slot))}
          </option>
        ))}
      </SelectField>

      {slotId !== null && (
        <section className={styles.calendarSection}>
          {lessons.isPending && (
            <div>
              <p role="status">Cargando las clases…</p>
              <div className={styles.skeletons} aria-hidden="true">
                {SKELETON_ROWS.map((row) => (
                  <div key={row} className={styles.skeleton} />
                ))}
              </div>
            </div>
          )}
          {lessons.isError && lessons.data === undefined && (
            <QueryError
              title="No pudimos cargar las clases"
              reason={readErrorText(lessons.error)}
              onRetry={() => void lessons.refetch()}
              retrying={lessons.isFetching}
            />
          )}
          {lessons.data && (
            <LessonCalendar
              lessons={lessons.data}
              today={props.today}
              now={props.now}
              selected={props.date}
              onSelect={props.onSelectDate}
            />
          )}
        </section>
      )}

      <TextAreaField
        label="Motivo (lo ven los alumnos)"
        hint="Texto libre. Aparece en el calendario de cada alumno afectado."
        error={errors.reason?.message}
        {...reason}
      />
      <p className={styles.counter}>
        {reasonLength} de {CLOSURE_REASON_MAX}
      </p>

      {pickError && <ActionError text={pickError.text} footer={pickError.footer} />}
      <div className={screenStyles.actions}>
        {props.date === null ? (
          <DisabledReason primary label="Ver qué se afecta" reason="Elegí una clase en el calendario." />
        ) : !online ? (
          <DisabledReason
            primary
            label="Ver qué se afecta"
            reason="Sin conexión: hace falta internet para ver qué se afecta."
          />
        ) : (
          <button type="submit" className={screenStyles.button}>
            Ver qué se afecta
          </button>
        )}
      </div>
    </form>
  )
}

/** The students to warn: the app does not write to them (DI-200). */
export function DropInCard({ dropIns }: { dropIns: ClosureDropIn[] }) {
  const titleId = useId()
  if (dropIns.length === 0) return null
  return (
    <section aria-labelledby={titleId} className={styles.card}>
      <h3 id={titleId} className={screenStyles.subTitle}>
        Avisales vos a estos alumnos
      </h3>
      <ul className={screenStyles.plainList}>
        {dropIns.map((student) => (
          <li key={student.studentId}>
            {student.name} · <PhoneLink name={student.name} phone={student.phone} />
          </li>
        ))}
      </ul>
      <p className={styles.noMargin}>La app no les escribe. Su pago no se modifica.</p>
    </section>
  )
}

function monthlyNote(fixedBookings: number): string {
  return fixedBookings === 1
    ? 'El alumno mensual recibe una recuperación excepcional.'
    : `Los ${fixedBookings} alumnos mensuales reciben una recuperación excepcional.`
}

function Counts({ impact }: { impact: LessonClosureImpact }) {
  const rows = [
    { label: 'Reservas fijas que se cancelan', count: impact.fixedBookings },
    { label: 'Recuperaciones aprobadas que se devuelven', count: impact.makeupBookings },
    { label: 'Solicitudes con ese destino que se cancelan', count: impact.openRequests },
    { label: 'Clases sueltas que se anulan', count: impact.dropIns.length },
  ].filter((row) => row.count > 0)
  if (rows.length === 0) {
    return (
      <div className={styles.card}>
        <p className={styles.strong}>Nadie queda afectado</p>
        <p className={styles.noMargin}>No hay reservas ni solicitudes para esa clase.</p>
      </div>
    )
  }
  return (
    <>
      <dl className={styles.counts}>
        {rows.map(({ label, count }) => (
          <div key={label} className={styles.countRow}>
            <dt>{label}</dt>
            <dd>{count}</dd>
          </div>
        ))}
      </dl>
      {impact.fixedBookings > 0 && <p>{monthlyNote(impact.fixedBookings)}</p>}
      <DropInCard dropIns={impact.dropIns} />
    </>
  )
}

type ImpactStepProps = {
  lesson: Lesson
  reason: string
  impact: Read<LessonClosureImpact>
  online: boolean
  closeError: string | null
  onBack: () => void
  onClose: () => void
}

/** 9b, 9f and 9g, CU-19 step 2: what closing the lesson does, before anything is changed. */
export function ImpactStep({ lesson, reason, impact, online, closeError, onBack, onClose }: ImpactStepProps) {
  const headingRef = useHeadingFocus()
  const data = impact.data
  const failed = impact.isError && data === undefined
  return (
    <>
      <h2 ref={headingRef} tabIndex={-1} className={screenStyles.sectionTitle}>
        {lessonHeading(data ?? lesson)}
      </h2>
      <p className={styles.reasonText}>Motivo que verán los alumnos: {reason}</p>

      {impact.isPending && (
        <div>
          <p role="status">Calculando a quién afecta…</p>
          <div className={styles.skeletons} aria-hidden="true">
            {SKELETON_ROWS.map((row) => (
              <div key={row} className={styles.skeleton} />
            ))}
          </div>
        </div>
      )}
      {failed && (
        <QueryError
          title="No pudimos calcular a quién afecta"
          reason={readErrorText(impact.error)}
          onRetry={() => void impact.refetch()}
          retrying={impact.isFetching}
        />
      )}
      {data && <Counts impact={data} />}

      {closeError && <ActionError text={closeError} />}
      <div className={styles.buttonRow}>
        <button type="button" className={screenStyles.secondaryButton} onClick={onBack}>
          Volver
        </button>
        {data === undefined ? (
          <DisabledReason
            primary
            label="Cerrar la clase"
            reason={failed ? 'No se pudo calcular a quién afecta.' : 'Esperá a que termine el cálculo.'}
          />
        ) : !online ? (
          <DisabledReason
            primary
            label="Cerrar la clase"
            reason="Sin conexión: hace falta internet para cerrar la clase."
          />
        ) : (
          <button type="button" className={screenStyles.button} onClick={onClose}>
            Cerrar la clase
          </button>
        )}
      </div>
    </>
  )
}

type DoneStepProps = { date: string; startTime: string; fixedBookings: number; dropIns: ClosureDropIn[] }

/** 9d, CU-19: the lesson is closed. The exit is the top bar (DI-232). */
export function DoneStep({ date, startTime, fixedBookings, dropIns }: DoneStepProps) {
  const headingRef = useHeadingFocus()
  return (
    <>
      <h2 ref={headingRef} tabIndex={-1} className={screenStyles.sectionTitle}>
        Listo: Clase cerrada
      </h2>
      <p>
        {formatLongDateCapitalized(date)}, {normalizeTime(startTime)}.
        {fixedBookings > 0 && ' Los alumnos mensuales lo ven en su Calendario, con tu motivo.'}
      </p>
      <DropInCard dropIns={dropIns} />
    </>
  )
}
