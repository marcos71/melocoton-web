import { z } from 'zod'
import type { Settings, UpdateSettingsRequest } from '../api/settings'

/** What the form holds: every field as text. The deadline is in days; the API keeps hours. */
export type SettingsFormValues = {
  paymentDueDay: string
  absenceMaxAgeMonths: string
  counterProposalDays: string
  makeupHorizonDays: string
}

type FieldName = keyof SettingsFormValues

const HOURS_PER_DAY = 24
const MIN_DEADLINE_DAYS = 1
const MAX_DEADLINE_DAYS = 7

const WHOLE_NUMBER = /^\d+$/

/** The deadline in whole days, within what the form accepts (a value set outside the screen is rounded). */
function deadlineDays(hours: number): number {
  return Math.min(MAX_DEADLINE_DAYS, Math.max(MIN_DEADLINE_DAYS, Math.round(hours / HOURS_PER_DAY)))
}

/** RF-54, DI-209: the loaded parameters as the form shows them. */
export function toFormValues(settings: Settings): SettingsFormValues {
  return {
    paymentDueDay: String(settings.paymentDueDay),
    absenceMaxAgeMonths: String(settings.absenceMaxAgeMonths),
    counterProposalDays: String(deadlineDays(settings.counterProposalTtlHours)),
    makeupHorizonDays: String(settings.makeupHorizonDays),
  }
}

/** Explains the rounding when the stored deadline is not a whole number of days; `null` otherwise. */
export function counterProposalHint(settings: Settings): string | null {
  const hours = settings.counterProposalTtlHours
  if (hours % HOURS_PER_DAY === 0) return null
  return `Ahora es de ${hours} horas. Si lo cambiás, queda en días enteros.`
}

function wholeNumberField(max: number) {
  return z
    .string()
    .trim()
    .min(1, 'Ingresá un valor.')
    .refine((text) => WHOLE_NUMBER.test(text) && Number(text) >= 1 && Number(text) <= max, {
      message: `Tiene que ser un número entero del 1 al ${max}.`,
    })
}

/** CU-20 3a: every parameter is a whole number inside its range. */
export const settingsSchema = z.object({
  paymentDueDay: wholeNumberField(31),
  absenceMaxAgeMonths: wholeNumberField(12),
  counterProposalDays: wholeNumberField(MAX_DEADLINE_DAYS),
  makeupHorizonDays: wholeNumberField(180),
})

const FIELDS: FieldName[] = ['paymentDueDay', 'absenceMaxAgeMonths', 'counterProposalDays', 'makeupHorizonDays']

/** The text as a number, or `null` when it is not a whole number. */
function parsed(text: string): number | null {
  const trimmed = text.trim()
  return WHOLE_NUMBER.test(trimmed) ? Number(trimmed) : null
}

function differs(initial: SettingsFormValues, values: SettingsFormValues, field: FieldName): boolean {
  const next = parsed(values[field])
  // Not a number (empty, "abc"): count it as a change so the button is offered and the form explains the error.
  return next === null || next !== parsed(initial[field])
}

/** Whether any field differs from what was loaded; "05" against "5" is not a change. */
export function hasChanges(initial: SettingsFormValues, values: SettingsFormValues): boolean {
  return FIELDS.some((field) => differs(initial, values, field))
}

/** The request with only the fields that changed. Call it with validated values. */
export function settingsChange(
  initial: SettingsFormValues,
  values: SettingsFormValues,
): UpdateSettingsRequest {
  const change: UpdateSettingsRequest = {}
  for (const field of FIELDS) {
    if (!differs(initial, values, field)) continue
    const value = parsed(values[field])
    if (value === null) continue
    if (field === 'counterProposalDays') change.counterProposalTtlHours = value * HOURS_PER_DAY
    else change[field] = value
  }
  return change
}

/** DI-197, DI-211: what the change touches beyond the new value, in the order the dialog shows it. */
export function settingsWarnings(current: Settings, change: UpdateSettingsRequest): string[] {
  const warnings: string[] = []
  if (change.absenceMaxAgeMonths != null) {
    warnings.push(
      'el plazo nuevo también vale para las ausencias que todavía no vencieron. Las que ya figuran como No recuperable no vuelven.',
    )
  }
  if (change.paymentDueDay != null && change.paymentDueDay < current.paymentDueDay) {
    warnings.push('si el día nuevo ya pasó este mes, quien no pagó el mes pasa a Adeuda ahora.')
  }
  return warnings
}
