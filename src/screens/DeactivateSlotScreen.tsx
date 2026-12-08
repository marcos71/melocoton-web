import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import { ApiError } from '../api/errors'
import {
  useDeactivateSlot,
  useSlotDeactivationImpactQuery,
  type SlotDeactivationImpact,
} from '../api/slots'
import { ActionError } from '../components/ActionError'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DisabledReason } from '../components/DisabledReason'
import { Notice } from '../components/Notice'
import { PhoneLink } from '../components/PhoneLink'
import { QueryError } from '../components/QueryError'
import { useBackTarget } from '../layout/backTarget'
import { formatLessonDate, formatSlot, formatSlotLower } from '../lib/format'
import { normalizeSlotTime } from '../lib/slotRules'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useOnline } from '../lib/useOnline'
import { useRouteId } from '../lib/useRouteId'
import screenStyles from './Screen.module.css'

const FAILED_TEXT = 'No pudimos terminar de desactivar el turno.'

function isNothing(impact: SlotDeactivationImpact): boolean {
  return (
    impact.fixedStudents.length === 0 &&
    impact.makeupBookings.length === 0 &&
    impact.openRequests.length === 0 &&
    impact.dropInBookings.length === 0
  )
}

/** The sentence of the confirmation: who loses the fixed slot, what is cancelled, what is given back. */
function confirmText(impact: SlotDeactivationImpact): string {
  const students = impact.fixedStudents.length
  const hasLessons =
    students > 0 || impact.makeupBookings.length > 0 || impact.dropInBookings.length > 0
  const returned = impact.makeupBookings.length
  const parts = [
    students > 0
      ? `${students === 1 ? '1 alumno queda' : `${students} alumnos quedan`} sin turno fijo; `
      : '',
    hasLessons ? 'se cancelan las clases de este turno que no empezaron' : 'no se cancela ninguna clase',
    returned > 0
      ? ` y se ${returned === 1 ? 'devuelve 1 recuperación' : `devuelven ${returned} recuperaciones`}`
      : '',
    '. No se puede volver a activar.',
  ]
  const text = parts.join('')
  return `${text.charAt(0).toUpperCase()}${text.slice(1)}`
}

type Phase =
  | { kind: 'review' }
  /** The impact read before the action stays here: the slot is already inactive when it is shown. */
  | { kind: 'done'; impact: SlotDeactivationImpact }
  | { kind: 'alreadyDone' }

/** RF-06, CU-03 E2, DI-65, DI-179, DI-180: deactivate a slot, with who and what it affects in view. */
export function DeactivateSlotScreen() {
  const id = useRouteId()
  const headingRef = useHeadingFocus()
  const impact = useSlotDeactivationImpactQuery(id)
  const deactivate = useDeactivateSlot(id)
  const online = useOnline()
  const [phase, setPhase] = useState<Phase>({ kind: 'review' })
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState<string | null>(null)
  useBackTarget({ to: '/slots', label: 'Turnos' })

  const missing = !Number.isInteger(id) || (impact.error instanceof ApiError && impact.error.status === 404)
  const alreadyDeactivated =
    phase.kind === 'alreadyDone' || (impact.error instanceof ApiError && impact.error.status === 409)
  const data = impact.data

  function run() {
    if (!data) return
    const read = data
    setError(null)
    deactivate.mutate(undefined, {
      onSuccess: () => {
        setConfirming(false)
        setPhase({ kind: 'done', impact: read })
      },
      onError: (failure) => {
        setConfirming(false)
        if (failure instanceof ApiError && failure.status === 409) {
          setPhase({ kind: 'alreadyDone' })
          return
        }
        setError(FAILED_TEXT)
        // The slot may be half deactivated: what is left decides what to offer.
        void impact.refetch()
      },
    })
  }

  let body
  if (phase.kind === 'done') {
    body = <Done impact={phase.impact} />
  } else if (missing) {
    body = (
      <>
        <p className={screenStyles.empty}>No encontramos este turno.</p>
        <BackToSlots />
      </>
    )
  } else if (alreadyDeactivated) {
    body = (
      <>
        {error && <ActionError text={error} />}
        <p className={screenStyles.empty}>Este turno ya está desactivado.</p>
        <BackToSlots />
      </>
    )
  } else if (impact.isError && !data) {
    body = (
      <>
        <QueryError
          title="No pudimos calcular a quién afecta"
          reason={readErrorText(impact.error)}
          onRetry={() => void impact.refetch()}
          retrying={impact.isFetching}
        />
        <BackToSlots />
      </>
    )
  } else if (!data) {
    body = <p role="status">Calculando a quién afecta…</p>
  } else {
    const incomplete = !data.slot.active
    const label = incomplete ? 'Completar la desactivación' : 'Desactivar turno'
    body = (
      <>
        <p>
          <strong>{formatSlot(normalizeSlotTime(data.slot))}</strong>
        </p>
        {incomplete ? (
          <Notice
            kind="warning"
            text="El turno ya está desactivado, pero quedó trabajo sin terminar."
          />
        ) : (
          <Notice
            kind="warning"
            text="No se puede deshacer: para dar ese horario otra vez, creás un turno nuevo."
          />
        )}
        <AffectedSections impact={data} />
        {error && <ActionError text={error} />}
        <div className={screenStyles.actions}>
          {!online ? (
            <DisabledReason
              primary
              label={label}
              reason={`Sin conexión: hace falta internet para ${incomplete ? 'completar la desactivación' : 'desactivar el turno'}.`}
            />
          ) : (
            <button
              type="button"
              className={screenStyles.button}
              disabled={deactivate.isPending}
              onClick={() => (incomplete ? run() : setConfirming(true))}
            >
              {deactivate.isPending && !confirming ? 'Desactivando…' : label}
            </button>
          )}
        </div>
        {confirming && (
          <ConfirmDialog
            title={`¿Desactivar el turno ${formatSlotLower(normalizeSlotTime(data.slot))}?`}
            description={confirmText(data)}
            confirmLabel="Sí, desactivar"
            pendingLabel="Desactivando…"
            cancelLabel="Volver"
            pending={deactivate.isPending}
            onConfirm={run}
            onCancel={() => setConfirming(false)}
          />
        )}
      </>
    )
  }

  return (
    <section className={screenStyles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Desactivar turno
      </h1>
      {body}
    </section>
  )
}

function BackToSlots() {
  return (
    <Link className={screenStyles.secondaryButton} to="/slots">
      Volver a Turnos
    </Link>
  )
}

function DropInCallList({ impact }: { impact: SlotDeactivationImpact }) {
  if (impact.dropInBookings.length === 0) return null
  return (
    <section aria-labelledby="drop-ins-title" className={screenStyles.listSection}>
      <h3 id="drop-ins-title" className={screenStyles.subTitle}>
        Avisales vos a estos alumnos
      </h3>
      <ul className={screenStyles.plainList}>
        {impact.dropInBookings.map(({ lessonDate, student }) => (
          <li key={`${student.id}-${lessonDate}`}>
            {student.name} · {formatLessonDate(lessonDate)} · <PhoneLink name={student.name} phone={student.phone} />
          </li>
        ))}
      </ul>
      <p>La app no les escribe. Su pago no se modifica.</p>
    </section>
  )
}

function DatedList({
  title,
  items,
}: {
  title: string
  items: SlotDeactivationImpact['makeupBookings']
}) {
  if (items.length === 0) return null
  return (
    <section aria-label={title} className={screenStyles.listSection}>
      <h2 className={screenStyles.sectionTitle}>{title}</h2>
      <ul className={screenStyles.plainList}>
        {items.map(({ lessonDate, student }) => (
          <li key={`${student.id}-${lessonDate}`}>
            {student.name} · {formatLessonDate(lessonDate)}
          </li>
        ))}
      </ul>
    </section>
  )
}

function AffectedSections({ impact }: { impact: SlotDeactivationImpact }) {
  if (isNothing(impact)) {
    return (
      <p className={screenStyles.empty}>
        Nadie queda afectado: no tiene alumnos fijos, reservas ni solicitudes.
      </p>
    )
  }
  return (
    <>
      {impact.fixedStudents.length > 0 && (
        <section aria-label="Alumnos fijos que quedan sin turno" className={screenStyles.listSection}>
          <h2 className={screenStyles.sectionTitle}>
            Alumnos fijos que quedan sin turno ({impact.fixedStudents.length})
          </h2>
          <ul className={screenStyles.plainList}>
            {impact.fixedStudents.map((student) => (
              <li key={student.id}>
                {student.name} · <PhoneLink name={student.name} phone={student.phone} />
              </li>
            ))}
          </ul>
          <p>
            Se cancelan sus clases de este turno que todavía no empezaron. Siguen siendo mensuales: asignales
            otro turno desde su ficha.
          </p>
        </section>
      )}
      <DatedList title="Recuperaciones que se cancelan (se devuelve el derecho)" items={impact.makeupBookings} />
      <DatedList title="Solicitudes de recuperación que se cancelan" items={impact.openRequests} />
      {impact.dropInBookings.length > 0 && (
        <section aria-label="Clases sueltas que se cancelan" className={screenStyles.listSection}>
          <h2 className={screenStyles.sectionTitle}>Clases sueltas que se cancelan</h2>
          <DropInCallList impact={impact} />
        </section>
      )}
    </>
  )
}

function Done({ impact }: { impact: SlotDeactivationImpact }) {
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus()
  }, [])
  return (
    <>
      <h2 ref={headingRef} tabIndex={-1} className={screenStyles.sectionTitle}>
        Listo: Desactivamos el turno {formatSlotLower(normalizeSlotTime(impact.slot))}.
      </h2>
      {impact.fixedStudents.length > 0 && (
        <section aria-labelledby="reassign-title" className={screenStyles.listSection}>
          <h3 id="reassign-title" className={screenStyles.subTitle}>
            Asignales otro turno
          </h3>
          <ul className={screenStyles.plainList}>
            {impact.fixedStudents.map((student) => (
              <li key={student.id} className={screenStyles.listSection}>
                <span>{student.name}</span>
                <Link
                  className={screenStyles.secondaryButton}
                  to={`/students/${student.id}/fixed-slot`}
                  aria-label={`Asignar turno a ${student.name}`}
                >
                  Asignar turno
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
      <DropInCallList impact={impact} />
      <BackToSlots />
    </>
  )
}
