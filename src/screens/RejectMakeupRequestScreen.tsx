import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { actionErrorText } from '../api/actionErrors'
import { ApiError } from '../api/errors'
import { useRejectMakeupRequest, type MakeupRequestDetail } from '../api/makeups'
import { DisabledReason } from '../components/DisabledReason'
import { Notice } from '../components/Notice'
import { TextAreaField } from '../components/TextAreaField'
import { useOnline } from '../lib/useOnline'
import { useRouteId } from '../lib/useRouteId'
import { MakeupRequestGate, RequestNotPending } from './MakeupRequestGate'
import screenStyles from './Screen.module.css'

const REASON_MAX = 500

const rejectSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, 'Escribí el motivo.')
    .max(REASON_MAX, `Hasta ${REASON_MAX} caracteres.`),
})

type RejectValues = z.infer<typeof rejectSchema>

const CONFLICT_TEXT = 'La solicitud ya no está pendiente: venció o ya se resolvió.'

/** RF-16, DI-153 (wireframe 7c): the lead teacher rejects a make-up request, always with a reason. */
export function RejectMakeupRequestScreen() {
  const id = useRouteId()
  return (
    <MakeupRequestGate
      id={id}
      title="Rechazar solicitud"
      back={{ to: `/pending/makeup-requests/${id}`, label: 'Solicitud' }}
    >
      {(detail) =>
        detail.request.status === 'PENDING' ? (
          <RejectForm detail={detail} />
        ) : (
          <RequestNotPending detail={detail} />
        )
      }
    </MakeupRequestGate>
  )
}

type Failure = { text: string; conflict: boolean }

function RejectForm({ detail }: { detail: MakeupRequestDetail }) {
  const { request, student } = detail
  const navigate = useNavigate()
  const online = useOnline()
  const reject = useRejectMakeupRequest()
  const [failure, setFailure] = useState<Failure | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<RejectValues>({ resolver: zodResolver(rejectSchema), defaultValues: { reason: '' } })

  function onSubmit({ reason }: RejectValues) {
    setFailure(null)
    reject.mutate(
      { id: request.id, reason },
      {
        onSuccess: () =>
          void navigate('/pending', {
            state: {
              notice: {
                kind: 'success',
                text: `Rechazada. ${student.name} va a ver el motivo en Mis solicitudes.`,
              },
            },
          }),
        onError: (error) =>
          setFailure({
            text: actionErrorText(error, { byCode: { status_conflict: CONFLICT_TEXT } }),
            conflict: error instanceof ApiError && error.code === 'status_conflict',
          }),
      },
    )
  }

  return (
    <form className={screenStyles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      <TextAreaField
        label="Motivo (obligatorio)"
        placeholder="Escribí el motivo…"
        hint="El alumno lo va a ver en Mis solicitudes."
        error={errors.reason?.message}
        {...register('reason')}
      />

      {failure && (
        <Notice
          kind="error"
          text={failure.text}
          {...(failure.conflict ? { link: { to: '/pending', label: 'Ir a Pendientes' } } : {})}
        />
      )}

      <div className={screenStyles.actions}>
        {online ? (
          <button type="submit" className={screenStyles.button} disabled={reject.isPending}>
            {reject.isPending ? 'Rechazando…' : 'Rechazar solicitud'}
          </button>
        ) : (
          <DisabledReason
            primary
            label="Rechazar solicitud"
            reason="Sin conexión: conectate para rechazar la solicitud."
          />
        )}
        <Link className={screenStyles.secondaryButton} to={`/pending/makeup-requests/${request.id}`}>
          Cancelar
        </Link>
      </div>
    </form>
  )
}
