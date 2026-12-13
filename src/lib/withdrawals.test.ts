import { describe, expect, it } from 'vitest'
import type { WithdrawalImpact } from '../api/withdrawals'
import { busyImpact, withdrawalImpact } from '../screens/withdrawalFixtures'
import {
  joinSpanish,
  withdrawalSummaryText,
  lastDayBefore,
  scheduledReason,
  withdrawalConfirmLabel,
  withdrawalConfirmText,
  withdrawalConfirmTitle,
} from './withdrawals'

const asImpact = (impact: unknown) => impact as WithdrawalImpact

describe('joinSpanish', () => {
  it('joins one, two and three parts', () => {
    expect(joinSpanish(['a'])).toBe('a')
    expect(joinSpanish(['a', 'b'])).toBe('a y b')
    expect(joinSpanish(['a', 'b', 'c'])).toBe('a, b y c')
  })
})

describe('withdrawalConfirmText (CU-11, RF-21)', () => {
  it('lists every consequence when everything applies', () => {
    expect(withdrawalConfirmText(asImpact(busyImpact()))).toBe(
      'Queda inactivo ahora: se libera su turno fijo, se cancelan sus próximas clases y se cancela su solicitud de recuperación. Para que vuelva, hay que reactivarlo.',
    )
  })

  it('mentions only the classes when there is just a drop-in booking', () => {
    const impact = withdrawalImpact({ dropInBookings: [{ id: 1 }] })
    expect(withdrawalConfirmText(asImpact(impact))).toBe(
      'Queda inactivo ahora: se cancelan sus próximas clases. Para que vuelva, hay que reactivarlo.',
    )
  })

  it('mentions only the request when there is just an open request', () => {
    const impact = withdrawalImpact({ openMakeupRequest: { requestId: 9, lessonDate: '2026-12-03', slotId: 3 } })
    expect(withdrawalConfirmText(asImpact(impact))).toBe(
      'Queda inactivo ahora: se cancela su solicitud de recuperación. Para que vuelva, hay que reactivarlo.',
    )
  })

  it('has no detail when nothing applies', () => {
    expect(withdrawalConfirmText(asImpact(withdrawalImpact()))).toBe(
      'Queda inactivo ahora. Para que vuelva, hay que reactivarlo.',
    )
  })

  it('never contains a digit', () => {
    expect(withdrawalConfirmText(asImpact(busyImpact()))).not.toMatch(/\d/)
  })
})

describe('lastDayBefore (DI-187)', () => {
  it('gives the day before, across months and years', () => {
    expect(lastDayBefore('2027-03-01')).toBe('2027-02-28')
    expect(lastDayBefore('2027-01-01')).toBe('2026-12-31')
    expect(lastDayBefore('2028-03-01')).toBe('2028-02-29')
  })
})

describe('scheduledReason (DI-187)', () => {
  it('writes the date and what is blocked', () => {
    expect(scheduledReason('2026-12-01', 'no se puede cambiar su turno fijo')).toBe(
      'Tiene la baja programada para el 1 de dic de 2026: no se puede cambiar su turno fijo.',
    )
  })
})

describe('scheduled withdrawal dialog (DI-187, RF-21)', () => {
  const scheduled = (overrides: Record<string, unknown> = {}) =>
    asImpact(busyImpact({ effectiveDate: '2026-12-01', ...overrides }))

  it('CU11_scheduledTextListsEveryPart', () => {
    expect(withdrawalConfirmText(scheduled())).toBe(
      'Sigue activo y viene a sus clases hasta el 30 de nov de 2026. El 1 de dic de 2026 queda inactivo: se libera su turno fijo, se cancelan sus próximas clases y se cancela su solicitud de recuperación. La podés cancelar desde su ficha.',
    )
  })

  it('CU11_scheduledTextEndsAtInactiveWhenNothingApplies', () => {
    expect(withdrawalConfirmText(asImpact(withdrawalImpact({ effectiveDate: '2026-12-01' })))).toBe(
      'Sigue activo y viene a sus clases hasta el 30 de nov de 2026. El 1 de dic de 2026 queda inactivo. La podés cancelar desde su ficha.',
    )
  })

  it('has no digits other than the dates', () => {
    const text = withdrawalConfirmText(scheduled()).replace(/\d+ de \w+ de \d{4}/g, '')
    expect(text).not.toMatch(/\d/)
  })

  it('titles and labels say programar only when scheduled', () => {
    expect(withdrawalConfirmTitle('Lucía', scheduled(), 'x')).toBe(
      '¿Programar la baja de Lucía para el 1 de dic de 2026?',
    )
    expect(withdrawalConfirmLabel(scheduled(), 'y')).toBe('Sí, programar la baja')
    expect(withdrawalConfirmTitle('Lucía', asImpact(busyImpact()), 'x')).toBe('x')
    expect(withdrawalConfirmLabel(asImpact(busyImpact()), 'y')).toBe('y')
  })
})

describe('withdrawalSummaryText (DI-246)', () => {
  it('DI246_summaryTextForPendingAndScheduled', () => {
    expect(withdrawalSummaryText('2026-12-01', false)).toBe('Baja programada para el 1 de dic de 2026')
    expect(withdrawalSummaryText('2026-12-01', true)).toBe('Baja programada para el 1 de dic de 2026')
    expect(withdrawalSummaryText(null, true)).toBe('Pediste la baja. Está pendiente.')
    expect(withdrawalSummaryText(null, false)).toBeNull()
  })
})
