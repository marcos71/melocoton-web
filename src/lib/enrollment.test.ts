import type { EnrollmentChangeImpact } from '../api/students'
import { lesson } from '../test/students'
import { confirmText, needsConfirm } from './enrollment'

const fixedSlot = { id: 3, dayOfWeek: 2, startTime: '18:00', endTime: '20:00' }
const dropIn = (id: number) => ({ lesson: lesson(id, '2026-11-24', 'DROP_IN'), prepaid: false })

function toDropIn(overrides: Partial<EnrollmentChangeImpact> = {}): EnrollmentChangeImpact {
  return {
    studentId: 11,
    name: 'Lucía Pérez',
    from: 'MONTHLY',
    to: 'DROP_IN',
    fixedSlot: null,
    fixedBookings: [],
    makeupBookings: [],
    openMakeupRequest: null,
    dropInBookings: [],
    pendingWithdrawalRequest: false,
    ...overrides,
  }
}

function toMonthly(overrides: Partial<EnrollmentChangeImpact> = {}): EnrollmentChangeImpact {
  return toDropIn({ studentId: 13, name: 'Lucas Díaz', from: 'DROP_IN', to: 'MONTHLY', ...overrides })
}

describe('enrollment: needsConfirm', () => {
  it('RF05_toMonthlyConfirmsOnlyWhenDropInsAreCancelled', () => {
    expect(needsConfirm(toMonthly())).toBe(false)
    expect(needsConfirm(toMonthly({ dropInBookings: [dropIn(300)] }))).toBe(true)
  })

  it('RF05_toDropInWithNothingToCancelDoesNotConfirm', () => {
    expect(needsConfirm(toDropIn())).toBe(false)
  })

  it.each([
    ['a fixed slot', { fixedSlot }],
    ['a makeup booking', { makeupBookings: [lesson(103, '2026-11-26', 'MAKEUP')] }],
    ['an open makeup request', { openMakeupRequest: { requestId: 9, lessonDate: '2026-12-03', slotId: 3 } }],
    ['a pending withdrawal request', { pendingWithdrawalRequest: true }],
  ])('RF05_toDropInWith%sConfirms', (_, overrides) => {
    expect(needsConfirm(toDropIn(overrides))).toBe(true)
  })

  it('RF05_dropInBookingsDoNotMatterWhenGoingToDropIn', () => {
    expect(needsConfirm(toDropIn({ dropInBookings: [dropIn(300)] }))).toBe(false)
  })
})

describe('enrollment: confirmText', () => {
  it('RF05_toMonthlyCountsTheCancelledDropInsSingularAndPlural', () => {
    expect(confirmText(toMonthly({ dropInBookings: [dropIn(300)] }))).toBe('Se cancelan 1 clase suelta.')
    expect(confirmText(toMonthly({ dropInBookings: [dropIn(300), dropIn(301)] }))).toBe(
      'Se cancelan 2 clases sueltas.',
    )
  })

  it('RF05_aFixedSlotReleasesItAndCancelsTheUpcomingLessons', () => {
    expect(confirmText(toDropIn({ fixedSlot }))).toBe('Se libera su turno fijo y se cancelan sus próximas clases.')
  })

  it('RF05_makeupBookingsAloneCancelTheUpcomingLessons', () => {
    expect(confirmText(toDropIn({ makeupBookings: [lesson(103, '2026-11-26', 'MAKEUP')] }))).toBe(
      'Se cancelan sus próximas clases.',
    )
  })

  it('RF05_anOpenMakeupRequestIsCancelled', () => {
    expect(
      confirmText(toDropIn({ openMakeupRequest: { requestId: 9, lessonDate: '2026-12-03', slotId: 3 } })),
    ).toBe('Se cancela su solicitud de recuperación.')
  })

  it('DI190_aPendingWithdrawalRequestIsClosed', () => {
    expect(confirmText(toDropIn({ pendingWithdrawalRequest: true }))).toBe('Se cierra su solicitud de baja.')
  })

  it('RF05_everyPartIsJoinedWithCommasAndY', () => {
    expect(
      confirmText(
        toDropIn({
          fixedSlot,
          openMakeupRequest: { requestId: 9, lessonDate: '2026-12-03', slotId: 3 },
          pendingWithdrawalRequest: true,
        }),
      ),
    ).toBe(
      'Se libera su turno fijo, se cancelan sus próximas clases, se cancela su solicitud de recuperación y se cierra su solicitud de baja.',
    )
  })
})
