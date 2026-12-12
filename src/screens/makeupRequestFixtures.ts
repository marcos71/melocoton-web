import { jsonResponse } from '../test/utils'

type Overrides = Record<string, unknown>

/** The detail the lead teacher reads (GET /makeup-requests/{id}); Lucía P. asks for Tue 10 Nov, 18:00. */
export function requestDetail({
  freeSpots = 5,
  standing = { standing: 'UP_TO_DATE', owedMonths: [] },
  request = {},
}: { freeSpots?: number; standing?: unknown; request?: Overrides } = {}) {
  return {
    freeSpots,
    standing,
    student: { id: 4, name: 'Lucía P.' },
    request: {
      id: 7,
      studentId: 4,
      status: 'PENDING',
      createdAt: '2026-11-02T15:00:00Z',
      original: { bookingId: 50, kind: 'ABSENCE', lessonDate: '2026-10-29' },
      target: { slotId: 3, lessonDate: '2026-11-10', startTime: '18:00' },
      proposed: null,
      expiresAt: null,
      closeReason: null,
      reason: null,
      makeupBookingId: null,
      ...request,
    },
  }
}

/** The chrome of the teacher's screens and the Pendientes list a resolved request returns to. */
export const emptyPendingItems = () =>
  jsonResponse(200, {
    total: 0,
    makeupRequests: { count: 0, items: [] },
    withdrawalRequests: { count: 0, items: [] },
    unrecordedBookings: { count: 0, items: [] },
  })
