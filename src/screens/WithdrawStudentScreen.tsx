import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { actionErrorText, readErrorText } from '../api/actionErrors'
import { ApiError } from '../api/errors'
import type { StudentProfile } from '../api/students'
import { useStudentQuery } from '../api/students'
import { useWithdrawalImpactQuery, useWithdrawStudent } from '../api/withdrawals'
import { ActionError } from '../components/ActionError'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DisabledReason } from '../components/DisabledReason'
import { Notice } from '../components/Notice'
import { QueryError } from '../components/QueryError'
import { TextAreaField } from '../components/TextAreaField'
import { WithdrawalImpactSummary } from '../components/WithdrawalImpactSummary'
import { useBackTarget } from '../layout/backTarget'
import { listFromState, type StudentNavState } from '../lib/navState'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useOnline } from '../lib/useOnline'
import { useRouteId } from '../lib/useRouteId'
import { withdrawalConfirmText } from '../lib/withdrawals'
import screenStyles from './Screen.module.css'
import { StudentGate } from './StudentGate'

const REASON_MAX = 500

/** The reason is optional (DI-177): blank counts as none, and it has a limit. */
const reasonSchema = z.object({
  reason: z.string().trim().max(REASON_MAX, `Hasta ${REASON_MAX} caracteres.`),
})

type ReasonValues = z.infer<typeof reasonSchema>

const SKELETON_ROWS = [0, 1, 2]

/** CU-11 b, RF-21, DI-177: the lead teacher withdraws a student directly, with the impact in view. */
export function WithdrawStudentScreen() {
  const id = useRouteId()
  const student = useStudentQuery(id)
  return (
    <StudentGate
      id={id}
      query={student}
      loadingText="Cargando ficha…"
      errorTitle="No se pudo cargar la ficha."
    >
      {(profile) => <Withdraw student={profile} />}
    </StudentGate>
  )
}

function Withdraw({ student }: { student: StudentProfile }) {
  const location = useLocation()
  const headingRef = useHeadingFocus()
  const from = listFromState(location.state)
  const profileState: StudentNavState = from ? { from } : {}
  const profilePath = `/students/${student.id}`
  useBackTarget({ to: profilePath, label: `Ficha de ${student.name}`, state: profileState })

  return (
    <section className={screenStyles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Dar de baja a {student.name}
      </h1>
      {student.active ? (
        <WithdrawForm student={student} profileState={profileState} />
      ) : (
        <AlreadyInactive profilePath={profilePath} profileState={profileState} />
      )}
    </section>
  )
}

function AlreadyInactive({
  profilePath,
  profileState,
}: {
  profilePath: string
  profileState: StudentNavState
}) {
  return (
    <>
      <p className={screenStyles.empty}>El alumno ya está inactivo.</p>
      <Link className={screenStyles.secondaryButton} to={profilePath} state={profileState}>
        Volver a la ficha
      </Link>
    </>
  )
}

function WithdrawForm({
  student,
  profileState,
}: {
  student: StudentProfile
  profileState: StudentNavState
}) {
  const navigate = useNavigate()
  const online = useOnline()
  const impact = useWithdrawalImpactQuery(student.id)
  const withdraw = useWithdrawStudent(student.id)
  const [confirmingReason, setConfirmingReason] = useState<string | null>(null)
  const [actionError, setActionError] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ReasonValues>({ resolver: zodResolver(reasonSchema), defaultValues: { reason: '' } })

  const profilePath = `/students/${student.id}`
  const alreadyInactive = impact.error instanceof ApiError && impact.error.status === 409

  function confirm(reason: string) {
    setActionError(null)
    withdraw.mutate(reason, {
      onSuccess: () => {
        const state: StudentNavState = {
          ...profileState,
          notice: { kind: 'success', text: `${student.name} quedó inactivo.` },
        }
        void navigate(profilePath, { replace: true, state })
      },
      onError: (error) => {
        setConfirmingReason(null)
        setActionError(actionErrorText(error))
      },
    })
  }

  if (alreadyInactive) {
    return (
      <>
        {actionError && <ActionError text={actionError} />}
        <AlreadyInactive profilePath={profilePath} profileState={profileState} />
      </>
    )
  }

  return (
    <>
      {impact.isPending && (
        <div>
          <p role="status">Calculando a quién afecta…</p>
          <ul className={screenStyles.plainList} aria-hidden="true">
            {SKELETON_ROWS.map((row) => (
              <li key={row} className={screenStyles.skeletonRow} />
            ))}
          </ul>
        </div>
      )}

      {impact.isError && !impact.data && (
        <QueryError
          title="No pudimos calcular a quién afecta"
          reason={readErrorText(impact.error)}
          onRetry={() => void impact.refetch()}
          retrying={impact.isFetching}
        />
      )}

      {impact.data?.pendingWithdrawalRequestId && (
        <Notice kind="info" text="Pidió la baja: al darlo de baja, su solicitud queda aplicada." />
      )}
      {impact.data && <WithdrawalImpactSummary impact={impact.data} />}
      <Notice kind="info" text="La baja se aplica ahora." />

      <form
        className={screenStyles.form}
        onSubmit={handleSubmit(({ reason }) => setConfirmingReason(reason))}
        noValidate
      >
        <TextAreaField
          label="Motivo (opcional)"
          hint={`Hasta ${REASON_MAX} caracteres.`}
          error={errors.reason?.message}
          {...register('reason')}
        />

        {actionError && <ActionError text={actionError} />}

        <div className={screenStyles.actions}>
          {!online ? (
            <DisabledReason
              primary
              label="Dar de baja"
              reason="Sin conexión: hace falta internet para dar de baja."
            />
          ) : impact.data ? (
            <button type="submit" className={screenStyles.button}>
              Dar de baja
            </button>
          ) : (
            <DisabledReason
              primary
              label="Dar de baja"
              reason="Primero hay que calcular a quién afecta."
            />
          )}
        </div>
      </form>

      {confirmingReason !== null && impact.data && (
        <ConfirmDialog
          title={`¿Dar de baja a ${student.name}?`}
          description={withdrawalConfirmText(impact.data)}
          confirmLabel="Sí, dar de baja"
          pendingLabel="Dando de baja…"
          cancelLabel="Volver"
          pending={withdraw.isPending}
          onConfirm={() => confirm(confirmingReason)}
          onCancel={() => setConfirmingReason(null)}
        />
      )}
    </>
  )
}
