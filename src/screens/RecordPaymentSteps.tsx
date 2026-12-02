import { Link } from 'react-router'
import type { ExistingPayment, PaymentPreview, RecordedPayment } from '../api/payments'
import { DisabledReason } from '../components/DisabledReason'
import { Notice } from '../components/Notice'
import { formatDate, formatLongDate } from '../lib/format'
import {
  conceptLabel,
  formatAmount,
  formatMonthList,
  formatPeriod,
  formatPeriodTitle,
  methodLabel,
} from '../lib/payments'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import styles from './Payments.module.css'
import screenStyles from './Screen.module.css'

type Summary = PaymentPreview['summary']

export const OFFLINE_REASON = 'Sin conexión: conectate para registrar el pago.'

function lessonText(summary: Summary): string {
  const date = summary.lessonDate ? formatLongDate(summary.lessonDate) : ''
  return summary.startTime ? `${date} ${summary.startTime}` : date
}

function duplicateText(summary: Summary, existing: ExistingPayment): string {
  const what =
    summary.concept === 'MONTHLY_FEE' && summary.period
      ? `una mensualidad de ${formatPeriod(summary.period)}`
      : `un pago de la clase del ${summary.lessonDate ? formatLongDate(summary.lessonDate) : 'alumno'}`
  return (
    `Ya hay ${what} para ${summary.studentName}, registrada el ${formatDate(existing.paidOn)} ` +
    `(${formatAmount(existing.amount)}, ${methodLabel(existing.method).toLowerCase()}). ` +
    '¿Querés registrar otra igual?'
  )
}

type DuplicateStepProps = {
  summary: Summary
  /** Null when the API sent no readable details: its own message is shown instead. */
  existing: ExistingPayment | null
  message: string
  onReview: () => void
  onContinue: () => void
}

/** 8c, CU-16 4a: a payment of the same month or class already exists (DI-114). */
export function DuplicateStep({ summary, existing, message, onReview, onContinue }: DuplicateStepProps) {
  const headingRef = useHeadingFocus()
  return (
    <section className={styles.page}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Posible pago repetido
      </h1>
      <Notice kind="warning" text={existing ? duplicateText(summary, existing) : message} />
      <div className={styles.pair}>
        <button type="button" className={screenStyles.button} onClick={onReview}>
          Volver y revisar
        </button>
        <button type="button" className={screenStyles.secondaryButton} onClick={onContinue}>
          Seguir de todos modos
        </button>
      </div>
    </section>
  )
}

function SummaryRows({ summary }: { summary: Summary }) {
  return (
    <>
      <dt>Alumno</dt>
      <dd>{summary.studentName}</dd>
      <dt>Concepto</dt>
      <dd>{conceptLabel(summary.concept)}</dd>
      {summary.concept === 'MONTHLY_FEE' && summary.period ? (
        <>
          <dt>Mes</dt>
          <dd>{formatPeriodTitle(summary.period)}</dd>
        </>
      ) : (
        <>
          <dt>Clase</dt>
          <dd>{lessonText(summary)}</dd>
        </>
      )}
      <dt>Monto informativo</dt>
      <dd>{formatAmount(summary.amount)}</dd>
      <dt>Fecha</dt>
      <dd>{formatDate(summary.paidOn)}</dd>
      <dt>Medio</dt>
      <dd>{methodLabel(summary.method)}</dd>
    </>
  )
}

type SummaryStepProps = {
  summary: Summary
  /** The payment the person chose to repeat, when the duplicate was acknowledged. */
  acknowledged: ExistingPayment | null
  pending: boolean
  online: boolean
  apiError: string | null
  onConfirm: () => void
  onBack: () => void
}

/**
 * 8d and 8g, CU-16 step 5: the last look before the payment becomes final (RN-06, DI-128).
 * No "Cancelar" (DI-137): the app bar leaves the flow, "Volver y corregir" keeps the values.
 */
export function SummaryStep({
  summary,
  acknowledged,
  pending,
  online,
  apiError,
  onConfirm,
  onBack,
}: SummaryStepProps) {
  const headingRef = useHeadingFocus()
  return (
    <section className={styles.page}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Confirmar pago
      </h1>
      <p className={styles.plain}>Revisá antes de guardar</p>
      <dl className={styles.data}>
        <SummaryRows summary={summary} />
      </dl>
      {acknowledged && (
        <p className={styles.plain}>
          Ya hay otro pago igual, registrado el {formatDate(acknowledged.paidOn)}.
        </p>
      )}
      <Notice
        kind="warning"
        text="Esto es definitivo: no se puede editar, eliminar ni anular. Si algo está mal, corregilo antes de guardar."
      />
      {apiError && (
        <p role="alert" className={screenStyles.alert}>
          <strong>Error:</strong> {apiError}
        </p>
      )}
      <div className={screenStyles.actions}>
        {online ? (
          <button type="button" className={screenStyles.button} disabled={pending} onClick={onConfirm}>
            {pending ? 'Guardando…' : 'Confirmar y guardar'}
          </button>
        ) : (
          <DisabledReason primary label="Confirmar y guardar" reason={OFFLINE_REASON} />
        )}
        <button type="button" className={screenStyles.secondaryButton} disabled={pending} onClick={onBack}>
          Volver y corregir
        </button>
      </div>
      {pending && <p role="status">Guardando el pago. No cierres esta pantalla.</p>}
    </section>
  )
}

function doneText(recorded: RecordedPayment, summary: Summary): string {
  if (recorded.paymentStanding === 'UP_TO_DATE') return `${summary.studentName} figura Al día.`
  if (recorded.paymentStanding === 'IN_ARREARS') {
    return `${summary.studentName} figura Adeuda: ${formatMonthList(recorded.owedMonths)}.`
  }
  if (recorded.prepaymentStatus === 'PREPAID' && summary.lessonDate) {
    return `La clase del ${formatLongDate(summary.lessonDate)} figura Con pago previo.`
  }
  return `Registramos el pago de ${summary.studentName}.`
}

type DoneStepProps = {
  recorded: RecordedPayment
  summary: Summary
  onAnother: () => void
}

/** 8e, CU-16 step 6: the payment is saved and the new standing is shown (DI-128: one warning only). */
export function DoneStep({ recorded, summary, onAnother }: DoneStepProps) {
  const headingRef = useHeadingFocus()
  const { payment } = recorded
  return (
    <section className={styles.page}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Pago registrado
      </h1>
      <Notice kind="success" text={doneText(recorded, summary)} />
      <dl className={styles.data}>
        <dt>Concepto</dt>
        <dd>{conceptLabel(payment.concept)}</dd>
        <dt>Monto</dt>
        <dd>{formatAmount(payment.amount)}</dd>
        <dt>Fecha</dt>
        <dd>{formatDate(payment.paidOn)}</dd>
        <dt>Medio</dt>
        <dd>{methodLabel(payment.method)}</dd>
      </dl>
      <div className={styles.pair}>
        <button type="button" className={screenStyles.secondaryButton} onClick={onAnother}>
          Registrar otro pago
        </button>
        <Link className={screenStyles.button} to="/payments">
          Volver a Pagos
        </Link>
      </div>
    </section>
  )
}
