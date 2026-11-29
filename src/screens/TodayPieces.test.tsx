import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager, type QueryClient } from '@tanstack/react-query'
import {
  createTestQueryClient,
  errorResponse,
  jsonResponse,
  renderApp,
  requestsTo,
  stubApi,
} from '../test/utils'
import { todayBody, todayBooking, todayLesson, todayPiece } from './todayFixtures'

const TODAY = 'GET /api/v1/today'
const CHANGE = 'POST /api/v1/pieces/5/change-status'
const PENDING_ITEMS = 'GET /api/v1/pending-items'

afterEach(() => onlineManager.setOnline(true))

const pieces = () => [
  todayPiece(5, { name: 'Taza con asa', status: 'BISQUE_FIRED', advanceTo: 'GLAZED', pendingAction: 'GLAZING' }),
  todayPiece(6, { name: 'Plato', status: 'IN_PROGRESS', advanceTo: 'BISQUE_FIRED', pendingAction: 'BISQUE_FIRING' }),
  todayPiece(7, { name: 'Cuenco', status: 'GLAZED', advanceTo: 'FINISHED', pendingAction: 'FINAL_FIRING' }),
]

function open(booking = todayBooking(11, 'Lucía P.', { pieces: pieces() }), extra: Record<string, () => Response> = {}) {
  const fetchFn = stubApi({
    [TODAY]: () => jsonResponse(200, todayBody([todayLesson(1, { bookings: [booking] })])),
    [PENDING_ITEMS]: () => jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
    ...extra,
  })
  return fetchFn
}

describe('Hoy pieces', () => {
  it('DI92_foldedLineSummarizesThePiecesInTheOrderOfTheRoad', async () => {
    open()
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    expect(
      await screen.findByRole('button', {
        name: '3 piezas · 1 para hornear (bizcocho) · 1 para esmaltar · 1 para hornear (final)',
      }),
    ).toHaveAttribute('aria-expanded', 'false')
  })

  it('DI92_aSinglePieceUsesTheSingular', async () => {
    open(todayBooking(11, 'Lucía P.', { pieces: [pieces()[0] as ReturnType<typeof todayPiece>] }))
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    expect(await screen.findByRole('button', { name: '1 pieza · 1 para esmaltar' })).toBeInTheDocument()
  })

  it('DI92_noPiecesIsPlainTextNotAButton', async () => {
    open(todayBooking(11, 'Lucía P.'))
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    expect(await screen.findByText('Sin piezas activas')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Sin piezas activas/ })).not.toBeInTheDocument()
  })

  it('DI92_theDisclosureTogglesAriaExpandedAndShowsThePieces', async () => {
    open()
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })
    const toggle = await screen.findByRole('button', { name: /3 piezas/ })
    expect(screen.queryByText('Taza con asa')).not.toBeVisible()

    await userEvent.click(toggle)

    expect(toggle).toHaveAttribute('aria-expanded', 'true')
    expect(screen.getByText('Taza con asa')).toBeVisible()
    expect(screen.getByText('Bizcochada')).toBeVisible()
    expect(screen.getByText('para esmaltar', { selector: 'span' })).toBeVisible()
    await userEvent.click(toggle)
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
  })

  it('RNF01_openPasarAndConfirmSendTheExpectedAndTheNewStatus', async () => {
    const fetchFn = open(undefined, {
      [CHANGE]: () => jsonResponse(200, { ...pieces()[0], status: 'GLAZED', student: {}, createdAt: '2026-11-01T10:00:00Z', history: [] }),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })
    await userEvent.click(await screen.findByRole('button', { name: /3 piezas/ }))

    await userEvent.click(screen.getByRole('button', { name: /Pasar a Esmaltada/ }))
    const dialog = screen.getByRole('alertdialog')
    expect(within(dialog).getByText('Taza con asa · Lucía P. pasa de Bizcochada a Esmaltada.')).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Confirmar' }))

    expect(await screen.findByText('Taza con asa pasó a Esmaltada.')).toBeInTheDocument()
    const [request] = requestsTo(fetchFn, CHANGE)
    expect(await request?.json()).toEqual({ expectedStatus: 'BISQUE_FIRED', newStatus: 'GLAZED' })
    expect(requestsTo(fetchFn, TODAY).length).toBeGreaterThanOrEqual(2)
  })

  it('DI103_afterASuccessTheFocusGoesToTheFeedbackOfTheCard', async () => {
    open(undefined, {
      [CHANGE]: () => jsonResponse(200, { ...pieces()[0], status: 'GLAZED', student: {}, createdAt: '2026-11-01T10:00:00Z', history: [] }),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })
    await userEvent.click(await screen.findByRole('button', { name: /3 piezas/ }))
    await userEvent.click(screen.getByRole('button', { name: /Pasar a Esmaltada/ }))
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Confirmar' }))

    const feedback = (await screen.findByText('Taza con asa pasó a Esmaltada.')).parentElement
    await waitFor(() => expect(feedback).toHaveFocus())
  })

  it('DI103_cancellingTheDialogReturnsTheFocusToPasarA', async () => {
    const fetchFn = open()
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })
    await userEvent.click(await screen.findByRole('button', { name: /3 piezas/ }))
    const pasar = screen.getByRole('button', { name: /Pasar a Esmaltada/ })
    await userEvent.click(pasar)

    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Cancelar' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(pasar).toHaveFocus()
    expect(requestsTo(fetchFn, CHANGE)).toHaveLength(0)
  })

  it('D34_aConflictShowsThePiecesTextAndRefetchesHoy', async () => {
    const fetchFn = open(undefined, {
      [CHANGE]: () => errorResponse(409, 'status_conflict', 'Cambió.'),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })
    await userEvent.click(await screen.findByRole('button', { name: /3 piezas/ }))
    await userEvent.click(screen.getByRole('button', { name: /Pasar a Esmaltada/ }))
    const before = requestsTo(fetchFn, TODAY).length
    await userEvent.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Confirmar' }))

    expect(
      await screen.findByText(
        'No se aplicó el cambio. Alguien cambió Taza con asa mientras tanto. Actualizamos la lista: revisá su estado y volvé a intentar.',
      ),
    ).toBeInTheDocument()
    await waitFor(() => expect(requestsTo(fetchFn, TODAY).length).toBeGreaterThan(before))
    expect(requestsTo(fetchFn, CHANGE)).toHaveLength(1)
  })

  it('DI92_anOpenCardStaysOpenThroughARefetch', async () => {
    open()
    const queryClient: QueryClient = createTestQueryClient()
    renderApp({ role: 'LEAD_TEACHER', path: '/today', queryClient })
    const toggle = await screen.findByRole('button', { name: /3 piezas/ })
    await userEvent.click(toggle)

    await act(() => queryClient.invalidateQueries({ queryKey: ['today'] }))

    expect(screen.getByRole('button', { name: /3 piezas/ })).toHaveAttribute('aria-expanded', 'true')
  })

  it('DI103_offlinePasarAIsDisabledWithItsReason', async () => {
    open()
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })
    await userEvent.click(await screen.findByRole('button', { name: /3 piezas/ }))

    act(() => onlineManager.setOnline(false))

    expect(await screen.findAllByText('Sin conexión. No se puede cambiar ahora.')).toHaveLength(3)
    expect(screen.getByRole('button', { name: 'Pasar a Esmaltada' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('DI100_aPieceWithoutAdvanceToHasNoPasarA', async () => {
    open(todayBooking(11, 'Lucía P.', { pieces: [todayPiece(5, { advanceTo: null })] }))
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })
    await userEvent.click(await screen.findByRole('button', { name: /1 pieza/ }))

    expect(screen.queryByRole('button', { name: /Pasar a/ })).not.toBeInTheDocument()
  })
})
