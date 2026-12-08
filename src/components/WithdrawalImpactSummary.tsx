import type { WithdrawalImpact } from '../api/withdrawals'
import { formatLessonDate, formatSlot } from '../lib/format'
import { formatMonthList, formatPeriod } from '../lib/payments'
import { workshopToday } from '../lib/workshopTime'
import { ExplainerCard } from './ExplainerCard'

const NOTHING_PENDING = 'No tiene clases ni solicitudes pendientes.'

/** copy pending author (DI-187/DI-192): the paid-month line shown while the withdrawal copy is settled. */
const paidMonthLine = (month: string) => `Ya pagó ${month}.`

function cancelledRows(impact: WithdrawalImpact): string[] {
  const rows: string[] = []
  if (impact.fixedSlot) {
    rows.push(`Su turno fijo (${formatSlot(impact.fixedSlot)}) se libera y se cancelan sus próximas clases.`)
  }
  if (impact.dropInBookings.length > 0) {
    rows.push(`Clases sueltas reservadas: ${impact.dropInBookings.length}.`)
  }
  if (impact.makeupBookings.length > 0) {
    rows.push(`Recuperaciones reservadas: ${impact.makeupBookings.length}.`)
  }
  if (impact.openMakeupRequest) {
    rows.push(`Su solicitud de recuperación del ${formatLessonDate(impact.openMakeupRequest.lessonDate)}.`)
  }
  return rows.length > 0 ? rows : [NOTHING_PENDING]
}

function keptRows(impact: WithdrawalImpact): string[] {
  const rows = ['Sus piezas y sus pagos.']
  if (impact.unfinishedPieces.length > 0) {
    const names = impact.unfinishedPieces.map((piece) => piece.name).join(', ')
    rows.push(`Piezas sin terminar: ${names}. Las pueden seguir trabajando.`)
  }
  if (impact.owedMonths.length > 0) {
    rows.push(`Adeuda ${formatMonthList(impact.owedMonths)}: la deuda se mantiene.`)
  }
  if (impact.currentMonthPaid) {
    rows.push(paidMonthLine(formatPeriod(workshopToday(new Date()).slice(0, 7))))
  }
  return rows
}

/** CU-11 2, 2a, 2b, 2c: what a withdrawal cancels and what it keeps, as two cards (plain text, RNF-24). */
export function WithdrawalImpactSummary({ impact }: { impact: WithdrawalImpact }) {
  return (
    <>
      <ExplainerCard title="Qué se cancela" items={cancelledRows(impact)} />
      <ExplainerCard title="Qué se conserva" items={keptRows(impact)} />
    </>
  )
}
