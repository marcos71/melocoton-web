import type { TodayBooking, TodayLesson, TodayPiece, TodayResponse } from '../api/today'

/** Hoy responses for the tests of the Hoy screens. */

export function todayPiece(id: number, overrides: Partial<TodayPiece> = {}): TodayPiece {
  return {
    id,
    name: `Pieza ${id}`,
    status: 'BISQUE_FIRED',
    advanceTo: 'GLAZED',
    pendingAction: 'GLAZING',
    ...overrides,
  }
}

export function todayBooking(id: number, name: string, overrides: Partial<TodayBooking> = {}): TodayBooking {
  return {
    id,
    type: 'FIXED',
    status: 'SCHEDULED',
    allowedMarks: ['PRESENT', 'ABSENT'],
    prepaymentStatus: null,
    pieces: [],
    student: { id: id + 100, name, phone: '11 5555-0101' },
    ...overrides,
  }
}

export function todayLesson(slotId: number, overrides: Partial<TodayLesson> = {}): TodayLesson {
  const bookings = overrides.bookings ?? [todayBooking(slotId * 10 + 1, 'Lucía P.')]
  return {
    slotId,
    phase: 'IN_PROGRESS',
    startTime: '18:00',
    endTime: '20:00',
    capacity: 8,
    occupancy: bookings.length,
    expectedCount: bookings.length,
    pendingAttendanceCount: bookings.length,
    overbooked: false,
    closed: false,
    closureReason: null,
    bookings,
    ...overrides,
  }
}

export function todayBody(
  lessons: TodayLesson[],
  overrides: Partial<TodayResponse> = {},
): TodayResponse {
  return { date: '2026-11-05', lessons, nextLesson: null, ...overrides }
}
