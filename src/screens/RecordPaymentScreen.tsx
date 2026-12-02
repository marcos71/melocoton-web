import { useEffect, useMemo, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useLocation, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { actionErrorText } from '../api/actionErrors'
import { ApiError, NETWORK_ERROR } from '../api/errors'
import {
  payableItemsKey,
  possibleDuplicateDetails,
  useRecordPayment,
  usePayableItemsQuery,
  usePreviewPayment,
  type ExistingPayment,
  type PaymentPreview,
  type PaymentPreviewRequest,
  type RecordedPayment,
} from '../api/payments'
import { studentDirectoryRootKey, useStudentDirectoryQuery, useStudentQuery } from '../api/students'
import { useBackTarget } from '../layout/backTarget'
import { fichaFromState } from '../lib/navState'
import { byLessonTime } from '../lib/payments'
import { useOnline } from '../lib/useOnline'
import { workshopToday } from '../lib/workshopTime'
import {
  buildPaymentSchema,
  paymentDefaults,
  toPaymentRequest,
  type PaymentFormValues,
} from './recordPaymentValues'
import { RecordPaymentForm } from './RecordPaymentForm'
import { DoneStep, DuplicateStep, SummaryStep } from './RecordPaymentSteps'

type Summary = PaymentPreview['summary']

/** Where the person is in CU-16: the form, the duplicate warning, the summary or the saved payment. */
type Step =
  | { kind: 'form' }
  | { kind: 'duplicate'; request: PaymentPreviewRequest; summary: Summary; existing: ExistingPayment | null; message: string }
  | { kind: 'summary'; request: PaymentPreviewRequest; summary: Summary; acknowledged: ExistingPayment | null; confirmDuplicate: boolean }
  | { kind: 'done'; recorded: RecordedPayment; summary: Summary }

const SAVE_TIMEOUT_TEXT =
  'La API tardó demasiado. No sabemos si se guardó: revisá la lista de Pagos antes de intentar de nuevo.'
const PREVIEW_TIMEOUT_TEXT =
  'La API tardó demasiado en responder. No se guardó nada: probá de nuevo.'

/** The month or class chosen is no longer payable: the payable items are read again (DI-127). */
const PAYABLE_CODES = new Set(['future_period', 'period_not_payable', 'booking_not_payable'])
const STUDENT_GONE_CODES = new Set(['student_inactive', 'not_found'])

function parseStudent(raw: string | null): number | null {
  return raw !== null && /^[1-9]\d{0,14}$/.test(raw) ? Number(raw) : null
}

/** CU-16, RF-34, RF-35, RN-06, D-49, DI-22, DI-127, DI-128, DI-134: record a payment in three steps. */
export function RecordPaymentScreen() {
  const location = useLocation()
  const [params] = useSearchParams()
  const queryClient = useQueryClient()
  const online = useOnline()
  const [today] = useState(() => workshopToday(new Date()))
  const schema = useMemo(() => buildPaymentSchema(today), [today])
  const form = useForm<PaymentFormValues>({
    resolver: zodResolver(schema),
    defaultValues: paymentDefaults(today),
  })
  const { setValue, getValues, control, reset } = form
  const [step, setStep] = useState<Step>({ kind: 'form' })
  const [apiError, setApiError] = useState<string | null>(null)

  const from = fichaFromState(location.state)
  const fromStudent = useStudentQuery(from === null ? Number.NaN : Number(from.split('/')[2]))
  useBackTarget(
    from === null
      ? { to: '/payments', label: 'Pagos' }
      : { to: from, label: fromStudent.data ? `Ficha de ${fromStudent.data.name}` : 'Ficha' },
  )

  const directory = useStudentDirectoryQuery('ACTIVE')
  const studentId = useWatch({ control, name: 'studentId' })
  const payable = usePayableItemsQuery(studentId ?? null)
  const preview = usePreviewPayment()
  const record = useRecordPayment()
  const saving = useRef(false)

  // `?student=` chooses the student once, when the list of active students arrives.
  const preselected = useRef(false)
  const requested = parseStudent(params.get('student'))
  useEffect(() => {
    if (preselected.current || !directory.data) return
    preselected.current = true
    if (requested !== null && directory.data.some((student) => student.id === requested)) {
      setValue('studentId', requested)
    }
  }, [directory.data, requested, setValue])

  // The payable items of a student set the concept, month and class once; later reads never overwrite the choice.
  const defaultedFor = useRef<number | null>(null)
  useEffect(() => {
    if (studentId === undefined || !payable.data || defaultedFor.current === studentId) return
    defaultedFor.current = studentId
    const { periods, dropInBookings } = payable.data
    const oldestUnpaid = [...dropInBookings]
      .sort(byLessonTime)
      .find((booking) => booking.prepaymentStatus === 'NOT_PREPAID')
    setValue(
      'concept',
      periods.length > 0 ? 'MONTHLY_FEE' : dropInBookings.length > 0 ? 'DROP_IN_CLASS' : undefined,
    )
    setValue('period', periods[0]?.period ?? '')
    setValue('bookingId', oldestUnpaid ? String(oldestUnpaid.id) : '')
  }, [studentId, payable.data, setValue])

  function onStudentChange() {
    defaultedFor.current = null
    setValue('concept', undefined)
    setValue('period', '')
    setValue('bookingId', '')
    setApiError(null)
  }

  function handleError(error: unknown, timeoutText: string) {
    setApiError(actionErrorText(error, { onTimeout: timeoutText }))
    if (!(error instanceof ApiError)) return
    const chosen = getValues('studentId')
    if (PAYABLE_CODES.has(error.code)) {
      if (chosen !== undefined) void queryClient.invalidateQueries({ queryKey: payableItemsKey(chosen) })
      setValue(error.code === 'booking_not_payable' ? 'bookingId' : 'period', '')
      setStep({ kind: 'form' })
    } else if (STUDENT_GONE_CODES.has(error.code)) {
      void queryClient.invalidateQueries({ queryKey: studentDirectoryRootKey })
      setValue('studentId', undefined)
      onStudentChange()
      setApiError(actionErrorText(error))
      setStep({ kind: 'form' })
    }
  }

  async function onReview(values: PaymentFormValues) {
    const request = toPaymentRequest(values)
    if (!request) return
    setApiError(null)
    try {
      const result = await preview.mutateAsync(request)
      const warning = result.warnings.find((item) => item.code === 'possible_duplicate')
      setStep(
        warning
          ? {
              kind: 'duplicate',
              request,
              summary: result.summary,
              existing: possibleDuplicateDetails(warning.details),
              message: warning.message,
            }
          : {
              kind: 'summary',
              request,
              summary: result.summary,
              acknowledged: null,
              confirmDuplicate: false,
            },
      )
    } catch (error) {
      handleError(error, PREVIEW_TIMEOUT_TEXT)
    }
  }

  async function onConfirm(current: Extract<Step, { kind: 'summary' }>) {
    // A ref, not `record.isPending`: the latter only changes on a later render, so a second fast tap would get through.
    if (saving.current) return
    saving.current = true
    setApiError(null)
    try {
      const recorded = await record.mutateAsync({
        ...current.request,
        confirmDuplicate: current.confirmDuplicate,
      })
      setStep({ kind: 'done', recorded, summary: current.summary })
    } catch (error) {
      if (error instanceof ApiError && error.code === NETWORK_ERROR && error.reason === 'timeout') {
        // It may have been saved: the retry no longer confirms the duplicate, so the API says so if it was (RN-06).
        setStep({ ...current, confirmDuplicate: false })
      }
      if (error instanceof ApiError && error.code === 'possible_duplicate') {
        setStep({
          kind: 'duplicate',
          request: current.request,
          summary: current.summary,
          existing: possibleDuplicateDetails(error.details),
          message: error.message,
        })
        return
      }
      handleError(error, SAVE_TIMEOUT_TEXT)
    } finally {
      saving.current = false
    }
  }

  function backToForm() {
    setApiError(null)
    setStep({ kind: 'form' })
  }

  function startAnother() {
    reset(paymentDefaults(today))
    defaultedFor.current = null
    backToForm()
  }

  const cancelTo = from ?? '/payments'

  switch (step.kind) {
    case 'form':
      return (
        <RecordPaymentForm
          form={form}
          today={today}
          students={directory}
          payable={payable}
          online={online}
          pending={preview.isPending}
          apiError={apiError}
          cancelTo={cancelTo}
          onStudentChange={onStudentChange}
          onSubmit={onReview}
        />
      )
    case 'duplicate':
      return (
        <DuplicateStep
          summary={step.summary}
          existing={step.existing}
          message={step.message}
          onReview={backToForm}
          onContinue={() =>
            setStep({
              kind: 'summary',
              request: step.request,
              summary: step.summary,
              acknowledged: step.existing,
              confirmDuplicate: true,
            })
          }
        />
      )
    case 'summary':
      return (
        <SummaryStep
          summary={step.summary}
          acknowledged={step.acknowledged}
          pending={record.isPending}
          online={online}
          apiError={apiError}
          onConfirm={() => void onConfirm(step)}
          onBack={backToForm}
        />
      )
    case 'done':
      return <DoneStep recorded={step.recorded} summary={step.summary} onAnother={startAnother} />
  }
}
