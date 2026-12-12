import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager, type QueryClient } from '@tanstack/react-query'
import { createTestQueryClient, errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'
import { todayBody, todayBooking, todayLesson } from './todayFixtures'

const TODAY = 'GET /api/v1/today'

afterEach(() => onlineManager.setOnline(true))

const threeLessons = () =>
  todayBody([
    todayLesson(1, { phase: 'FINISHED', startTime: '10:00', endTime: '12:00', expectedCount: 4, pendingAttendanceCount: 2 }),
    todayLesson(2, { phase: 'IN_PROGRESS' }),
    todayLesson(3, { phase: 'UPCOMING', startTime: '20:30', endTime: '22:30', pendingAttendanceCount: 1 }),
  ])

async function openToday(body: unknown, role: 'LEAD_TEACHER' | 'ASSISTANT_TEACHER' = 'LEAD_TEACHER', path = '/today') {
  stubApi({
    [TODAY]: () => jsonResponse(200, body),
    'GET /api/v1/pending-items': () => jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
  })
  return renderApp({ role, path })
}

describe('TodayScreen', () => {
  it('CU05_titleHasTheDateAndTakesTheFocus', async () => {
    await openToday(threeLessons())

    const heading = await screen.findByRole('heading', { level: 1, name: 'Hoy · jue 5 de noviembre' })
    expect(heading).toHaveFocus()
  })

  it('CU05_opensOnTheLessonInProgressAndTheOthersShowTheirPhase', async () => {
    await openToday(threeLessons())

    expect(await screen.findByRole('button', { name: '18:00 a 20:00 · en curso' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByRole('button', { name: '10:00 a 12:00 · finalizada · faltan 2' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    // An UPCOMING lesson has nothing to forget yet.
    expect(screen.getByRole('button', { name: '20:30 a 22:30 · sin empezar' })).toBeInTheDocument()
  })

  it('CU05_choosingAChipChangesTheLessonAndKeepsItInTheUrl', async () => {
    await openToday(threeLessons())
    await userEvent.click(await screen.findByRole('button', { name: /10:00 a 12:00/ }))

    expect(screen.getByTestId('location')).toHaveTextContent('/today?slot=1')
    expect(screen.getByRole('button', { name: '10:00 a 12:00 · finalizada' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    expect(screen.getByText('Falta registrar: 2 de 4')).toBeInTheDocument()
  })

  it('CU05_theChoiceInTheUrlWinsOverTheDefault', async () => {
    await openToday(threeLessons(), 'LEAD_TEACHER', '/today?slot=3')

    expect(await screen.findByRole('button', { name: '20:30 a 22:30 · sin empezar' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('CU05_anUnknownSlotInTheUrlFallsBackToTheDefault', async () => {
    await openToday(threeLessons(), 'LEAD_TEACHER', '/today?slot=99')

    expect(await screen.findByRole('button', { name: '18:00 a 20:00 · en curso' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
  })

  it('DI49_summaryShowsWhatIsMissingAndTheOccupancy', async () => {
    await openToday(
      todayBody([
        todayLesson(1, {
          capacity: 2,
          occupancy: 3,
          overbooked: true,
          expectedCount: 3,
          pendingAttendanceCount: 2,
          bookings: [todayBooking(11, 'Ana G.'), todayBooking(12, 'Beto M.'), todayBooking(13, 'Cora L.')],
        }),
      ]),
    )

    expect(await screen.findByText('Falta registrar: 2 de 3')).toBeInTheDocument()
    expect(screen.getByText(/Ocupan 3 de 2 lugares · 1 clase excedida/)).toBeInTheDocument()
  })

  it('DI92_cardShowsNameTypePhoneAndNoPrepayment', async () => {
    await openToday(
      todayBody([
        todayLesson(1, {
          bookings: [
            todayBooking(11, 'Ana G.', { type: 'DROP_IN', prepaymentStatus: 'NOT_PREPAID' }),
            todayBooking(12, 'Beto M.', { type: 'DROP_IN', prepaymentStatus: 'PREPAID' }),
          ],
        }),
      ]),
    )

    const ana = (await screen.findByRole('heading', { name: 'Ana G.' })).closest('li')
    const beto = screen.getByRole('heading', { name: 'Beto M.' }).closest('li')
    expect(ana).not.toBeNull()
    expect(within(ana as HTMLElement).getByText('Suelta')).toBeInTheDocument()
    expect(within(ana as HTMLElement).getByText('Sin pago previo')).toBeInTheDocument()
    expect(within(ana as HTMLElement).getByRole('link', { name: /Llamar a Ana G\./ }).getAttribute('href')).toMatch(
      /^tel:/,
    )
    expect(within(beto as HTMLElement).queryByText('Sin pago previo')).not.toBeInTheDocument()
  })

  it('DI126_theLeadTeachersCardShowsAdeudaOrAlDiaOnlyWhenTheApiSendsTheStanding', async () => {
    await openToday(
      todayBody([
        todayLesson(1, {
          bookings: [
            todayBooking(11, 'Ana G.', { paymentStanding: 'IN_ARREARS' }),
            todayBooking(12, 'Beto M.', { paymentStanding: 'UP_TO_DATE' }),
            todayBooking(13, 'Cora L.'),
          ],
        }),
      ]),
    )

    const card = async (name: string) =>
      within((await screen.findByRole('heading', { name })).closest('li') as HTMLElement)
    const ana = await card('Ana G.')
    expect(ana.getByText('Adeuda')).toBeInTheDocument()
    expect(ana.queryByText('Al día')).not.toBeInTheDocument()
    const beto = await card('Beto M.')
    expect(beto.getByText('Al día')).toBeInTheDocument()
    const cora = await card('Cora L.')
    expect(cora.queryByText('Adeuda')).not.toBeInTheDocument()
    expect(cora.queryByText('Al día')).not.toBeInTheDocument()
  })

  it('DI126_theAssistantTeachersCardShowsNoStanding', async () => {
    await openToday(
      todayBody([todayLesson(1, { bookings: [todayBooking(11, 'Ana G.')] })]),
      'ASSISTANT_TEACHER',
    )

    const ana = within((await screen.findByRole('heading', { name: 'Ana G.' })).closest('li') as HTMLElement)
    expect(ana.queryByText('Adeuda')).not.toBeInTheDocument()
    expect(ana.queryByText('Al día')).not.toBeInTheDocument()
  })

  it('DI126_theStandingSitsNextToSinPagoPrevio', async () => {
    await openToday(
      todayBody([
        todayLesson(1, {
          bookings: [
            todayBooking(11, 'Ana G.', { prepaymentStatus: 'NOT_PREPAID', paymentStanding: 'IN_ARREARS' }),
          ],
        }),
      ]),
    )

    const ana = within((await screen.findByRole('heading', { name: 'Ana G.' })).closest('li') as HTMLElement)
    expect(ana.getByText('Sin pago previo')).toBeInTheDocument()
    expect(ana.getByText('Adeuda')).toBeInTheDocument()
  })

  it('DI92_cardHeaderHoldsNameAndTypeInTheSameRow', async () => {
    await openToday(
      todayBody([
        todayLesson(1, {
          bookings: [todayBooking(11, 'María de los Ángeles Fernández', { type: 'DROP_IN' })],
        }),
      ]),
    )

    const heading = await screen.findByRole('heading', { name: 'María de los Ángeles Fernández' })
    const header = within(heading.closest('li') as HTMLElement).getByTestId('card-header')
    expect(within(header).getByRole('heading', { name: 'María de los Ángeles Fernández' })).toBeInTheDocument()
    expect(within(header).getByText('Suelta')).toBeInTheDocument()
  })

  it('D29_theSecondaryTeacherSeesTheSameScreenWithoutPaymentText', async () => {
    await openToday(todayBody([todayLesson(1)]), 'ASSISTANT_TEACHER')

    expect(await screen.findByRole('heading', { name: 'Lucía P.' })).toBeInTheDocument()
    expect(screen.queryByText(/pago/i)).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: /Llamar a Lucía P\./ })).toBeInTheDocument()
  })

  it('DI92_theOrderOfTheStudentsNeverChangesAfterARefetch', async () => {
    let calls = 0
    stubApi({
      [TODAY]: () => {
        calls += 1
        const first = todayBooking(11, 'Zoe A.', calls > 1 ? { status: 'PRESENT', allowedMarks: ['ABSENT'] } : {})
        return jsonResponse(200, todayBody([todayLesson(1, { bookings: [first, todayBooking(12, 'Ana B.')] })]))
      },
      'GET /api/v1/pending-items': () => jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
    })
    const queryClient: QueryClient = createTestQueryClient()
    renderApp({ role: 'LEAD_TEACHER', path: '/today', queryClient })
    await screen.findByRole('heading', { name: 'Zoe A.' })

    await act(() => queryClient.invalidateQueries({ queryKey: ['today'] }))

    await waitFor(() => expect(screen.getByText('Se puede corregir hasta las 23:59.')).toBeInTheDocument())
    const names = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    expect(names).toEqual(['Zoe A.', 'Ana B.'])
  })

  it('DI102_aLessonWithoutBookingsSaysSo', async () => {
    await openToday(todayBody([todayLesson(1, { bookings: [], expectedCount: 0, pendingAttendanceCount: 0 })]))

    expect(await screen.findByText('Nadie reservó esta clase.')).toBeInTheDocument()
  })

  it('CU05_noLessonsTodayShowsTheNextOne', async () => {
    await openToday(
      todayBody([], { nextLesson: { slotId: 4, lessonDate: '2026-11-10', startTime: '18:00', endTime: '20:00' } }),
    )

    expect(await screen.findByRole('heading', { name: 'Hoy no hay clases' })).toBeInTheDocument()
    expect(screen.getByText('Nadie viene al taller hoy.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Próxima clase' })).toBeInTheDocument()
    expect(screen.getByText('martes 10 de noviembre')).toBeInTheDocument()
    expect(screen.getByText('18:00 a 20:00')).toBeInTheDocument()
  })

  it('DI233_aClosedLessonShowsItsReasonWithoutStudentsOrMarks', async () => {
    await openToday(
      todayBody([
        todayLesson(1, { phase: 'UPCOMING', closed: true, closureReason: 'Feriado <b>local</b>' }),
        todayLesson(2, { phase: 'UPCOMING', startTime: '20:30', endTime: '22:30' }),
      ]),
      'LEAD_TEACHER',
      '/today?slot=1',
    )

    expect(await screen.findByRole('heading', { level: 2, name: 'Clase cerrada' })).toBeInTheDocument()
    expect(screen.getByText('Motivo: Feriado <b>local</b>')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '18:00 a 20:00 · cerrada' })).toHaveAttribute('aria-pressed', 'true')
    expect(screen.queryByText(/Falta registrar/)).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Presente|Ausente/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Cerrar esta clase' })).not.toBeInTheDocument()
  })

  it('DI233_withEveryLessonClosedTodayShowsTheNextOne', async () => {
    await openToday(
      todayBody([todayLesson(1, { phase: 'UPCOMING', closed: true, closureReason: 'Feriado' })], {
        nextLesson: { slotId: 4, lessonDate: '2026-11-10', startTime: '18:00', endTime: '20:00' },
      }),
      'ASSISTANT_TEACHER',
    )

    expect(await screen.findByRole('heading', { name: 'Clase cerrada' })).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Próxima clase' })).toBeInTheDocument()
    expect(screen.getByText('martes 10 de noviembre')).toBeInTheDocument()
  })

  it('DI238_theLeadTeacherSeesCerrarEstaClaseOnAnUpcomingLesson', async () => {
    await openToday(todayBody([todayLesson(2, { phase: 'UPCOMING' })]))

    const link = await screen.findByRole('link', { name: 'Cerrar esta clase' })
    expect(link).toHaveAttribute('href', '/slots/close-lesson?slot=2&date=2026-11-05')
  })

  it('DI238_noCerrarEstaClaseOnALessonInProgressOrFinished', async () => {
    await openToday(threeLessons())
    await screen.findByRole('button', { name: '18:00 a 20:00 · en curso' })
    expect(screen.queryByRole('link', { name: 'Cerrar esta clase' })).not.toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: /10:00 a 12:00/ }))
    expect(screen.queryByRole('link', { name: 'Cerrar esta clase' })).not.toBeInTheDocument()
  })

  it('DI238_theAssistantTeacherNeverSeesCerrarEstaClase', async () => {
    await openToday(todayBody([todayLesson(2, { phase: 'UPCOMING' })]), 'ASSISTANT_TEACHER')

    await screen.findByText('Falta registrar: 1 de 1')
    expect(screen.queryByRole('link', { name: 'Cerrar esta clase' })).not.toBeInTheDocument()
  })

  it('CU05_noLessonsAndNoNextOneSaysThereAreNoActiveSlots', async () => {
    await openToday(todayBody([]))

    expect(await screen.findByText('No hay turnos activos.')).toBeInTheDocument()
  })

  it('RNF01_loadingShowsTextFirst', async () => {
    stubApi({
      [TODAY]: () => new Promise<Response>(() => {}),
      'GET /api/v1/pending-items': () => new Promise<Response>(() => {}),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    expect(await screen.findByText('Cargando el día…')).toBeInTheDocument()
  })

  it('RNF01_errorShowsTheWordErrorAndReintentarReads', async () => {
    let fail = true
    const fetchFn = stubApi({
      [TODAY]: () => (fail ? errorResponse(500, 'internal', 'Falló.') : jsonResponse(200, todayBody([todayLesson(1)]))),
      'GET /api/v1/pending-items': () => jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/today' })

    expect(await screen.findByText(/No pudimos cargar el día/)).toBeInTheDocument()
    expect(screen.getByText('Error:')).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByRole('heading', { name: 'Lucía P.' })).toBeInTheDocument()
    expect(requestsTo(fetchFn, TODAY).length).toBeGreaterThanOrEqual(3)
  })

  it('DI103_offlineKeepsTheDataAndShowsTheNotice', async () => {
    await openToday(todayBody([todayLesson(1)]))
    await screen.findByRole('heading', { name: 'Lucía P.' })

    act(() => onlineManager.setOnline(false))

    expect(await screen.findByText(/Sin conexión: lo que ves puede no estar al día\./)).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Lucía P.' })).toBeInTheDocument()
  })
})
