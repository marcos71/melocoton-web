import type { StudentHome } from '../api/me'
import { formatLongDate, MONTHS } from './format'

/** Texts and rules of the payment screens (CU-16, CU-17). The PWA never computes Al día / Adeuda (RN-12). */

export type PaymentConcept = 'MONTHLY_FEE' | 'DROP_IN_CLASS'
export type PaymentMethod = 'CASH' | 'TRANSFER'
export type PaymentStanding = NonNullable<StudentHome['paymentStanding']>
export type PrepaymentStatus = 'PREPAID' | 'NOT_PREPAID'

/** The largest amount the API accepts: a 32-bit signed integer (D-50). */
export const MAX_AMOUNT = 2147483647

function periodParts(period: string): { year: string; monthName: string } {
  const [year = '', month = '1'] = period.split('-')
  return { year, monthName: MONTHS[Number(month) - 1] ?? '' }
}

/** "noviembre 2026", for the middle of a sentence. */
export function formatPeriod(period: string): string {
  const { year, monthName } = periodParts(period)
  return `${monthName} ${year}`
}

/** "Noviembre 2026", for options and titles. */
export function formatPeriodTitle(period: string): string {
  const text = formatPeriod(period)
  return text.charAt(0).toUpperCase() + text.slice(1)
}

/** "octubre 2026 y noviembre 2026"; with three or more, commas and a last "y". */
export function formatMonthList(periods: readonly string[]): string {
  const names = periods.map(formatPeriod)
  if (names.length <= 1) return names.join('')
  return `${names.slice(0, -1).join(', ')} y ${names[names.length - 1]}`
}

/** "$ 25.000": thousand dots, whatever the browser's locale. */
export function formatAmount(amount: number): string {
  return `$ ${String(Math.trunc(amount)).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
}

export function methodLabel(method: PaymentMethod): string {
  return method === 'CASH' ? 'Efectivo' : 'Transferencia'
}

export function conceptLabel(concept: PaymentConcept): string {
  return concept === 'MONTHLY_FEE' ? 'Mensualidad' : 'Clase suelta'
}

export function standingLabel(standing: PaymentStanding): string {
  return standing === 'UP_TO_DATE' ? 'Al día' : 'Adeuda'
}

type DebtProfile = {
  active: boolean
  enrollmentType: 'MONTHLY' | 'DROP_IN'
  monthlyStartDate?: string | null
  owedMonths: readonly string[]
}

/**
 * The owed months that come from a closed monthly span (DI-175): all of them for a drop-in
 * student, those before the current span's start for a monthly one. An inactive student has none
 * to block, since no action is offered to them.
 */
export function closedSpanDebt(student: DebtProfile): string[] {
  if (!student.active) return []
  if (student.enrollmentType === 'DROP_IN') return [...student.owedMonths]
  const startMonth = student.monthlyStartDate?.slice(0, 7)
  if (!startMonth) return []
  return student.owedMonths.filter((month) => month < startMonth)
}

export function prepaymentLabel(status: PrepaymentStatus): string {
  return status === 'PREPAID' ? 'Con pago previo' : 'Sin pago previo'
}

type DescribedPayment = {
  concept: PaymentConcept
  period?: string | null
  lessonDate?: string | null
}

/** "Mensualidad de noviembre 2026" or "Clase suelta del jueves 12 de noviembre". */
export function paymentDescription(item: DescribedPayment): string {
  if (item.concept === 'MONTHLY_FEE') {
    return item.period ? `Mensualidad de ${formatPeriod(item.period)}` : 'Mensualidad'
  }
  return item.lessonDate ? `Clase suelta del ${formatLongDate(item.lessonDate)}` : 'Clase suelta'
}

/** Whole pesos written with digits and optional "." thousand separators; anything else is null. */
export function parseAmount(text: string): number | null {
  const value = text.trim()
  if (!/^(\d+|\d{1,3}(\.\d{3})+)$/.test(value)) return null
  const amount = Number(value.replaceAll('.', ''))
  if (amount <= 0 || amount > MAX_AMOUNT) return null
  return amount
}

/** True when the text has cents ("25,5", "25.50"); a "." followed by three digits is a thousand separator. */
export function hasCents(text: string): boolean {
  const value = text.trim()
  return /^\d+[.,]\d{1,2}$/.test(value)
}

/** The current month and the `count - 1` before it, newest first, as yyyy-MM. */
export function recentPeriods(today: string, count: number): string[] {
  const [year = 0, month = 1] = today.split('-').map(Number)
  return Array.from({ length: count }, (_, back) => {
    const index = year * 12 + (month - 1) - back
    const y = Math.floor(index / 12)
    const m = (index % 12) + 1
    return `${y}-${String(m).padStart(2, '0')}`
  })
}

/** Classes in the order they happen: by date, then by start time. */
export function byLessonTime(
  a: { lessonDate: string; startTime: string },
  b: { lessonDate: string; startTime: string },
): number {
  return a.lessonDate.localeCompare(b.lessonDate) || a.startTime.localeCompare(b.startTime)
}
