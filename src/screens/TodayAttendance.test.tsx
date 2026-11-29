import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import type { TodayBooking, TodayLesson } from '../api/today'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'
import { todayBody, todayBooking, todayLesson } from './todayFixtures'

const TODAY = 'GET /api/v1/today'
const RECORD = 'POST /api/v1/bookings/11/record-attendance'
const PENDING_ITEMS = 'GET /api/v1/pending-items'

afterEach(() => onlineManager.setOnline(true))

/** A server with one booking whose state the tests change as the API would. */
function serverWith(initial: TodayBooking, lessonOverrides: Partial<TodayLesson> = {}) {
  const state = { booking: initial }
  const routes = {
    [TODAY]: () => jsonResponse(200, todayBody([todayLesson(1, { bookings: [state.booking], ...lessonOverrides })])),
    [PENDING_ITEMS]: () => jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
  }
  return { state, routes }
}

function bookingResult(booking: TodayBooking) {
  return jsonResponse(200, {
    booking: { id: booking.id, lessonDate: '2026-11-05', slotId: 1, status: booking.status, type: booking.type },
  })
}

const absentRecoverable = (overrides: Partial<TodayBooking> = {}) =>
  todayBooking(11, 'Mateo R.', { status: 'ABSENT_RECOVERABLE', allowedMarks: ['PRESENT'], ...overrides })

describe('Hoy attendance', () => {
  it('RF49_absentFixedBookingShowsRecoverableWithoutUndo', async () => {
    const { state, routes } = serverWith(todayBooking(11, 'Mateo R.'))
    stubApi({
      ...routes,
      [RECORD]: () => {
        state.booking = absentRecoverable()
        return bookingResult(state.booking)
      },
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    await userEvent.click(await screen.findByRole('button', { name: 'Ausente' }))

    expect(await screen.findByText('Guardado. Mateo R. quedó Ausente a recuperar.')).toBeInTheDocument()
    expect(screen.getByText(/Ausente a recuperar/, { selector: 'span:not([aria-hidden])' })).toBeInTheDocument()
    expect(screen.getByText('Se puede corregir hasta las 23:59.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Deshacer' })).not.toBeInTheDocument()
  })

  it('DI103_theFocusMovesToTheFeedbackBecauseTheButtonsGone', async () => {
    const { state, routes } = serverWith(todayBooking(11, 'Mateo R.'))
    stubApi({
      ...routes,
      [RECORD]: () => {
        state.booking = absentRecoverable()
        return bookingResult(state.booking)
      },
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    await userEvent.click(await screen.findByRole('button', { name: 'Ausente' }))

    const feedback = (await screen.findByText(/Guardado\. Mateo R\./)).parentElement
    await waitFor(() => expect(feedback).toHaveFocus())
  })

  it('DI70_presenteIsDisabledBeforeTheStartWithItsReasonAndAusenteWorks', async () => {
    const { routes } = serverWith(todayBooking(11, 'Mateo R.', { allowedMarks: ['ABSENT'] }), {
      phase: 'UPCOMING',
      startTime: '18:00',
    })
    const fetchFn = stubApi({ ...routes })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    const presente = await screen.findByRole('button', { name: 'Presente' })
    expect(presente).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('Presente se habilita a las 18:00.')).toBeInTheDocument()
    await userEvent.click(presente)
    expect(requestsTo(fetchFn, RECORD)).toHaveLength(0)
    expect(screen.getByRole('button', { name: 'Ausente' })).toBeEnabled()
  })

  it('DI52_ausenteIsOnTheLeftAndPresenteOnTheRight', async () => {
    const { routes } = serverWith(todayBooking(11, 'Mateo R.'))
    stubApi({ ...routes })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    const ausente = await screen.findByRole('button', { name: 'Ausente' })
    const presente = screen.getByRole('button', { name: 'Presente' })

    expect(ausente.compareDocumentPosition(presente) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('RF49_correctThenCancelBringsBackTheTagAndTheFocus', async () => {
    const { routes } = serverWith(todayBooking(11, 'Mateo R.', { status: 'PRESENT', allowedMarks: ['ABSENT'] }))
    stubApi({ ...routes })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    await userEvent.click(await screen.findByRole('button', { name: 'Corregir' }))
    expect(screen.getByRole('button', { name: 'Marcar Ausente' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

    const corregir = screen.getByRole('button', { name: 'Corregir' })
    expect(corregir).toHaveFocus()
    expect(screen.getByText('Presente', { selector: 'span:not([aria-hidden])' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Marcar Ausente' })).not.toBeInTheDocument()
  })

  it('DI52_theCorrectionRowHasCancelarOnTheLeft', async () => {
    const { routes } = serverWith(todayBooking(11, 'Mateo R.', { status: 'PRESENT', allowedMarks: ['ABSENT'] }))
    stubApi({ ...routes })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    await userEvent.click(await screen.findByRole('button', { name: 'Corregir' }))

    const cancelar = screen.getByRole('button', { name: 'Cancelar' })
    const marcar = screen.getByRole('button', { name: 'Marcar Ausente' })
    expect(cancelar.compareDocumentPosition(marcar) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('RF49_aMakeupThatCannotBeCorrectedSaysWhy', async () => {
    const { routes } = serverWith(
      todayBooking(11, 'Mateo R.', { type: 'MAKEUP', status: 'ABSENT', allowedMarks: [] }),
    )
    stubApi({ ...routes })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    expect(await screen.findByText('No se corrige: es una recuperación.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Corregir' })).not.toBeInTheDocument()
  })

  it('RF49_anyOtherBlockedCorrectionUsesTheGenericText', async () => {
    const { routes } = serverWith(
      todayBooking(11, 'Mateo R.', { status: 'PRESENT', allowedMarks: [] }),
    )
    stubApi({ ...routes })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    expect(await screen.findByText('Esta asistencia ya no se puede corregir.')).toBeInTheDocument()
  })

  it.each(['FIXED', 'MAKEUP'] as const)(
    'CU18_anUnrecorded%sBookingSaysItIsLoadedFromPendientes',
    async (type) => {
      const { routes } = serverWith(
        todayBooking(11, 'Mateo R.', { type, status: 'UNRECORDED', allowedMarks: [] }),
      )
      stubApi({ ...routes })
      renderApp({ role: 'LEAD_TEACHER', path: '/today' })

      expect(await screen.findByText('Nadie la marcó. Se carga desde Pendientes.')).toBeInTheDocument()
      expect(screen.getByText('Sin registrar', { selector: 'span:not([aria-hidden])' })).toBeInTheDocument()
      expect(screen.queryByRole('button', { name: 'Corregir' })).not.toBeInTheDocument()
      expect(screen.queryByText('Esta asistencia ya no se puede corregir.')).not.toBeInTheDocument()
      expect(screen.queryByText('No se corrige: es una recuperación.')).not.toBeInTheDocument()
    },
  )

  it('CU18_aTimeoutSaysWeDoNotKnowIfItWasSaved', async () => {
    const { routes } = serverWith(todayBooking(11, 'Mateo R.'))
    stubApi({
      ...routes,
      [RECORD]: () => {
        throw new DOMException('timeout', 'TimeoutError')
      },
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    await userEvent.click(await screen.findByRole('button', { name: 'Ausente' }))

    expect(
      await screen.findByText(
        'La API tardó demasiado. No sabemos si se guardó: mirá la tarjeta antes de intentar de nuevo.',
      ),
    ).toBeInTheDocument()
  })

  it('DI103_whileSavingEveryButtonWaitsAndTheTappedOneSaysGuardando', async () => {
    const { routes } = serverWith(todayBooking(11, 'Mateo R.'))
    let release: (response: Response) => void = () => {}
    stubApi({
      ...routes,
      [RECORD]: () =>
        new Promise<Response>((resolve) => {
          release = resolve
        }),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    await userEvent.click(await screen.findByRole('button', { name: 'Ausente' }))

    expect(await screen.findByRole('button', { name: 'Guardando…' })).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Presente' })).toBeDisabled()
    await act(async () => release(bookingResult(todayBooking(11, 'Mateo R.', { status: 'ABSENT_RECOVERABLE' }))))
  })

  it('DI103_offlineDisablesTheMarksWithTheConnectionReason', async () => {
    const { routes } = serverWith(todayBooking(11, 'Mateo R.'))
    const fetchFn = stubApi({ ...routes })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })
    await screen.findByRole('button', { name: 'Ausente' })

    act(() => onlineManager.setOnline(false))

    const ausente = await screen.findByRole('button', { name: 'Ausente' })
    expect(ausente).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getAllByText('Sin conexión. No se puede registrar ahora.')).toHaveLength(2)
    await userEvent.click(ausente)
    expect(requestsTo(fetchFn, RECORD)).toHaveLength(0)
  })

  it('DI103_offlineDisablesCorregirWithItsReason', async () => {
    const { routes } = serverWith(todayBooking(11, 'Mateo R.', { status: 'PRESENT', allowedMarks: ['ABSENT'] }))
    stubApi({ ...routes })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })
    await screen.findByRole('button', { name: 'Corregir' })

    act(() => onlineManager.setOnline(false))

    expect(await screen.findByText('Sin conexión. No se puede registrar ahora.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Corregir' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('RNF05_aFailedActionIsNotRetriedOnItsOwn', async () => {
    const { routes } = serverWith(todayBooking(11, 'Mateo R.'))
    const fetchFn = stubApi({
      ...routes,
      [RECORD]: () => errorResponse(409, 'attendance_window_closed', 'Ya no se puede registrar la asistencia.'),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    await userEvent.click(await screen.findByRole('button', { name: 'Ausente' }))

    expect(await screen.findByText('Ya no se puede registrar la asistencia.')).toBeInTheDocument()
    expect(requestsTo(fetchFn, RECORD)).toHaveLength(1)
  })

  it('DI103_aNewActionReplacesTheFeedbackOfAnotherCard', async () => {
    const first = todayBooking(11, 'Mateo R.')
    const second = todayBooking(12, 'Ana B.')
    const state = { bookings: [first, second] }
    stubApi({
      [TODAY]: () => jsonResponse(200, todayBody([todayLesson(1, { bookings: state.bookings })])),
      [PENDING_ITEMS]: () => jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
      [RECORD]: () => {
        state.bookings = [absentRecoverable(), second]
        return bookingResult(state.bookings[0] as TodayBooking)
      },
      'POST /api/v1/bookings/12/record-attendance': () => {
        state.bookings = [state.bookings[0] as TodayBooking, todayBooking(12, 'Ana B.', { status: 'PRESENT', allowedMarks: [] })]
        return bookingResult(state.bookings[1] as TodayBooking)
      },
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })
    const cards = await screen.findAllByRole('listitem')
    await userEvent.click(within(cards[0] as HTMLElement).getByRole('button', { name: 'Ausente' }))
    await screen.findByText('Guardado. Mateo R. quedó Ausente a recuperar.')

    await userEvent.click(within(screen.getAllByRole('listitem')[1] as HTMLElement).getByRole('button', { name: 'Presente' }))

    expect(await screen.findByText('Guardado. Ana B. quedó Presente.')).toBeInTheDocument()
    expect(screen.queryByText('Guardado. Mateo R. quedó Ausente a recuperar.')).not.toBeInTheDocument()
  })
})
