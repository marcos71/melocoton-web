import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { actionErrorText, readErrorText } from '../api/actionErrors'
import { ApiError } from '../api/errors'
import {
  useApplyWithdrawalRequest,
  useWithdrawalRequestQuery,
  type WithdrawalImpact,
  type WithdrawalRequestDetail,
} from '../api/withdrawals'
import { ActionError } from '../components/ActionError'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DisabledReason } from '../components/DisabledReason'
import { Notice } from '../components/Notice'
import { PhoneLink } from '../components/PhoneLink'
import { QueryError } from '../components/QueryError'
import { WithdrawalImpactSummary } from '../components/WithdrawalImpactSummary'
import { useBackTarget } from '../layout/backTarget'
import { formatDate } from '../lib/format'
import {
  formatInstantDate,
  withdrawalConfirmLabel,
  withdrawalConfirmText,
  withdrawalConfirmTitle,
} from '../lib/withdrawals'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useOnline } from '../lib/useOnline'
import { useRouteId } from '../lib/useRouteId'
import screenStyles from './Screen.module.css'

/** CU-11 a, RF-21, RN-07, DI-169: the lead teacher applies a student's withdrawal request. */
export function WithdrawalRequestScreen() {
  const id = useRouteId()
  const headingRef = useHeadingFocus()
  const query = useWithdrawalRequestQuery(id)
  /** Kept here, not in the form: after a conflict the request is read again and the form goes away. */
  const [applyError, setApplyError] = useState<string | null>(null)
  useBackTarget({ to: '/pending', label: 'Pendientes' })

  const notFound =
    !Number.isInteger(id) || (query.error instanceof ApiError && query.error.status === 404)

  return (
    <section className={screenStyles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Solicitud de baja
      </h1>
      {applyError && <ActionError text={applyError} />}
      {notFound ? (
        <>
          <p className={screenStyles.empty}>No encontramos esa solicitud.</p>
          <Link className={screenStyles.secondaryButton} to="/pending">
            Ir a Pendientes
          </Link>
        </>
      ) : query.data ? (
        query.data.impact ? (
          <Resolution detail={query.data} impact={query.data.impact} onError={setApplyError} />
        ) : (
          <NotPending detail={query.data} />
        )
      ) : query.isError ? (
        <QueryError
          title="No pudimos cargar la solicitud"
          reason={readErrorText(query.error)}
          onRetry={() => void query.refetch()}
          retrying={query.isFetching}
        />
      ) : (
        <p role="status">Cargando la solicitud…</p>
      )}
    </section>
  )
}

function NotPending({ detail }: { detail: WithdrawalRequestDetail }) {
  const when = detail.resolvedAt ? ` el ${formatInstantDate(detail.resolvedAt)}` : ''
  const how = detail.status === 'APPLIED' ? `se aplicó${when}` : `el alumno la canceló${when}`
  return (
    <>
      <p className={screenStyles.empty}>Esta solicitud ya no está pendiente: {how}.</p>
      <Link className={screenStyles.secondaryButton} to="/pending">
        Ir a Pendientes
      </Link>
    </>
  )
}

function Resolution({
  detail,
  impact,
  onError,
}: {
  detail: WithdrawalRequestDetail
  impact: WithdrawalImpact
  onError: (text: string | null) => void
}) {
  const { student } = detail
  const navigate = useNavigate()
  const online = useOnline()
  const apply = useApplyWithdrawalRequest(detail.id)
  const [confirming, setConfirming] = useState(false)

  function confirm() {
    onError(null)
    apply.mutate(undefined, {
      onSuccess: (result) => {
        const text = result.effectiveDate
          ? `Programamos la baja de ${student.name} para el ${formatDate(result.effectiveDate)}.`
          : `Aplicamos la baja de ${student.name}.`
        void navigate('/pending', {
          state: {
            notice: { kind: 'success', text, link: { to: `/students/${student.id}`, label: 'Ver su ficha' } },
          },
        })
      },
      onError: (error) => {
        setConfirming(false)
        onError(actionErrorText(error, { byCode: { withdrawal_scheduled: 'Ya tiene la baja programada.' } }))
      },
    })
  }

  return (
    <>
      <h2 className={screenStyles.sectionTitle}>{student.name}</h2>
      <PhoneLink name={student.name} phone={student.phone} />
      <p>Pedida el {formatInstantDate(detail.createdAt)}</p>
      <p className={screenStyles.reasonText}>
        {detail.reason ? `Motivo: ${detail.reason}` : 'No dejó un motivo.'}
      </p>

      <WithdrawalImpactSummary impact={impact} />

      <Notice
        kind="info"
        text="Una baja no se rechaza: mientras esté pendiente, el alumno puede cancelarla."
      />

      <div className={screenStyles.actions}>
        {online ? (
          <button type="button" className={screenStyles.button} onClick={() => setConfirming(true)}>
            Aplicar baja
          </button>
        ) : (
          <DisabledReason
            primary
            label="Aplicar baja"
            reason="Sin conexión: hace falta internet para aplicar la baja."
          />
        )}
      </div>

      {confirming && (
        <ConfirmDialog
          title={withdrawalConfirmTitle(student.name, impact, `¿Aplicar la baja de ${student.name}?`)}
          description={withdrawalConfirmText(impact)}
          confirmLabel={withdrawalConfirmLabel(impact, 'Sí, aplicar la baja')}
          pendingLabel="Aplicando…"
          cancelLabel="Volver"
          pending={apply.isPending}
          onConfirm={confirm}
          onCancel={() => setConfirming(false)}
        />
      )}
    </>
  )
}
