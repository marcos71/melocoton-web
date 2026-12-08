import { describe, expect, it } from 'vitest'
import type { WithdrawalImpact } from '../api/withdrawals'
import { busyImpact, withdrawalImpact } from '../screens/withdrawalFixtures'
import { joinSpanish, withdrawalConfirmText } from './withdrawals'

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
