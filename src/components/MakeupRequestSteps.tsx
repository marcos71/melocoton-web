import { Link } from 'react-router'
import type { MakeupCandidate, MakeupTarget } from '../api/makeups'
import { formatLessonDate, formatLongDate, MONTHS } from '../lib/format'
import {
  candidateUnavailableReason,
  entitlementLabel,
  spotsText,
  type RequestBlock,
  type Voice,
} from '../lib/makeups'
import styles from '../screens/Screen.module.css'
import { DisabledReason } from './DisabledReason'
import flow from './MakeupRequestFlow.module.css'
import { targetKey } from './makeupTargetKey'
import { Notice } from './Notice'
import { RadioCardGroup } from './RadioCardGroup'

/** The three views of the request flow (CU-07, wireframe 4); `MakeupRequestFlow` owns the state. */

/** "29/01/2027" from "2027-01-29". */
function dayMonthYear(date: string): string {
  const [year = '', month = '', day = ''] = date.split('-')
  return `${day}/${month}/${year}`
}


type AbsenceStepProps = {
  candidates: MakeupCandidate[]
  chosen: MakeupCandidate | null
  onChoose: (bookingId: number) => void
  onContinue: () => void
  today: string
  voice: Voice
  /** Why the flow cannot go on at all (arrears, open request), with the way out. */
  block: RequestBlock | null
  calendarPath: string
}

export function AbsenceStep({
  candidates,
  chosen,
  onChoose,
  onContinue,
  today,
  voice,
  block,
  calendarPath,
}: AbsenceStepProps) {
  if (candidates.length === 0) {
    return (
      <>
        <p className={styles.empty}>
          {voice === 'student' ? 'No tenés ausencias para recuperar.' : 'No hay ausencias para recuperar.'}
        </p>
        <Link className={styles.secondaryButton} to={calendarPath}>
          Volver al calendario
        </Link>
      </>
    )
  }
  const options = candidates.map((candidate) => ({
    value: String(candidate.bookingId),
    label: `${formatLessonDate(candidate.lessonDate)} · ${candidate.startTime}`,
    subtitle: `Hasta el ${dayMonthYear(candidate.requestDeadline)}`,
    ...optionReason(candidate, today, voice),
  }))
  return (
    <div className={flow.step}>
      {block && <Notice kind="warning" text={block.reason} link={block.link ?? undefined} />}
      <RadioCardGroup
        legend="Elegí la ausencia"
        options={options}
        value={chosen ? String(chosen.bookingId) : null}
        onChange={(value) => onChoose(Number(value))}
      />
      {chosen?.entitlementMonth && (
        <p className={flow.note}>
          Recuperación de {MONTHS[Number(chosen.entitlementMonth.split('-')[1]) - 1]}:{' '}
          {entitlementLabel(chosen.entitlementStatus)}
        </p>
      )}
      <div className={styles.actions}>
        {block ? (
          <DisabledReason primary label="Continuar" reason="Resolvé lo anterior para continuar." />
        ) : chosen ? (
          <button type="button" className={styles.button} onClick={onContinue}>
            Continuar
          </button>
        ) : (
          <DisabledReason primary label="Continuar" reason="Elegí una ausencia." />
        )}
      </div>
    </div>
  )
}

function optionReason(candidate: MakeupCandidate, today: string, voice: Voice) {
  const reason = candidateUnavailableReason(candidate, today, voice)
  return reason === undefined ? {} : { unavailableReason: reason }
}

type TargetStepProps = {
  targets: MakeupTarget[]
  horizonEnd: string
  chosenKey: string | null
  onChoose: (key: string) => void
  shown: number
  onShowMore: () => void
  error: string | null
  onContinue: () => void
  /** Present when there are two or more absences to choose from. */
  onChangeAbsence: (() => void) | null
  voice: Voice
  calendarPath: string
}

export function TargetStep({
  targets,
  horizonEnd,
  chosenKey,
  onChoose,
  shown,
  onShowMore,
  error,
  onContinue,
  onChangeAbsence,
  voice,
  calendarPath,
}: TargetStepProps) {
  if (targets.length === 0) {
    return (
      <Notice
        kind="error"
        text="No hay fechas con lugar. En los próximos 60 días no hay clases con cupo y sin otra reserva tuya. Probá más adelante o consultá con el taller."
        link={{ to: calendarPath, label: 'Volver al calendario' }}
      />
    )
  }
  const options = targets.slice(0, shown).map((target) => ({
    value: targetKey(target),
    label: `${formatLessonDate(target.lessonDate)} · ${target.startTime} a ${target.endTime}`,
    description: spotsText(target.freeSpots),
  }))
  return (
    <div className={flow.step}>
      <RadioCardGroup
        legend="Elegí la fecha"
        hint={`Fechas con lugar hasta el ${formatLongDate(horizonEnd)}`}
        options={options}
        value={chosenKey}
        onChange={onChoose}
        {...(error === null ? {} : { error })}
      />
      <p className={flow.note}>
        {voice === 'student'
          ? 'No aparecen los días en que ya tenés clase.'
          : 'No aparecen los días en que ya tiene clase.'}
      </p>
      {targets.length > shown && (
        <button
          type="button"
          className={`${styles.secondaryButton} ${flow.more}`}
          onClick={onShowMore}
        >
          Ver más fechas
        </button>
      )}
      <div className={styles.actions}>
        {chosenKey ? (
          <button type="button" className={styles.button} onClick={onContinue}>
            Continuar
          </button>
        ) : (
          <DisabledReason primary label="Continuar" reason="Elegí una fecha." />
        )}
        {onChangeAbsence && (
          <button type="button" className={styles.secondaryButton} onClick={onChangeAbsence}>
            Cambiar ausencia
          </button>
        )}
      </div>
    </div>
  )
}

type ReviewStepProps = {
  candidate: MakeupCandidate
  target: MakeupTarget
  voice: Voice
  sending: boolean
  /** Why it cannot be sent now (offline), or `null`. */
  disabledReason: string | null
  error: string | null
  onSend: () => void
  onChangeTarget: () => void
}

export function ReviewStep({
  candidate,
  target,
  voice,
  sending,
  disabledReason,
  error,
  onSend,
  onChangeTarget,
}: ReviewStepProps) {
  return (
    <div className={flow.step}>
      <h2 className={flow.stepTitle}>Revisá y enviá</h2>
      <dl className={flow.summary}>
        <div>
          <dt>{voice === 'student' ? 'Recuperás' : 'Recupera'}</dt>
          <dd>{formatLessonDate(candidate.lessonDate)}</dd>
        </div>
        <div>
          <dt>Nueva fecha</dt>
          <dd>{formatLessonDate(target.lessonDate)}</dd>
        </div>
        <div>
          <dt>Horario</dt>
          <dd>
            {target.startTime} a {target.endTime}
          </dd>
        </div>
      </dl>
      <Notice
        kind="info"
        text={
          voice === 'student'
            ? 'Todavía no tenés lugar. La docente tiene que aprobarla. Mientras tanto no ocupás cupo. Si no se resuelve, vence cuando empieza la clase pedida.'
            : 'Todavía no tiene lugar. Queda Pendiente hasta que la resuelvas. Mientras tanto no ocupa cupo. Si no se resuelve, vence cuando empieza la clase pedida.'
        }
      />
      {error && (
        <p role="alert" className={styles.alert}>
          <strong>Error:</strong> {error}
        </p>
      )}
      <div className={styles.actions}>
        {disabledReason ? (
          <DisabledReason primary label="Enviar solicitud" reason={disabledReason} />
        ) : (
          <button type="button" className={styles.button} disabled={sending} onClick={onSend}>
            {sending ? 'Enviando…' : 'Enviar solicitud'}
          </button>
        )}
        <button type="button" className={styles.secondaryButton} onClick={onChangeTarget}>
          Cambiar fecha
        </button>
      </div>
    </div>
  )
}
