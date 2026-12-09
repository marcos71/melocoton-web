import { useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useLocation, useNavigate } from 'react-router'
import { z } from 'zod'
import { zodResolver } from '@hookform/resolvers/zod'
import { useQueryClient } from '@tanstack/react-query'
import { actionErrorText, readErrorText } from '../api/actionErrors'
import { ApiError } from '../api/errors'
import type { StudentProfile } from '../api/students'
import { studentDetailKey, useStudentQuery } from '../api/students'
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
import { formatDate } from '../lib/format'
import {
  withdrawalConfirmLabel,
  withdrawalConfirmText,
  withdrawalConfirmTitle,
} from '../lib/withdrawals'
import screenStyles from './Screen.module.css'
import { StudentGate } from './StudentGate'

const REASON_MAX = 500

/** The reason is optional (DI-177): blank counts as none, and it has a limit. */
const reasonSchema = z.object({
  reason: z.string().trim().max(REASON_MAX, `Hasta ${REASON_MAX} caracteres.`),
})

type ReasonValues = z.infer<typeof reasonSchema>

const SKELETON_ROWS = [0, 1, 2]

const INACTIVE_TEXT = 'El alumno ya está inactivo.'
const SCHEDULED_TEXT = 'Ya tiene la baja programada.'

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
  /** Kept here, not in the form: after a conflict the profile is read again and the form goes away. */
  const [actionError, setActionError] = useState<string | null>(null)

  return (
    <section className={screenStyles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Dar de baja a {student.name}
      </h1>
      {actionError && <ActionError text={actionError} />}
      {!student.active ? (
        <Blocked text={INACTIVE_TEXT} profilePath={profilePath} profileState={profileState} />
      ) : student.withdrawalEffectiveDate ? (
        <Blocked
          text={`Ya tiene la baja programada para el ${formatDate(student.withdrawalEffectiveDate)}.`}
          profilePath={profilePath}
          profileState={profileState}
        />
      ) : (
        <WithdrawForm student={student} profileState={profileState} onError={setActionError} />
      )}
    </section>
  )
}

function Blocked({
  text,
  profilePath,
  profileState,
}: {
  text: string
  profilePath: string
  profileState: StudentNavState
}) {
  return (
    <>
      <p className={screenStyles.empty}>{text}</p>
      <Link className={screenStyles.secondaryButton} to={profilePath} state={profileState}>
        Volver a la ficha
      </Link>
    </>
  )
}

function WithdrawForm({
  student,
  profileState,
  onError,
}: {
  student: StudentProfile
  profileState: StudentNavState
  onError: (text: string | null) => void
}) {
  const navigate = useNavigate()
  const online = useOnline()
  const queryClient = useQueryClient()
  const impact = useWithdrawalImpactQuery(student.id)
  const withdraw = useWithdrawStudent(student.id)
  const [confirmingReason, setConfirmingReason] = useState<string | null>(null)
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = useForm<ReasonValues>({ resolver: zodResolver(reasonSchema), defaultValues: { reason: '' } })

  const profilePath = `/students/${student.id}`
  const conflict = impact.error instanceof ApiError && impact.error.status === 409 ? impact.error.code : null
  const alreadyInactive = conflict === 'student_inactive' || conflict === 'status_conflict'
  const alreadyScheduled = conflict === 'withdrawal_scheduled'

  // The profile on screen is old: read it again, and the screen shows the blocked state.
  useEffect(() => {
    if (alreadyScheduled) void queryClient.invalidateQueries({ queryKey: studentDetailKey(student.id) })
  }, [alreadyScheduled, queryClient, student.id])

  function confirm(reason: string) {
    onError(null)
    withdraw.mutate(reason, {
      onSuccess: (result) => {
        const text = result.effectiveDate
          ? `${student.name} tiene la baja programada para el ${formatDate(result.effectiveDate)}.`
          : `${student.name} quedó inactivo.`
        const state: StudentNavState = { ...profileState, notice: { kind: 'success', text } }
        void navigate(profilePath, { replace: true, state })
      },
      onError: (error) => {
        setConfirmingReason(null)
        onError(actionErrorText(error, { byCode: { withdrawal_scheduled: SCHEDULED_TEXT } }))
      },
    })
  }

  if (alreadyInactive || alreadyScheduled) {
    return (
      <Blocked
        text={alreadyInactive ? INACTIVE_TEXT : SCHEDULED_TEXT}
        profilePath={profilePath}
        profileState={profileState}
      />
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
      {impact.data && !impact.data.effectiveDate && <Notice kind="info" text="La baja se aplica ahora." />}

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
          title={withdrawalConfirmTitle(student.name, impact.data, `¿Dar de baja a ${student.name}?`)}
          description={withdrawalConfirmText(impact.data)}
          confirmLabel={withdrawalConfirmLabel(impact.data, 'Sí, dar de baja')}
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
