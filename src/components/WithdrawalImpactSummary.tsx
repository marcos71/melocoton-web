import type { WithdrawalImpact } from '../api/withdrawals'
import { bookingTypeLabel, formatDate, formatLessonDate, formatSlot } from '../lib/format'
import { formatMonthList } from '../lib/payments'
import { lastDayBefore } from '../lib/withdrawals'
import { ExplainerCard } from './ExplainerCard'
import { Notice } from './Notice'

const NOTHING_PENDING = 'No tiene clases ni solicitudes pendientes.'

function cancelledRows(impact: WithdrawalImpact): string[] {
  const rows: string[] = []
  if (impact.fixedSlot) {
    const classes = impact.effectiveDate ? 'sus clases desde esa fecha' : 'sus próximas clases'
    rows.push(`Su turno fijo (${formatSlot(impact.fixedSlot)}) se libera y se cancelan ${classes}.`)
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
  return rows
}

/** DI-187: the lessons before the effective date, which the student still attends. */
function stillAttendingRows(impact: WithdrawalImpact): string[] {
  const rows = impact.keptBookings.map(
    (booking) =>
      `${formatLessonDate(booking.lessonDate)} · ${booking.startTime} · ${bookingTypeLabel(booking.type)}`,
  )
  if (impact.keptMakeupRequest) {
    rows.push(`Su solicitud de recuperación del ${formatDate(impact.keptMakeupRequest.lessonDate)} sigue abierta.`)
  }
  return rows
}

/**
 * CU-11 2, 2a, 2b, 2c: what a withdrawal cancels and what it keeps, as cards (plain text, RNF-24).
 * DI-187: when it is scheduled, a notice and the card of what the student still attends come first.
 */
export function WithdrawalImpactSummary({ impact }: { impact: WithdrawalImpact }) {
  const { effectiveDate } = impact
  const stillAttending = effectiveDate ? stillAttendingRows(impact) : []
  return (
    <>
      {effectiveDate && (
        <Notice
          kind="info"
          text={`Tiene el mes pago: la baja se programa para el ${formatDate(effectiveDate)}. Viene a sus clases hasta el ${formatDate(lastDayBefore(effectiveDate))}.`}
        />
      )}
      {effectiveDate && stillAttending.length > 0 && (
        <ExplainerCard title={`Sigue hasta el ${formatDate(lastDayBefore(effectiveDate))}`} items={stillAttending} />
      )}
      <ExplainerCard
        title={effectiveDate ? `Qué se cancela desde el ${formatDate(effectiveDate)}` : 'Qué se cancela'}
        items={cancelledRows(impact)}
      />
      <ExplainerCard title="Qué se conserva" items={keptRows(impact)} />
    </>
  )
}
