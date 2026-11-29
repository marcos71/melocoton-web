import { act, renderHook, waitFor } from '@testing-library/react'
import { QueryClientProvider } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { usePendingItemsQuery, type UnrecordedBookingItem } from '../api/pendingItems'
import { createTestQueryClient, errorResponse, jsonResponse, stubApi } from '../test/utils'
import { usePendingActions } from './usePendingActions'

const PENDING = 'GET /api/v1/pending-items'
const LATE = 'POST /api/v1/bookings/1/late-attendance'

function item(bookingId: number, name: string): UnrecordedBookingItem {
  return {
    bookingId,
    slotId: 1,
    lessonDate: '2026-11-03',
    startTime: '18:00',
    endTime: '20:00',
    student: { id: bookingId, name, phone: '1155550000' },
  }
}

function body(items: UnrecordedBookingItem[]) {
  return { total: items.length, unrecordedBookings: { count: items.length, items } }
}

function saved(status: string) {
  return jsonResponse(200, {
    booking: { id: 1, lessonDate: '2026-11-03', slotId: 1, status, type: 'FIXED' },
  })
}

/** The hook as the screen uses it: fed by the pending items query. */
function setup() {
  const queryClient = createTestQueryClient()
  return renderHook(
    () => {
      const query = usePendingItemsQuery()
      return usePendingActions(query.data?.unrecordedBookings.items ?? [])
    },
    {
      wrapper: ({ children }: { children: ReactNode }) => (
        <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>
      ),
    },
  )
}

describe('usePendingActions', () => {
  it('DI107_successKeepsTheRowAfterTheItemLeavesTheList', async () => {
    let items = [item(1, 'Ana P.'), item(2, 'Zoe R.')]
    stubApi({
      [PENDING]: () => jsonResponse(200, body(items)),
      [LATE]: () => {
        items = [item(2, 'Zoe R.')]
        return saved('PRESENT')
      },
    })
    const { result } = setup()
    await waitFor(() => expect(result.current.rows).toHaveLength(2))

    act(() => result.current.markLate(item(1, 'Ana P.'), 0, 'PRESENT'))

    await waitFor(() => expect(result.current.markedCount).toBe(1))
    expect(result.current.rows.map((row) => row.item.bookingId)).toEqual([1, 2])
    expect(result.current.rows[0]).toMatchObject({
      listed: false,
      outcome: { kind: 'success', status: 'PRESENT', text: 'Guardado. Ana P. quedó Presente.' },
    })
  })

  it('DI109_aConflictLeavesAnUnlistedNoticeRowWithItsOwnText', async () => {
    let items = [item(1, 'Ana P.')]
    stubApi({
      [PENDING]: () => jsonResponse(200, body(items)),
      [LATE]: () => {
        items = []
        return errorResponse(409, 'status_conflict', 'La marcó otra persona.')
      },
    })
    const { result } = setup()
    await waitFor(() => expect(result.current.rows).toHaveLength(1))

    act(() => result.current.markLate(item(1, 'Ana P.'), 0, 'ABSENT'))

    await waitFor(() => expect(result.current.rows[0]?.outcome?.kind).toBe('notice'))
    expect(result.current.rows[0]).toMatchObject({
      listed: false,
      outcome: {
        text: 'La asistencia de Ana P. ya estaba cargada, seguramente por la otra docente. Tu marca no se guardó.',
      },
    })
    expect(result.current.markedCount).toBe(0)
  })

  it('DI106_aNetworkErrorKeepsTheRowListedWithTheError', async () => {
    stubApi({
      [PENDING]: () => jsonResponse(200, body([item(1, 'Ana P.')])),
      [LATE]: () => Promise.reject(new TypeError('Failed to fetch')),
    })
    const { result } = setup()
    await waitFor(() => expect(result.current.rows).toHaveLength(1))

    act(() => result.current.markLate(item(1, 'Ana P.'), 0, 'PRESENT'))

    await waitFor(() => expect(result.current.rows[0]?.outcome?.kind).toBe('error'))
    expect(result.current.rows[0]?.listed).toBe(true)
    expect(result.current.busy).toBe(false)
  })

  it('DI106_busyWhileTheCallIsPending', async () => {
    let release: (response: Response) => void = () => {}
    stubApi({
      [PENDING]: () => jsonResponse(200, body([item(1, 'Ana P.')])),
      [LATE]: () =>
        new Promise<Response>((resolve) => {
          release = resolve
        }),
    })
    const { result } = setup()
    await waitFor(() => expect(result.current.rows).toHaveLength(1))

    act(() => result.current.markLate(item(1, 'Ana P.'), 0, 'ABSENT'))

    await waitFor(() => expect(result.current.busy).toBe(true))
    expect(result.current.saving).toEqual({ bookingId: 1, mark: 'ABSENT' })
    await act(async () => release(saved('ABSENT_RECOVERABLE')))
    await waitFor(() => expect(result.current.busy).toBe(false))
  })

  it('DI106_aSecondMarkOnAnErrorRowClearsTheOldOutcome', async () => {
    let fail = true
    stubApi({
      [PENDING]: () => jsonResponse(200, body([item(1, 'Ana P.')])),
      [LATE]: () => (fail ? errorResponse(400, 'validation_error', 'Dato inválido.') : saved('PRESENT')),
    })
    const { result } = setup()
    await waitFor(() => expect(result.current.rows).toHaveLength(1))
    act(() => result.current.markLate(item(1, 'Ana P.'), 0, 'PRESENT'))
    await waitFor(() => expect(result.current.rows[0]?.outcome?.kind).toBe('error'))

    fail = false
    act(() => result.current.markLate(item(1, 'Ana P.'), 0, 'PRESENT'))

    expect(result.current.rows[0]?.outcome).toBeNull()
    await waitFor(() => expect(result.current.rows[0]?.outcome?.kind).toBe('success'))
    expect(result.current.rows).toHaveLength(1)
  })
})
