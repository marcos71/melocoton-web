import { Controller, useWatch, type UseFormReturn } from 'react-hook-form'
import { Link } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import type { PayableItems } from '../api/payments'
import type { StudentDirectoryEntry } from '../api/students'
import { DisabledReason } from '../components/DisabledReason'
import { Notice } from '../components/Notice'
import { QueryError } from '../components/QueryError'
import { RadioCardGroup, type RadioCardOption } from '../components/RadioCardGroup'
import { SelectField } from '../components/SelectField'
import { StudentPicker } from '../components/StudentPicker'
import { TextField } from '../components/TextField'
import { formatLessonDate } from '../lib/format'
import {
  byLessonTime,
  formatMonthList,
  formatPeriodTitle,
  methodLabel,
  prepaymentLabel,
} from '../lib/payments'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import styles from './Payments.module.css'
import type { PaymentFormValues } from './recordPaymentValues'
import { OFFLINE_REASON } from './RecordPaymentSteps'
import screenStyles from './Screen.module.css'

type Read<T> = {
  data: T | undefined
  isPending: boolean
  isError: boolean
  isFetching: boolean
  error: unknown
  refetch: () => unknown
}

type RecordPaymentFormProps = {
  form: UseFormReturn<PaymentFormValues>
  today: string
  students: Read<StudentDirectoryEntry[]>
  payable: Read<PayableItems>
  online: boolean
  pending: boolean
  apiError: string | null
  cancelTo: string
  onStudentChange: (id: number | null) => void
  onSubmit: (values: PaymentFormValues) => Promise<void>
}

const METHOD_OPTIONS: RadioCardOption<'CASH' | 'TRANSFER'>[] = [
  { value: 'CASH', label: methodLabel('CASH') },
  { value: 'TRANSFER', label: methodLabel('TRANSFER') },
]

/** 8a, 8b and 8f, CU-16 step 1: the fields of a payment; what can be charged comes from the API (DI-127). */
export function RecordPaymentForm({
  form,
  today,
  students,
  payable,
  online,
  pending,
  apiError,
  cancelTo,
  onStudentChange,
  onSubmit,
}: RecordPaymentFormProps) {
  const headingRef = useHeadingFocus()
  const {
    control,
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = form
  const studentId = useWatch({ control, name: 'studentId' })
  const concept = useWatch({ control, name: 'concept' })

  const noActiveStudents = students.data !== undefined && students.data.length === 0
  const student = students.data?.find((entry) => entry.id === studentId)
  const items = payable.data
  const loadingItems = studentId !== undefined && payable.isPending
  const itemsFailed = studentId !== undefined && !loadingItems && payable.isError
  const nothingToCharge =
    items !== undefined && items.periods.length === 0 && items.dropInBookings.length === 0
  const isDropIn = items?.enrollmentType === 'DROP_IN'
  const messages = Object.values(errors).flatMap((error) => (error?.message ? [error.message] : []))

  const owedPeriods = items?.periods.filter((period) => period.owed).map((period) => period.period) ?? []
  const bookings = [...(items?.dropInBookings ?? [])].sort(byLessonTime)
  // The API does not say why the list of periods is empty (paid up, or a start date next month,
  // DI-58), so for a monthly student the text must not guess.
  const monthlyReason = isDropIn
    ? 'Es alumno de clase suelta: no paga mensualidad.'
    : 'No hay meses para cobrar ahora. Los meses futuros no se cobran.'

  const conceptOptions: RadioCardOption<'MONTHLY_FEE' | 'DROP_IN_CLASS'>[] = [
    {
      value: 'MONTHLY_FEE',
      label: 'Mensualidad',
      ...(items && items.periods.length === 0 ? { unavailableReason: monthlyReason } : {}),
    },
    {
      value: 'DROP_IN_CLASS',
      label: 'Clase suelta',
      ...(items && items.dropInBookings.length === 0
        ? { unavailableReason: 'No tiene clases sueltas para pagar.' }
        : {}),
    },
  ]

  const busy = isSubmitting || pending

  return (
    <section className={styles.page}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Registrar pago
      </h1>
      <Notice
        kind="info"
        text="Un pago es definitivo: una vez guardado no se puede editar ni eliminar. Revisalo antes de confirmar."
      />

      <form className={screenStyles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
        {noActiveStudents ? (
          <p className={screenStyles.notice}>No hay alumnos activos.</p>
        ) : (
          <Controller
            control={control}
            name="studentId"
            render={({ field, fieldState }) => (
              <StudentPicker
                ref={field.ref}
                label="Alumno"
                placeholder="Elegí un alumno"
                students={students.data}
                state={students.isPending ? 'loading' : students.isError ? 'error' : 'ready'}
                onRetry={() => void students.refetch()}
                value={field.value ?? null}
                onChange={(id) => {
                  field.onChange(id ?? undefined)
                  field.onBlur()
                  onStudentChange(id)
                }}
                error={fieldState.error?.message}
              />
            )}
          />
        )}

        {loadingItems && <p role="status">Cargando qué puede pagar…</p>}
        {itemsFailed && (
          <QueryError
            title="No pudimos cargar qué puede pagar"
            reason={readErrorText(payable.error)}
            onRetry={() => void payable.refetch()}
            retrying={payable.isFetching}
          />
        )}

        {items && nothingToCharge && student && (
          <Notice
            kind="info"
            text={`No hay nada para cobrarle a ${student.name} ahora.`}
            {...(isDropIn && studentId !== undefined
              ? { link: { to: `/students/${studentId}/drop-in/new`, label: 'Anotar clase suelta' } }
              : {})}
          />
        )}

        {items && !nothingToCharge && (
          <>
            <Controller
              control={control}
              name="concept"
              render={({ field }) => (
                <RadioCardGroup
                  legend="Concepto"
                  value={field.value ?? null}
                  onChange={field.onChange}
                  options={conceptOptions}
                />
              )}
            />

            {concept === 'MONTHLY_FEE' && (
              <Controller
                control={control}
                name="period"
                render={({ field, fieldState }) => (
                  <SelectField
                    label="Mes que paga"
                    hint={
                      owedPeriods.length > 0
                        ? `Adeuda ${formatMonthList(owedPeriods)}. Se ofrecen los meses adeudados y el mes en curso.`
                        : 'No adeuda meses: se ofrece el mes en curso.'
                    }
                    value={field.value}
                    onChange={(event) => field.onChange(event.target.value)}
                    error={fieldState.error?.message}
                  >
                    {field.value === '' && <option value="">Elegí el mes</option>}
                    {items.periods.map((period) => (
                      <option key={period.period} value={period.period}>
                        {formatPeriodTitle(period.period)}
                        {period.owed ? ' (adeudado)' : ''}
                      </option>
                    ))}
                  </SelectField>
                )}
              />
            )}

            {concept === 'DROP_IN_CLASS' && (
              <Controller
                control={control}
                name="bookingId"
                render={({ field, fieldState }) => (
                  <RadioCardGroup
                    legend="Clase que paga"
                    hint="Al guardar, esa clase pasa a Con pago previo."
                    value={field.value === '' ? null : field.value}
                    onChange={field.onChange}
                    error={fieldState.error?.message}
                    options={bookings.map((booking) => ({
                      value: String(booking.id),
                      label: `${formatLessonDate(booking.lessonDate)} · ${booking.startTime}`,
                      description: prepaymentLabel(booking.prepaymentStatus),
                    }))}
                  />
                )}
              />
            )}
          </>
        )}

        <TextField
          label="Monto"
          hint="En pesos, sin centavos."
          inputMode="numeric"
          autoComplete="off"
          error={errors.amount?.message}
          {...register('amount')}
        />
        <TextField
          label="Fecha de pago"
          type="date"
          max={today}
          error={errors.paidOn?.message}
          {...register('paidOn')}
        />
        <Controller
          control={control}
          name="method"
          render={({ field }) => (
            <RadioCardGroup
              legend="Medio"
              value={field.value}
              onChange={field.onChange}
              options={METHOD_OPTIONS}
            />
          )}
        />

        {messages.length > 0 && (
          <Notice
            kind="error"
            text={`Revisá ${messages.length} ${messages.length === 1 ? 'dato' : 'datos'}.`}
            items={messages}
          />
        )}
        {apiError && (
          <p role="alert" className={screenStyles.alert}>
            <strong>Error:</strong> {apiError}
          </p>
        )}

        <div className={screenStyles.actions}>
          {!online ? (
            <DisabledReason primary label="Revisar pago" reason={OFFLINE_REASON} />
          ) : noActiveStudents ? (
            <DisabledReason primary label="Revisar pago" reason="No hay alumnos activos." />
          ) : nothingToCharge ? (
            <DisabledReason primary label="Revisar pago" reason="No hay nada para cobrar." />
          ) : (
            <button type="submit" className={screenStyles.button} disabled={busy}>
              {busy ? 'Revisando…' : 'Revisar pago'}
            </button>
          )}
          <Link className={screenStyles.secondaryButton} to={cancelTo}>
            Cancelar
          </Link>
        </div>
      </form>
    </section>
  )
}
