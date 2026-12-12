import type { ClosureDropIn, LessonClosureImpact } from '../api/lessonClosure'

/** Fixtures of the lesson-closure tests, shaped like the API's responses. */

export function closureDropIn(studentId: number, name = `Alumno ${studentId}`): ClosureDropIn {
  return { studentId, name, phone: '11 5555-0101' }
}

export function closureImpact(overrides: Partial<LessonClosureImpact> = {}): LessonClosureImpact {
  return {
    slotId: 3,
    lessonDate: '2026-11-26',
    startTime: '18:00',
    endTime: '20:00',
    fixedBookings: 0,
    makeupBookings: 0,
    openRequests: 0,
    dropIns: [],
    ...overrides,
  }
}
