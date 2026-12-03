import { useState } from 'react'
import { useNavigate } from 'react-router'
import { actionErrorText, readErrorText } from '../api/actionErrors'
import { ApiError } from '../api/errors'
import {
  useCounterPropose,
  useTargetOptionsQuery,
  type MakeupRequestDetail,
} from '../api/makeups'
import { DisabledReason } from '../components/DisabledReason'
import { targetKey } from '../components/makeupTargetKey'
import { Notice } from '../components/Notice'
import { QueryError } from '../components/QueryError'
import { RadioCardGroup } from '../components/RadioCardGroup'
import { formatLessonDate, formatLongDate } from '../lib/format'
import { nameEndingSentence, spotsText } from '../lib/makeups'
import { useOnline } from '../lib/useOnline'
import { useRouteId } from '../lib/useRouteId'
import { MakeupRequestGate, RequestNotPending } from './MakeupRequestGate'
import styles from './MakeupRequest.module.css'
import screenStyles from './Screen.module.css'

const PAGE_SIZE = 10

const GROUP_ERRORS: Record<string, string> = {
  capacity_full: 'Esa clase se llenó mientras elegías. Elegí otra fecha.',
  invalid_target: 'Esa clase ya no se puede usar. Elegí otra fecha.',
}

const CONFLICT_TEXT = 'La solicitud ya no está pendiente: venció o ya se resolvió.'

/** RF-57, DI-146, DI-156 (wireframe 7d): the lead teacher proposes another lesson. */
export function CounterProposeScreen() {
  const id = useRouteId()
  return (
    <MakeupRequestGate
      id={id}
      title="Proponer otra fecha"
      back={{ to: `/pending/makeup-requests/${id}`, label: 'Solicitud' }}
    >
      {(detail) =>
        detail.request.status === 'PENDING' ? (
          <Proposal detail={detail} />
        ) : (
          <RequestNotPending detail={detail} />
        )
      }
    </MakeupRequestGate>
  )
}

type Failure = { text: string; conflict: boolean }

function Proposal({ detail }: { detail: MakeupRequestDetail }) {
  const { request, student } = detail
  const navigate = useNavigate()
  const online = useOnline()
  const options = useTargetOptionsQuery(request.id)
  const propose = useCounterPropose()
  const [chosen, setChosen] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE_SIZE)
  const [groupError, setGroupError] = useState<string | null>(null)
  const [failure, setFailure] = useState<Failure | null>(null)
  const firstName = student.name.split(' ')[0] ?? student.name

  const lessons = options.data?.lessons ?? []
  const lesson = lessons.find((candidate) => targetKey(candidate) === chosen) ?? null

  function onSend() {
    if (!lesson) return
    setFailure(null)
    propose.mutate(
      { id: request.id, proposedSlotId: lesson.slotId, proposedDate: lesson.lessonDate },
      {
        onSuccess: () =>
          void navigate('/pending', {
            state: {
              notice: {
                kind: 'success',
                text: `Contrapropuesta enviada. Se le avisa por email a ${nameEndingSentence(student.name)}`,
              },
            },
          }),
        onError: (error) => {
          if (error instanceof ApiError && error.code in GROUP_ERRORS) {
            setChosen(null)
            setGroupError(actionErrorText(error, { byCode: GROUP_ERRORS }))
            return
          }
          setFailure({
            text: actionErrorText(error, { byCode: { status_conflict: CONFLICT_TEXT } }),
            conflict: error instanceof ApiError && error.code === 'status_conflict',
          })
        },
      },
    )
  }

  return (
    <>
      <p className={styles.lead}>Elegí otra fecha y turno para {nameEndingSentence(student.name)}</p>

      {options.isPending && <p role="status">Cargando fechas…</p>}
      {options.isError && (
        <QueryError
          title="No pudimos cargar las fechas"
          reason={readErrorText(options.error)}
          onRetry={() => void options.refetch()}
          retrying={options.isFetching}
        />
      )}
      {options.isSuccess && lessons.length === 0 && (
        <p className={screenStyles.empty}>No hay clases con lugar en los próximos 60 días.</p>
      )}
      {options.isSuccess && lessons.length > 0 && (
        <RadioCardGroup
          legend="Fecha propuesta"
          hint={`Clases con lugar hasta el ${formatLongDate(options.data.horizonEnd)}`}
          options={lessons.slice(0, shown).map((candidate) => ({
            value: targetKey(candidate),
            label: `${formatLessonDate(candidate.lessonDate)} · ${candidate.startTime} a ${candidate.endTime}`,
            description: spotsText(candidate.freeSpots),
          }))}
          value={lesson ? targetKey(lesson) : null}
          onChange={(key) => {
            setGroupError(null)
            setChosen(key)
          }}
          {...(groupError === null ? {} : { error: groupError })}
        />
      )}
      {lessons.length > shown && (
        <button
          type="button"
          className={`${screenStyles.secondaryButton} ${styles.more}`}
          onClick={() => setShown(shown + PAGE_SIZE)}
        >
          Ver más fechas
        </button>
      )}

      <Notice
        kind="info"
        text={`Qué pasa después: ${firstName} no ocupa lugar hasta que acepte. Se le avisa por email.`}
      />

      {failure && (
        <Notice
          kind="error"
          text={failure.text}
          {...(failure.conflict ? { link: { to: '/pending', label: 'Ir a Pendientes' } } : {})}
        />
      )}

      <div className={screenStyles.actions}>
        {!online ? (
          <DisabledReason
            primary
            label="Enviar contrapropuesta"
            reason="Sin conexión: conectate para enviar la contrapropuesta."
          />
        ) : lesson ? (
          <button
            type="button"
            className={screenStyles.button}
            disabled={propose.isPending}
            onClick={onSend}
          >
            {propose.isPending ? 'Enviando…' : 'Enviar contrapropuesta'}
          </button>
        ) : (
          <DisabledReason primary label="Enviar contrapropuesta" reason="Elegí una fecha." />
        )}
      </div>
    </>
  )
}
