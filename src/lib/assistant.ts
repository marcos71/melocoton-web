import { z } from 'zod'
import type { AssistantUsage, Idea } from '../api/assistant'
import { MONTHS } from './format'

export const QUERY_MAX = 300
export const DEFAULT_IDEA_COUNT = 3
export const IDEA_COUNTS = [1, 2, 3, 4, 5] as const

/** The form's values; the length is checked on the raw text and the query is sent trimmed. */
export const ideasFormSchema = z.object({
  query: z.string().max(QUERY_MAX),
  count: z.number().int().min(1).max(5),
})

export type IdeasFormValues = z.infer<typeof ideasFormSchema>

/**
 * How long a cancelled query can still be running on the API (RNF-22, its worst case): until then
 * a new one would be refused with query_in_progress, so the screen does not offer it.
 */
export const CANCEL_COOLDOWN_MS = 26_000

const TECHNIQUE_LABELS: Record<Idea['technique'], string> = {
  PINCH: 'Pellizco',
  MOLD: 'Molde',
  COIL: 'Chorizitos',
  SLAB: 'Plancha',
  BLOCK: 'Bloque',
}

/** DI-257: the closed list of techniques, as the student reads it. */
export function techniqueLabel(technique: Idea['technique']): string {
  return TECHNIQUE_LABELS[technique]
}

function dateParts(date: string): { month: number; day: number } {
  const [, month = 1, day = 1] = date.split('-').map(Number)
  return { month, day }
}

/** The month the quota belongs to: the one before the renewal day (not the device's clock). */
export function usageMonth(renewsOn: string): string {
  const { month } = dateParts(renewsOn)
  return MONTHS[(month + 10) % 12] ?? ''
}

/** DI-52: "Usaste 4 de 10 consultas de noviembre". */
export function counterText(usage: Pick<AssistantUsage, 'used' | 'limit' | 'renewsOn'>): string {
  return `Usaste ${usage.used} de ${usage.limit} consultas de ${usageMonth(usage.renewsOn)}`
}

/** "Se renuevan el 1 de diciembre." */
export function renewalText(renewsOn: string): string {
  const { month, day } = dateParts(renewsOn)
  return `Se renuevan el ${day} de ${MONTHS[month - 1] ?? ''}.`
}

export function remainingText(remaining: number): string {
  if (remaining <= 0) return 'No te quedan consultas este mes.'
  if (remaining === 1) return 'Te queda 1 consulta este mes.'
  return `Te quedan ${remaining} consultas este mes.`
}

export function queryTooLongText(length: number): string {
  return `La consulta tiene ${length} caracteres; el máximo es ${QUERY_MAX}.`
}

export type BlockReason = 'quota' | 'unavailable' | 'offline' | 'cooldown'

/** Why asking is not possible now, by priority; null when it is. A usage not read yet blocks nothing (the API validates). */
export function blockReason({
  usage,
  online,
  cooldown,
}: {
  usage: Pick<AssistantUsage, 'used' | 'limit' | 'assistantAvailable'> | undefined
  online: boolean
  cooldown: boolean
}): BlockReason | null {
  if (usage && usage.used >= usage.limit) return 'quota'
  if (usage && !usage.assistantAvailable) return 'unavailable'
  if (!online) return 'offline'
  if (cooldown) return 'cooldown'
  return null
}

/** The notice of 10e. After a 429 the usage may say less than the API (its own cap), so it only names the count when it knows it. */
export function quotaNoticeText(
  usage: Pick<AssistantUsage, 'used' | 'limit'> | undefined,
  renewsOn: string | null,
): string {
  const month = renewsOn ? ` de ${usageMonth(renewsOn)}` : ' de este mes'
  if (usage && usage.used >= usage.limit) return `Usaste las ${usage.limit} consultas${month}`
  return `Llegaste al límite de consultas${month}`
}
