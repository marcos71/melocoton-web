import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'
import { actionErrorText } from '../api/actionErrors'
import {
  useAcceptCounterProposal,
  useCancelMyMakeupRequest,
  myMakeupRequestsKey,
  useRejectCounterProposal,
  type MakeupRequest,
} from '../api/makeups'
import { recoverViewPath } from '../lib/calendarMonth'
import { formatLessonDate, formatLongDate } from '../lib/format'
import { counterProposalDeadline, originText, requestStatusLabel, type OriginKind } from '../lib/makeups'
import type { NoticeData } from '../lib/navState'
import { useNow } from '../lib/useNow'
import { useOnline } from '../lib/useOnline'
import screenStyles from '../screens/Screen.module.css'
import { ConfirmDialog } from './ConfirmDialog'
import { DisabledReason } from './DisabledReason'
import styles from './MyMakeupRequests.module.css'
import { StatusBadge } from './StatusBadge'

type Dialog = 'cancel' | 'accept' | 'reject'

/**
 * What each outcome says about the month's right. An exceptional make-up never uses it (RN-01, RF-63),
 * so its texts do not mention it (DI-242).
 */
const OUTCOME_TEXTS: Record<
  OriginKind,
  {
    expired: string
    cancelled: string
    cancelDialog: string
    targetUnavailable: string
    rejected: string
    rejectDialog: string
  }
> = {
  ABSENCE: {
    expired: 'Venció el plazo para responder. La solicitud se canceló sin usar tu recuperación del mes.',
    cancelled: 'Solicitud cancelada. No usaste tu recuperación del mes.',
    cancelDialog: 'No se usa tu recuperación del mes. Podés pedir otra cuando quieras.',
    targetUnavailable:
      'Esa fecha ya no está disponible. La clase propuesta ya no se puede usar. La solicitud se canceló y no usaste tu recuperación del mes. Pedí otra desde Calendario.',
    rejected: 'Solicitud rechazada. No usaste tu recuperación del mes.',
    rejectDialog:
      'La solicitud queda Rechazada y no usás tu recuperación del mes. Podés pedir otra desde Calendario.',
  },
  EXCEPTIONAL: {
    expired: 'Venció el plazo para responder. La solicitud se canceló.',
    cancelled: 'Solicitud cancelada.',
    cancelDialog: 'Podés pedir otra cuando quieras.',
    targetUnavailable:
      'Esa fecha ya no está disponible. La clase propuesta ya no se puede usar. La solicitud se canceló. Pedí otra desde Calendario.',
    rejected: 'Solicitud rechazada.',
    rejectDialog: 'La solicitud queda Rechazada. Podés pedir otra desde Calendario.',
  },
}

/** "jue 29 de oct" for a sentence. */
function shortDate(date: string): string {
  return formatLessonDate(date).toLowerCase()
}

function capitalized(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1)
}

type CardProps = {
  request: MakeupRequest
  /** Shows the outcome above the list; `null` clears the previous one. */
  onNotice: (notice: NoticeData | null) => void
  /** The heading of the section: the focus goes there after an action. */
  focusHeading: () => void
}

/** RF-44, RF-47, RN-19: the one request that is still waiting, with what the student can do about it. */
export function MyMakeupRequestCard({ request, onNotice, focusHeading }: CardProps) {
  const now = useNow()
  const queryClient = useQueryClient()
  const online = useOnline()
  const [dialog, setDialog] = useState<Dialog | null>(null)
  const trigger = useRef<HTMLElement | null>(null)
  const cancel = useCancelMyMakeupRequest()
  const accept = useAcceptCounterProposal()
  const reject = useRejectCounterProposal()

  const counterProposed = request.status === 'COUNTER_PROPOSED'
  const proposed = request.proposed ?? null
  const deadline =
    counterProposed && request.expiresAt ? counterProposalDeadline(request.expiresAt, now) : null
  const expired = counterProposed && Boolean(request.expiresAt) && deadline === null
  const originalDate = shortDate(request.original.lessonDate)
  const outcomes = OUTCOME_TEXTS[request.original.kind]

  // The client clock says it expired: the server will say the same (RN-19); read it again.
  useEffect(() => {
    if (expired) void queryClient.invalidateQueries({ queryKey: myMakeupRequestsKey })
  }, [expired, queryClient])

  function open(which: Dialog, element: HTMLElement) {
    trigger.current = element
    setDialog(which)
  }

  function closeDialog() {
    setDialog(null)
    trigger.current?.focus()
  }

  function done(notice: NoticeData) {
    setDialog(null)
    onNotice(notice)
    focusHeading()
  }

  function failed(error: unknown) {
    done({
      kind: 'error',
      text: actionErrorText(error, {
        byCode: {
          counter_proposal_expired: outcomes.expired,
          status_conflict: 'La solicitud cambió. Mirá su estado actual.',
        },
      }),
    })
  }

  function confirmCancel() {
    cancel.mutate(request.id, {
      onSuccess: () =>
        done({ kind: 'success', text: outcomes.cancelled }),
      onError: failed,
    })
  }

  function confirmAccept() {
    accept.mutate(request.id, {
      onSuccess: (result) => {
        if (result.status === 'APPROVED') {
          const lesson = result.proposed ?? result.target
          done({
            kind: 'success',
            text: `Recuperación aprobada. Te reservamos lugar el ${formatLongDate(lesson.lessonDate)}, ${lesson.startTime}.`,
          })
        } else if (result.closeReason === 'TARGET_UNAVAILABLE') {
          done({
            kind: 'error',
            text: outcomes.targetUnavailable,
            link: { to: recoverViewPath('/calendar'), label: 'Ir a Calendario' },
          })
        } else {
          done({ kind: 'info', text: 'La solicitud cambió. Mirá su estado actual.' })
        }
      },
      onError: failed,
    })
  }

  function confirmReject() {
    reject.mutate(request.id, {
      onSuccess: () =>
        done({ kind: 'success', text: outcomes.rejected }),
      onError: failed,
    })
  }

  return (
    <li className={styles.card}>
      <StatusBadge>{requestStatusLabel(request.status)}</StatusBadge>
      <p className={styles.name}>{originText(request.original.kind, originalDate, 'myRequests')}</p>
      {counterProposed ? (
        <CounterProposalBody proposed={proposed} deadline={deadline} expired={expired} />
      ) : (
        <>
          <p>
            Pedida para el {shortDate(request.target.lessonDate)}, {request.target.startTime}
          </p>
          <p className={styles.muted}>Esperando a la docente. Vence si empieza la clase pedida.</p>
        </>
      )}

      {!counterProposed &&
        (online ? (
          <button
            type="button"
            className={`${screenStyles.secondaryButton} ${styles.actions}`}
            onClick={(event) => open('cancel', event.currentTarget)}
          >
            Cancelar solicitud
          </button>
        ) : (
          <DisabledReason
            label="Cancelar solicitud"
            reason="Sin conexión: conectate para cancelar la solicitud."
          />
        ))}

      {counterProposed && !expired && (
        <div className={`${screenStyles.actions} ${styles.actions}`}>
          {online ? (
            <>
              <button
                type="button"
                className={screenStyles.button}
                onClick={(event) => open('accept', event.currentTarget)}
              >
                Aceptar
              </button>
              <button
                type="button"
                className={screenStyles.secondaryButton}
                onClick={(event) => open('reject', event.currentTarget)}
              >
                Rechazar
              </button>
            </>
          ) : (
            <DisabledReason
              primary
              label="Aceptar o rechazar"
              reason="Sin conexión: conectate para responder a la docente."
            />
          )}
        </div>
      )}

      {dialog === 'cancel' && (
        <ConfirmDialog
          title="¿Cancelar la solicitud?"
          description={outcomes.cancelDialog}
          confirmLabel="Sí, cancelar"
          pendingLabel="Cancelando…"
          cancelLabel="Volver"
          pending={cancel.isPending}
          onConfirm={confirmCancel}
          onCancel={closeDialog}
        />
      )}
      {dialog === 'accept' && proposed && (
        <ConfirmDialog
          title="¿Aceptás esta fecha?"
          description={`${capitalized(formatLongDate(proposed.lessonDate))}, ${proposed.startTime}. Recuperás tu clase del ${formatLongDate(request.original.lessonDate)}.`}
          confirmLabel="Aceptar fecha"
          pendingLabel="Aceptando…"
          cancelLabel="Volver"
          pending={accept.isPending}
          onConfirm={confirmAccept}
          onCancel={closeDialog}
        />
      )}
      {dialog === 'reject' && (
        <ConfirmDialog
          title="¿Rechazar la fecha propuesta?"
          description={outcomes.rejectDialog}
          confirmLabel="Rechazar fecha"
          pendingLabel="Rechazando…"
          cancelLabel="Volver"
          pending={reject.isPending}
          onConfirm={confirmReject}
          onCancel={closeDialog}
        />
      )}
    </li>
  )
}

function CounterProposalBody({
  proposed,
  deadline,
  expired,
}: {
  proposed: MakeupRequest['proposed']
  deadline: ReturnType<typeof counterProposalDeadline>
  expired: boolean
}) {
  return (
    <>
      {proposed && (
        <p className={styles.proposal}>
          La docente propone: {formatLongDate(proposed.lessonDate)} · {proposed.startTime}
        </p>
      )}
      {deadline && (
        <>
          <p>{deadline.left}</p>
          <p className={styles.muted}>{deadline.until}</p>
        </>
      )}
      {expired && <p>Venció el plazo para responder.</p>}
    </>
  )
}
