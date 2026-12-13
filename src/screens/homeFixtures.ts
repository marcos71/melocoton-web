import type { MyProfile, StudentHome } from '../api/me'

/** Responses of the student's Inicio and profile for the tests. */

/** A student up to date with a Thursday lesson ahead (2026-11-05) and two pieces in progress. */
export function studentHome(overrides: Partial<StudentHome> = {}): StudentHome {
  return {
    nextLesson: {
      bookingId: 70,
      slotId: 3,
      dayOfWeek: 4,
      lessonDate: '2026-11-05',
      startTime: '18:00',
      endTime: '20:00',
      type: 'FIXED',
    },
    paymentStanding: 'UP_TO_DATE',
    owedMonths: [],
    pieceCounts: [
      { status: 'IN_PROGRESS', count: 2 },
      { status: 'BISQUE_FIRED', count: 1 },
      { status: 'GLAZED', count: 0 },
      { status: 'FINISHED', count: 0 },
    ],
    ...overrides,
  }
}

/** A monthly student with a fixed slot. */
export function myProfile(overrides: Partial<MyProfile> = {}): MyProfile {
  return {
    name: 'Ana Prueba',
    email: 'ana@example.com',
    phone: '11 5555-0101',
    enrollmentType: 'MONTHLY',
    fixedSlot: { id: 3, dayOfWeek: 4, startTime: '18:00', endTime: '20:00' },
    ...overrides,
  }
}
