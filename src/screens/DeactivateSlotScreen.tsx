import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router'
import { actionErrorText, readErrorText } from '../api/actionErrors'
import { ApiError, neverArrived } from '../api/errors'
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
import { formatDate, formatLessonDate, formatSlot, formatSlotLower } from '../lib/format'
import { confirmText, isNothing, names, requestsText, splitFixed } from '../lib/slotDeactivation'
import { normalizeSlotTime } from '../lib/slotRules'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useOnline } from '../lib/useOnline'
import { useRouteId } from '../lib/useRouteId'
import screenStyles from './Screen.module.css'

const FAILED_TEXT = 'No pudimos terminar de desactivar el turno.'

function isClientError(error: unknown): boolean {
  return error instanceof ApiError && error.status >= 400 && error.status < 500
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
        // A call that never arrived or was rejected (4xx) changed nothing: no half-done deactivation.
        if (neverArrived(failure) || isClientError(failure)) {
          setError(actionErrorText(failure))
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
  const { staying, leaving, withRequest } = splitFixed(impact)
  return (
    <>
      {staying.length > 0 && (
        <section aria-label="Alumnos fijos que quedan sin turno" className={screenStyles.listSection}>
          <h2 className={screenStyles.sectionTitle}>Alumnos fijos que quedan sin turno ({staying.length})</h2>
          <ul className={screenStyles.plainList}>
            {staying.map((student) => (
              <li key={student.id}>
                {student.name} · <PhoneLink name={student.name} phone={student.phone} />
              </li>
            ))}
          </ul>
          <p>
            Se cancelan sus clases de este turno que todavía no empezaron. Siguen siendo mensuales: asignales
            otro turno desde su ficha.
          </p>
          {withRequest.length > 0 && (
            <p>
              {requestsText(
                withRequest,
                `La solicitud de baja de ${names(withRequest)} se cierra: sin turno fijo no la puede pedir.`,
                `Las solicitudes de baja de ${names(withRequest)} se cierran: sin turno fijo no las pueden pedir.`,
              )}
            </p>
          )}
        </section>
      )}
      {leaving.length > 0 && (
        <section aria-label="Alumnos con baja programada que quedan inactivos" className={screenStyles.listSection}>
          <h2 className={screenStyles.sectionTitle}>
            Alumnos con baja programada que quedan inactivos ({leaving.length})
          </h2>
          <ul className={screenStyles.plainList}>
            {leaving.map((student) => (
              <li key={student.id}>
                {student.name} · baja programada para el {formatDate(student.withdrawalEffectiveDate)} ·{' '}
                <PhoneLink name={student.name} phone={student.phone} />
              </li>
            ))}
          </ul>
          <p>
            Se les aplica la baja ahora, sin esperar a esa fecha: se cancelan todas sus clases que todavía no
            empezaron, también las de otros turnos, y su solicitud de recuperación abierta.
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
  const { staying, leaving, withRequest } = splitFixed(impact)
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    headingRef.current?.focus()
  }, [])
  return (
    <>
      <h2 ref={headingRef} tabIndex={-1} className={screenStyles.sectionTitle}>
        Listo: Desactivamos el turno {formatSlotLower(normalizeSlotTime(impact.slot))}.
      </h2>
      {leaving.length > 0 && <p>Se les aplicó la baja a {names(leaving)}.</p>}
      {withRequest.length > 0 && (
        <p>
          {requestsText(
            withRequest,
            `Cerramos la solicitud de baja de ${names(withRequest)}.`,
            `Cerramos las solicitudes de baja de ${names(withRequest)}.`,
          )}
        </p>
      )}
      {staying.length > 0 && (
        <section aria-labelledby="reassign-title" className={screenStyles.listSection}>
          <h3 id="reassign-title" className={screenStyles.subTitle}>
            Asignales otro turno
          </h3>
          <ul className={screenStyles.plainList}>
            {staying.map((student) => (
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
