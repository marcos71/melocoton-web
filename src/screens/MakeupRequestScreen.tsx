import { useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { actionErrorText } from '../api/actionErrors'
import {
  useApproveMakeupRequest,
  type MakeupRequestDetail,
} from '../api/makeups'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DisabledReason } from '../components/DisabledReason'
import { Notice } from '../components/Notice'
import { StatusBadge } from '../components/StatusBadge'
import { formatLessonDate, formatWeekdayDate } from '../lib/format'
import { approveDialogText, requestedOn, spotsText } from '../lib/makeups'
import type { NoticeData } from '../lib/navState'
import { formatMonthList, standingLabel } from '../lib/payments'
import { useOnline } from '../lib/useOnline'
import { useRouteId } from '../lib/useRouteId'
import { MakeupRequestGate, RequestNotPending } from './MakeupRequestGate'
import styles from './MakeupRequest.module.css'
import screenStyles from './Screen.module.css'

const CONFLICT_TEXT = 'La solicitud ya no está pendiente: venció o ya se resolvió.'

const APPROVE_ERRORS: Record<string, string> = {
  capacity_full:
    'Ya no hay lugar en esa clase. Alguien ocupó el último. Podés rechazar o proponer otra fecha.',
  invalid_target:
    'Esa clase ya no se puede usar (turno desactivado, ya empezó o el alumno tiene otra clase ese día). Podés rechazar o proponer otra fecha.',
  status_conflict: CONFLICT_TEXT,
}

const FULL_REASON = 'La clase está llena: no se puede aprobar. Podés proponer otra fecha o rechazar.'
const OFFLINE_APPROVE_REASON = 'Sin conexión: conectate para aprobar la solicitud.'

/** RF-16, RF-47, CU-08 (wireframes 7b, 7e, 7f): the lead teacher resolves a make-up request. */
export function MakeupRequestScreen() {
  const id = useRouteId()
  return (
    <MakeupRequestGate id={id} title="Resolver solicitud" back={{ to: '/pending', label: 'Pendientes' }}>
      {(detail) => <Resolution detail={detail} />}
    </MakeupRequestGate>
  )
}

type Dialog = 'approve' | null

function Resolution({ detail }: { detail: MakeupRequestDetail }) {
  const { request, student, standing, freeSpots } = detail
  const navigate = useNavigate()
  const online = useOnline()
  const approve = useApproveMakeupRequest()
  const [dialog, setDialog] = useState<Dialog>(null)
  const [error, setError] = useState<string | null>(null)
  const approveRef = useRef<HTMLButtonElement>(null)

  const approveDescription = approveDialogText(
    request.original.kind,
    student.name,
    formatWeekdayDate(request.target.lessonDate),
    request.target.startTime,
  )

  function leaveWith(notice: NoticeData) {
    void navigate('/pending', { state: { notice } })
  }

  function close(opener: HTMLButtonElement | null) {
    setDialog(null)
    opener?.focus()
  }

  function onApprove() {
    approve.mutate(request.id, {
      onSuccess: () =>
        leaveWith({
          kind: 'success',
          text: `Aprobada. Reservamos lugar a ${student.name} el ${formatWeekdayDate(request.target.lessonDate)}, ${request.target.startTime}.`,
        }),
      onError: (failure) => {
        setError(actionErrorText(failure, { byCode: APPROVE_ERRORS }))
        close(approveRef.current)
      },
    })
  }

  return (
    <>
      {error && <Notice kind="error" text={error} onClose={() => setError(null)} />}
      {request.status !== 'PENDING' ? (
        <RequestNotPending detail={detail} />
      ) : (
        <>
          <div className={styles.card}>
            <h2 className={styles.cardTitle}>{student.name}</h2>
            <dl className={styles.facts}>
              <div>
                <dt>{request.original.kind === 'EXCEPTIONAL' ? 'Clase cerrada por el taller' : 'Ausencia'}</dt>
                <dd>{formatLessonDate(request.original.lessonDate)}</dd>
              </div>
              {request.original.kind === 'EXCEPTIONAL' && (
                <div>
                  <dt>Tipo</dt>
                  <dd>Recuperación excepcional</dd>
                </div>
              )}
              <div>
                <dt>Fecha pedida</dt>
                <dd>
                  {formatLessonDate(request.target.lessonDate)} · {request.target.startTime}
                </dd>
              </div>
              <div>
                <dt>Lugares</dt>
                <dd>{spotsText(freeSpots)}</dd>
              </div>
              <div>
                <dt>Vence</dt>
                <dd>Cuando empieza esa clase</dd>
              </div>
              <div>
                <dt>Pedida el</dt>
                <dd>{requestedOn(request.createdAt)}</dd>
              </div>
            </dl>
          </div>

          {standing && (
            <div className={styles.card}>
              <h2 className={styles.cardTitle}>Estado de pago</h2>
              <div className={styles.standing}>
                <StatusBadge variant={standing.standing === 'IN_ARREARS' ? 'filled' : 'outline'}>
                  {standingLabel(standing.standing)}
                </StatusBadge>
                {standing.standing === 'IN_ARREARS' && <p>{formatMonthList(standing.owedMonths)}</p>}
              </div>
              {standing.standing === 'IN_ARREARS' && (
                <p className={styles.note}>Solo para que lo tengas en cuenta. No impide aprobar.</p>
              )}
            </div>
          )}

          <div className={`${screenStyles.actions} ${styles.stackedActions}`}>
            {!online ? (
              <DisabledReason primary label="Aprobar" reason={OFFLINE_APPROVE_REASON} />
            ) : freeSpots <= 0 ? (
              <DisabledReason primary label="Aprobar" reason={FULL_REASON} />
            ) : (
              <button
                ref={approveRef}
                type="button"
                className={screenStyles.button}
                onClick={() => {
                  setError(null)
                  setDialog('approve')
                }}
              >
                Aprobar
              </button>
            )}
            <Link
              className={screenStyles.secondaryButton}
              to={`/pending/makeup-requests/${request.id}/counter-propose`}
            >
              Proponer otra fecha
            </Link>
            <Link
              className={screenStyles.secondaryButton}
              to={`/pending/makeup-requests/${request.id}/reject`}
            >
              Rechazar
            </Link>
          </div>
        </>
      )}

      {dialog === 'approve' && (
        <ConfirmDialog
          title="¿Aprobar la recuperación?"
          description={approveDescription}
          confirmLabel="Aprobar"
          pendingLabel="Aprobando…"
          cancelLabel="Volver"
          pending={approve.isPending}
          onConfirm={onApprove}
          onCancel={() => close(approveRef.current)}
        />
      )}
    </>
  )
}
