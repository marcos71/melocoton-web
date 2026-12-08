import { lesson } from '../test/students'

/** A withdrawal impact with nothing to cancel, shaped like the API's response (CU-11). */
export function withdrawalImpact(overrides: Record<string, unknown> = {}) {
  return {
    studentId: 11,
    name: 'Lucía Pérez',
    fixedSlot: null,
    fixedBookings: [],
    dropInBookings: [],
    makeupBookings: [],
    openMakeupRequest: null,
    unfinishedPieces: [],
    owedMonths: [],
    currentMonthPaid: false,
    pendingWithdrawalRequestId: null,
    ...overrides,
  }
}

/** An impact with a fixed slot, two fixed classes, a make-up and an open request. */
export function busyImpact(overrides: Record<string, unknown> = {}) {
  return withdrawalImpact({
    fixedSlot: { id: 3, dayOfWeek: 2, startTime: '18:00', endTime: '20:00' },
    fixedBookings: [lesson(101, '2026-11-24', 'FIXED'), lesson(102, '2026-12-01', 'FIXED')],
    makeupBookings: [lesson(103, '2026-11-26', 'MAKEUP')],
    openMakeupRequest: { requestId: 9, lessonDate: '2026-12-03', slotId: 3 },
    ...overrides,
  })
}

export function withdrawalRequestDetail(overrides: Record<string, unknown> = {}) {
  return {
    id: 7,
    status: 'PENDING',
    reason: 'Me mudo de ciudad.',
    createdAt: '2026-11-18T15:00:00Z',
    resolvedAt: null,
    student: { id: 11, name: 'Lucía Pérez', phone: '11 5555-0101' },
    impact: busyImpact(),
    ...overrides,
  }
}

export const noCancelled = { fixedBookings: 0, dropInBookings: 0, makeupBookings: 0, makeupRequests: 0 }
