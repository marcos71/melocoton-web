import { z } from 'zod'
import type { PaymentPreviewRequest } from '../api/payments'
import { hasCents, parseAmount } from '../lib/payments'

/** The fields of "Registrar pago" (CU-16 step 1). Selects and radios hold text; "" means not chosen. */
export function buildPaymentSchema(today: string) {
  return z
    .object({
      studentId: z.number().optional(),
      concept: z.enum(['MONTHLY_FEE', 'DROP_IN_CLASS']).optional(),
      period: z.string(),
      bookingId: z.string(),
      amount: z.string(),
      paidOn: z.string(),
      method: z.enum(['CASH', 'TRANSFER']),
    })
    .superRefine((values, context) => {
      const fail = (path: string, message: string) =>
        context.addIssue({ code: 'custom', path: [path], message })

      if (values.studentId === undefined) fail('studentId', 'Elegí un alumno.')
      else if (values.concept === 'MONTHLY_FEE' && values.period === '') fail('period', 'Elegí el mes.')
      else if (values.concept === 'DROP_IN_CLASS' && values.bookingId === '') {
        fail('bookingId', 'Elegí la clase.')
      }

      if (hasCents(values.amount)) fail('amount', 'Sin centavos: ingresá un número entero.')
      else if (parseAmount(values.amount) === null) fail('amount', 'Ingresá un monto mayor a 0.')

      if (!/^\d{4}-\d{2}-\d{2}$/.test(values.paidOn)) fail('paidOn', 'Ingresá la fecha de pago.')
      else if (values.paidOn > today) fail('paidOn', 'La fecha no puede ser posterior a hoy.')
    })
}

export type PaymentFormValues = z.infer<ReturnType<typeof buildPaymentSchema>>

export const EMPTY_PAYMENT_VALUES = {
  studentId: undefined,
  concept: undefined,
  period: '',
  bookingId: '',
  amount: '',
  method: 'CASH',
} as const

export function paymentDefaults(today: string): PaymentFormValues {
  return { ...EMPTY_PAYMENT_VALUES, paidOn: today }
}

/** The request of the preview and of the save: a monthly fee has only `period`, a class only `bookingId` (D-49). */
export function toPaymentRequest(values: PaymentFormValues): PaymentPreviewRequest | null {
  const amount = parseAmount(values.amount)
  if (values.studentId === undefined || values.concept === undefined || amount === null) return null
  const base = {
    studentId: values.studentId,
    concept: values.concept,
    amount,
    paidOn: values.paidOn,
    method: values.method,
  }
  if (values.concept === 'MONTHLY_FEE') return { ...base, period: values.period }
  const bookingId = Number(values.bookingId)
  return Number.isInteger(bookingId) && bookingId > 0 ? { ...base, bookingId } : null
}
