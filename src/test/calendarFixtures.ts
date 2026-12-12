/** Fixtures of the calendar tests, shaped like the API's responses (CU-06 to CU-09). */

export function calendarBooking(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    lessonDate: '2026-11-03',
    startTime: '18:00',
    endTime: '20:00',
    type: 'FIXED',
    status: 'PRESENT',
    ...overrides,
  }
}

/** A make-up of the lesson of the 29th of October, on Tuesday 10 of November at 18:00. */
export const scheduledMakeup = calendarBooking(20, {
  lessonDate: '2026-11-10',
  type: 'MAKEUP',
  status: 'SCHEDULED',
  originalBookingId: 5,
  originalLessonDate: '2026-10-29',
  originalKind: 'ABSENCE',
})

/** A make-up of a lesson the workshop closed (RF-63, DI-202): the exceptional make-up, not the month's right. */
export const scheduledExceptionalMakeup = calendarBooking(20, {
  lessonDate: '2026-11-10',
  type: 'MAKEUP',
  status: 'SCHEDULED',
  originalBookingId: 5,
  originalLessonDate: '2026-10-15',
  originalKind: 'EXCEPTIONAL',
})

export function candidate(bookingId: number, overrides: Record<string, unknown> = {}) {
  return {
    bookingId,
    kind: 'ABSENCE',
    lessonDate: '2026-10-29',
    startTime: '18:00',
    entitlementMonth: '2026-10',
    entitlementStatus: 'AVAILABLE',
    requestableFrom: '2026-10-30',
    requestDeadline: '2027-01-29',
    ...overrides,
  }
}

export const entitlements = [
  { entitlementMonth: '2026-09', status: 'CONSUMED', recoverableAbsences: 0 },
  { entitlementMonth: '2026-11', status: 'AVAILABLE', recoverableAbsences: 0 },
  { entitlementMonth: '2026-10', status: 'AVAILABLE', recoverableAbsences: 1 },
]

export const cancelled = (entitlementRestored: boolean) => ({
  booking: { id: 20, lessonDate: '2026-11-10', slotId: 3, status: 'CANCELLED', lateCancellation: !entitlementRestored },
  entitlementRestored,
})
