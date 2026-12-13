import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { actionErrorText, readErrorText } from '../api/actionErrors'
import { ApiError } from '../api/errors'
import { useMyWithdrawalRequestsQuery, useRequestWithdrawal } from '../api/withdrawals'
import { ActionError } from '../components/ActionError'
import { DisabledReason } from '../components/DisabledReason'
import { ExplainerCard } from '../components/ExplainerCard'
import { QueryError } from '../components/QueryError'
import { TextAreaField } from '../components/TextAreaField'
import { useBackTarget } from '../layout/backTarget'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useOnline } from '../lib/useOnline'
import { CANNOT_REQUEST_REASON, studentScheduledText } from '../lib/withdrawals'
import screenStyles from './Screen.module.css'

const REASON_MAX = 500

const reasonSchema = z.object({
  reason: z.string().trim().max(REASON_MAX, `Hasta ${REASON_MAX} caracteres.`),
})

type ReasonValues = z.infer<typeof reasonSchema>

const WHILE_PENDING = ['Seguís viniendo a tu turno fijo como siempre.', 'Podés cancelarla desde Mi perfil.']

const WHEN_APPLIED = [
  'Si ya pagaste el mes, la baja se aplica el 1° del mes siguiente y seguís viniendo hasta fin de mes. Si no, se aplica en el momento.',
  'Se libera tu turno fijo y se cancelan tus próximas clases y recuperaciones.',
  'Si tenías una solicitud de recuperación abierta, se cancela.',
  'Tus piezas y tus pagos se conservan.',
  'Ya no vas a poder entrar a la app.',
]

/** CU-10, RF-20, DI-176, DI-177: the student asks for the withdrawal; it can be cancelled until it is applied. */
export function RequestWithdrawalScreen() {
  const headingRef = useHeadingFocus()
  const navigate = useNavigate()
  const online = useOnline()
  const requests = useMyWithdrawalRequestsQuery()
  const request = useRequestWithdrawal()
  const [error, setError] = useState<string | null>(null)
  useBackTarget({ to: '/home/profile', label: 'Mi perfil' })
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ReasonValues>({ resolver: zodResolver(reasonSchema), defaultValues: { reason: '' } })

  function onSubmit({ reason }: ReasonValues) {
    setError(null)
    request.mutate(reason, {
      onSuccess: () =>
        void navigate('/home/profile', {
          replace: true,
          state: {
            notice: {
              kind: 'success',
              text: 'Pediste la baja. Mientras esté pendiente, podés cancelarla.',
            },
          },
        }),
      onError: (failure) => {
        if (failure instanceof ApiError && failure.code === 'withdrawal_already_requested') {
          void navigate('/home/profile', {
            replace: true,
            state: { notice: { kind: 'info', text: 'Ya tenías una solicitud de baja pendiente.' } },
          })
          return
        }
        setError(actionErrorText(failure))
      },
    })
  }

  return (
    <section className={screenStyles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        {requests.data?.withdrawalEffectiveDate ? 'Baja del taller' : 'Solicitar baja'}
      </h1>

      {requests.isPending && <p role="status">Cargando…</p>}

      {requests.isError && !requests.data && (
        <QueryError
          title="No pudimos cargar tu baja"
          reason={readErrorText(requests.error)}
          onRetry={() => void requests.refetch()}
          retrying={requests.isFetching}
        />
      )}

      {requests.data?.withdrawalEffectiveDate && (
        <p>{studentScheduledText(requests.data.withdrawalEffectiveDate)}</p>
      )}

      {requests.data && !requests.data.withdrawalEffectiveDate && !requests.data.canRequest && (
        <>
          <DisabledReason primary label="Solicitar baja" reason={CANNOT_REQUEST_REASON} />
          <Link className={screenStyles.secondaryButton} to="/home/profile">
            Volver a Mi perfil
          </Link>
        </>
      )}

      {requests.data && !requests.data.withdrawalEffectiveDate && requests.data.canRequest && (
        <form className={screenStyles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
          <p>Le pedís a la docente que te dé de baja del taller.</p>
          <ExplainerCard title="Mientras esté pendiente" items={WHILE_PENDING} />
          <ExplainerCard title="Cuando la docente la aplique" items={WHEN_APPLIED} />
          <TextAreaField
            label="Motivo (opcional)"
            hint={`Hasta ${REASON_MAX} caracteres.`}
            error={errors.reason?.message}
            {...register('reason')}
          />

          {error && <ActionError text={error} />}

          <div className={screenStyles.actions}>
            {online ? (
              <button type="submit" className={screenStyles.button} disabled={request.isPending}>
                {request.isPending ? 'Enviando…' : 'Solicitar baja'}
              </button>
            ) : (
              <DisabledReason
                primary
                label="Solicitar baja"
                reason="Sin conexión: hace falta internet para solicitar la baja."
              />
            )}
          </div>
        </form>
      )}
    </section>
  )
}
