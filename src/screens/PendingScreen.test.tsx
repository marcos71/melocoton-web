import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { LATE_HINT, ALL_MARKED_TEXT } from '../lib/lateAttendance'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'

const PENDING = 'GET /api/v1/pending-items'

function item(bookingId: number, name: string, lessonDate: string, phone = '11 5555-0101') {
  return {
    bookingId,
    slotId: 1,
    lessonDate,
    startTime: '18:00',
    endTime: '20:00',
    student: { id: bookingId, name, phone },
  }
}

function request(id: number, name: string, standing: 'UP_TO_DATE' | 'IN_ARREARS' | null = null) {
  return {
    id,
    createdAt: '2026-10-30T15:00:00Z',
    student: { id, name },
    original: { bookingId: 100 + id, kind: 'ABSENCE', lessonDate: '2026-10-22' },
    target: { slotId: 3, lessonDate: '2026-11-12', startTime: '10:00', endTime: '12:00' },
    paymentStanding: standing,
  }
}

function withdrawal(id: number, name: string, reason: string | null = null) {
  return {
    id,
    studentId: 40 + id,
    studentName: name,
    createdAt: '2026-10-30T15:00:00Z',
    reason,
    paymentStanding: null,
  }
}

function pendingBody(
  items: ReturnType<typeof item>[],
  requests: ReturnType<typeof request>[] = [],
  withdrawals: ReturnType<typeof withdrawal>[] = [],
) {
  return {
    total: items.length + requests.length + withdrawals.length,
    makeupRequests: { count: requests.length, items: requests },
    withdrawalRequests: { count: withdrawals.length, items: withdrawals },
    unrecordedBookings: { count: items.length, items },
  }
}

afterEach(() => onlineManager.setOnline(true))

describe('PendingScreen: make-up requests (T-d)', () => {
  const requestsGroup = () => screen.findByRole('region', { name: /Solicitudes de recuperación/ })

  it('DI140_requestsKeepTheApiOrder', async () => {
    stubApi({
      [PENDING]: () =>
        jsonResponse(200, pendingBody([], [request(2, 'Zoe Paz'), request(1, 'Ana Gil')])),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    const group = await requestsGroup()
    expect(within(group).getByRole('heading', { name: 'Solicitudes de recuperación (2)', level: 2 })).toBeInTheDocument()
    expect(within(group).getByText(/arriba, la que vence primero/)).toBeInTheDocument()
    const names = within(group).getAllByRole('heading', { level: 3 }).map((heading) => heading.textContent)
    expect(names).toEqual(['Zoe Paz', 'Ana Gil'])
    const card = within(group).getAllByRole('listitem')[0] as HTMLElement
    expect(card).toHaveTextContent('Ausencia del Jue 22 de oct')
    expect(card).toHaveTextContent('Pide: Jue 12 de nov, 10:00 a 12:00')
    expect(card).toHaveTextContent('Pedida el 30/10')
    // The group goes above "Asistencia sin marcar".
    const headings = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    expect(headings).toEqual(['Solicitudes de recuperación (2)', 'Solicitudes de baja (0)', 'Asistencia sin marcar (0)'])
  })

  it('DI218_anExceptionalRequestNamesTheClosedLessonAndItsKind', async () => {
    const exceptional = {
      ...request(1, 'Ana Gil'),
      original: { bookingId: 101, kind: 'EXCEPTIONAL', lessonDate: '2026-10-22' },
    }
    stubApi({ [PENDING]: () => jsonResponse(200, pendingBody([], [exceptional, request(2, 'Zoe Paz')])) })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    const group = await requestsGroup()
    const [first, second] = within(group).getAllByRole('listitem')
    expect(first).toHaveTextContent('Clase cerrada del Jue 22 de oct · Recuperación excepcional')
    expect(first).not.toHaveTextContent('Ausencia del')
    expect(second).toHaveTextContent('Ausencia del Jue 22 de oct')
  })

  it('DI154_assistantTeacherDoesNotSeeTheRequestsGroup', async () => {
    stubApi({ [PENDING]: () => jsonResponse(200, pendingBody([], [request(1, 'Ana Gil')])) })
    renderApp({ role: 'ASSISTANT_TEACHER', path: '/pending' })

    await screen.findByRole('heading', { name: 'Asistencia sin marcar (0)' })
    expect(screen.queryByText(/Solicitudes de recuperación/)).not.toBeInTheDocument()
  })

  it('DI154_showsPaymentStandingAsText', async () => {
    stubApi({
      [PENDING]: () =>
        jsonResponse(
          200,
          pendingBody([], [request(1, 'Ana Gil', 'IN_ARREARS'), request(2, 'Zoe Paz', 'UP_TO_DATE'), request(3, 'Eva Roca')]),
        ),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    const cards = within(await requestsGroup()).getAllByRole('listitem')
    expect(cards[0]).toHaveTextContent('Pago: Adeuda')
    expect(cards[0]).not.toHaveTextContent('Error')
    expect(cards[1]).toHaveTextContent('Pago: Al día')
    expect(cards[2]).not.toHaveTextContent('Pago:')
  })

  it('DI96_emptyRequestsText', async () => {
    stubApi({ [PENDING]: () => jsonResponse(200, pendingBody([])) })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    const group = await requestsGroup()
    expect(
      within(group).getByText('No hay solicitudes pendientes. Cuando alguien pida una recuperación, aparece acá.'),
    ).toBeInTheDocument()
  })

  it('DI96_resolveOpensTheDetail', async () => {
    stubApi({ [PENDING]: () => jsonResponse(200, pendingBody([], [request(7, 'Ana Gil')])) })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    const link = await screen.findByRole('link', { name: 'Resolver la solicitud de Ana Gil' })
    expect(link).toHaveAttribute('href', '/pending/makeup-requests/7')
    expect(link).toHaveTextContent('Resolver')
  })

  it('DI96_showsTheNoticeFromTheRouterState', async () => {
    stubApi({ [PENDING]: () => jsonResponse(200, pendingBody([])) })
    renderApp({
      role: 'LEAD_TEACHER',
      path: '/pending',
      state: { notice: { kind: 'success', text: 'Aprobada. Reservamos lugar a Lucía P.' } },
    })

    expect(await screen.findByText(/Aprobada\. Reservamos lugar a Lucía P\./)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: /Cerrar/ }))
    expect(screen.queryByText(/Reservamos lugar/)).not.toBeInTheDocument()
  })
})

describe('PendingScreen: withdrawal requests (DI-96)', () => {
  const withdrawalsGroup = () => screen.findByRole('region', { name: /Solicitudes de baja/ })

  it('DI96_withdrawalRequestsKeepTheApiOrder', async () => {
    stubApi({
      [PENDING]: () =>
        jsonResponse(
          200,
          pendingBody([], [], [withdrawal(2, 'Zoe Paz', 'Me mudo'), withdrawal(1, 'Ana Gil')]),
        ),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    const group = await withdrawalsGroup()
    expect(within(group).getByRole('heading', { name: 'Solicitudes de baja (2)', level: 2 })).toBeInTheDocument()
    const cards = within(group).getAllByRole('listitem')
    expect(cards.map((card) => within(card).getByRole('heading', { level: 3 }).textContent)).toEqual([
      'Zoe Paz',
      'Ana Gil',
    ])
    expect(cards[0]).toHaveTextContent('Me mudo')
    expect(cards[0]).toHaveTextContent('Pedida el 30/10')
    expect(cards[1]).not.toHaveTextContent('Motivo')
  })

  it('DI96_assistantTeacherDoesNotSeeWithdrawals', async () => {
    stubApi({ [PENDING]: () => jsonResponse(200, pendingBody([], [], [withdrawal(1, 'Ana Gil')])) })
    renderApp({ role: 'ASSISTANT_TEACHER', path: '/pending' })

    await screen.findByRole('heading', { name: /Asistencia sin marcar/ })
    expect(screen.queryByRole('heading', { name: /Solicitudes de baja/ })).not.toBeInTheDocument()
  })

  it('DI169_resolveOpensTheWithdrawalRequestScreen', async () => {
    stubApi({ [PENDING]: () => jsonResponse(200, pendingBody([], [], [withdrawal(7, 'Ana Gil')])) })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    const link = await screen.findByRole('link', { name: 'Resolver la baja de Ana Gil' })
    expect(link).toHaveAttribute('href', '/pending/withdrawal-requests/7')
    expect(link).toHaveTextContent('Resolver baja')
  })

  it('DI96_withdrawalStandingIsABadgeInText', async () => {
    stubApi({
      [PENDING]: () =>
        jsonResponse(200, {
          ...pendingBody([], [], []),
          withdrawalRequests: {
            count: 1,
            items: [{ ...withdrawal(1, 'Ana Gil'), paymentStanding: 'IN_ARREARS' }],
          },
        }),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    expect(within(await withdrawalsGroup()).getByText('Adeuda')).toBeInTheDocument()
  })

  it('DI96_emptyWithdrawalGroupText', async () => {
    stubApi({ [PENDING]: () => jsonResponse(200, pendingBody([])) })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    expect(within(await withdrawalsGroup()).getByText('No hay solicitudes de baja.')).toBeInTheDocument()
  })
})

describe('PendingScreen', () => {
  it('DI94_showsTheUnrecordedBookingsInTheOrderOfTheApi', async () => {
    stubApi({
      [PENDING]: () =>
        jsonResponse(200, pendingBody([item(2, 'Zoe Paz', '2026-11-04'), item(1, 'Ana Gil', '2026-11-03')])),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    expect(await screen.findByRole('heading', { name: 'Pendientes', level: 1 })).toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: 'Asistencia sin marcar (2)' })).toBeInTheDocument()
    expect(screen.getByText(LATE_HINT)).toBeInTheDocument()
    const rows = screen.getAllByRole('listitem').filter((row) => within(row).queryByText(/Sin registrar/))
    expect(rows.map((row) => within(row).getByText(/Paz|Gil/).textContent)).toEqual(['Zoe Paz', 'Ana Gil'])
    expect(rows).toHaveLength(2)
    expect(screen.getByText('mié 4 nov · 18:00 a 20:00')).toBeInTheDocument()
  })

  it('DI51_thePhoneIsATelLink', async () => {
    stubApi({ [PENDING]: () => jsonResponse(200, pendingBody([item(1, 'Ana Gil', '2026-11-03')])) })
    renderApp({ role: 'ASSISTANT_TEACHER', path: '/pending' })

    const link = await screen.findByRole('link', { name: /Llamar a Ana Gil/ })
    expect(link.getAttribute('href')).toMatch(/^tel:/)
  })

  it('DI94_loadingShowsTextFirst', async () => {
    stubApi({ [PENDING]: () => new Promise<Response>(() => {}) })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    expect(await screen.findByText('Cargando los pendientes…')).toBeInTheDocument()
  })

  it('DI94_errorShowsTheWordErrorAndReintentarRefetches', async () => {
    let fail = true
    const fetchFn = stubApi({
      [PENDING]: () =>
        fail ? errorResponse(500, 'internal', 'Falló.') : jsonResponse(200, pendingBody([])),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    expect(await screen.findByText(/No pudimos cargar los pendientes/)).toBeInTheDocument()
    expect(screen.getByText('Error:')).toBeInTheDocument()
    fail = false
    const before = requestsTo(fetchFn, PENDING).length
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByRole('heading', { name: 'Asistencia sin marcar (0)' })).toBeInTheDocument()
    expect(requestsTo(fetchFn, PENDING).length).toBeGreaterThan(before)
  })

  it('DI94_emptyExplainsThereIsNothingPending', async () => {
    stubApi({ [PENDING]: () => jsonResponse(200, pendingBody([])) })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    expect(await screen.findByRole('heading', { name: 'Asistencia sin marcar (0)' })).toBeInTheDocument()
    expect(
      screen.getByText('No quedó asistencia sin marcar en los últimos 30 días.'),
    ).toBeInTheDocument()
  })

  it('DI103_offlineKeepsTheDataAndShowsTheNotice', async () => {
    stubApi({ [PENDING]: () => jsonResponse(200, pendingBody([item(1, 'Ana Gil', '2026-11-03')])) })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })
    await screen.findByText('Ana Gil')

    act(() => onlineManager.setOnline(false))

    await waitFor(() =>
      expect(screen.getByText(/Sin conexión: lo que ves puede no estar al día\./)).toBeInTheDocument(),
    )
    expect(screen.getByText('Ana Gil')).toBeInTheDocument()
  })

  it('DI94_backGoesToHoy', async () => {
    stubApi({ [PENDING]: () => jsonResponse(200, pendingBody([])) })
    renderApp({ role: 'LEAD_TEACHER', path: '/pending' })

    expect(await screen.findByRole('link', { name: 'Volver a Hoy' })).toHaveAttribute('href', '/today')
  })

  it('RF02_aStudentCannotOpenPending', async () => {
    stubApi({})
    renderApp({ role: 'STUDENT', path: '/pending' })

    await waitFor(() => expect(screen.getByTestId('location')).toHaveTextContent('/home'))
    expect(screen.queryByRole('heading', { name: 'Pendientes' })).not.toBeInTheDocument()
  })

  describe('late attendance (DI-106, DI-107)', () => {
    const LATE = 'POST /api/v1/bookings/1/late-attendance'

    function attendance(status: string, type = 'FIXED') {
      return jsonResponse(200, { booking: { id: 1, lessonDate: '2026-11-03', slotId: 1, status, type } })
    }

    /** A list the server shrinks when the late mark is saved, as the real API does. */
    function stubList(
      initial: ReturnType<typeof item>[],
      late: (request: Request) => Response | Promise<Response>,
      shrinkOnLate = true,
    ) {
      let items = initial
      return stubApi({
        [PENDING]: () => jsonResponse(200, pendingBody(items)),
        'GET /api/v1/today': () => jsonResponse(200, { date: '2026-11-05', lessons: [], nextLesson: null }),
        [LATE]: async (request) => {
          const response = await late(request)
          if (shrinkOnLate) items = items.filter((entry) => entry.bookingId !== 1)
          return response
        },
      })
    }

    const ana = () => item(1, 'Ana Gil', '2026-11-03')
    const zoe = () => item(2, 'Zoe Paz', '2026-11-04')

    async function open(items = [ana()]) {
      renderApp({ role: 'LEAD_TEACHER', path: '/pending' })
      await screen.findByText(items[0]?.student.name ?? '')
    }

    it('DI106_aRowShowsAusenteOnTheLeftAndPresenteOnTheRight', async () => {
      stubList([ana()], () => attendance('PRESENT'))
      await open()

      const buttons = within(screen.getByRole('listitem')).getAllByRole('button')
      expect(buttons.map((button) => button.textContent)).toEqual(['Ausente', 'Presente'])
    })

    it('DI107_tappingPresenteAsksForConfirmationAndFocusesThePrompt', async () => {
      const fetchFn = stubList([ana()], () => attendance('PRESENT'))
      await open()

      await userEvent.click(screen.getByRole('button', { name: 'Presente' }))

      const prompt = screen.getByText('¿Marcar a Ana Gil como Presente? Después no se puede corregir.')
      expect(prompt).toHaveFocus()
      expect(screen.getByRole('button', { name: 'Cancelar' })).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Marcar Presente' })).toBeInTheDocument()
      expect(requestsTo(fetchFn, LATE)).toHaveLength(0)
    })

    it('DI107_cancelarReturnsTheFocusAndPostsNothing', async () => {
      const fetchFn = stubList([ana()], () => attendance('PRESENT'))
      await open()
      await userEvent.click(screen.getByRole('button', { name: 'Presente' }))

      await userEvent.click(screen.getByRole('button', { name: 'Cancelar' }))

      expect(screen.getByRole('button', { name: 'Presente' })).toHaveFocus()
      expect(screen.queryByText(/Después no se puede corregir/)).not.toBeInTheDocument()
      expect(requestsTo(fetchFn, LATE)).toHaveLength(0)
    })

    it('DI106_confirmingPostsTheMarkAndEveryButtonWaitsWhileSaving', async () => {
      let release: (response: Response) => void = () => {}
      const fetchFn = stubList(
        [ana(), zoe()],
        () =>
          new Promise<Response>((resolve) => {
            release = resolve
          }),
      )
      await open([ana(), zoe()])
      await userEvent.click(within(screen.getAllByRole('listitem')[0] as HTMLElement).getByRole('button', { name: 'Presente' }))

      await userEvent.click(screen.getByRole('button', { name: 'Marcar Presente' }))

      expect(await screen.findByRole('button', { name: 'Guardando…' })).toBeDisabled()
      for (const button of screen.getAllByRole('button', { name: /^(Ausente|Presente|Cancelar)$/ })) {
        expect(button).toBeDisabled()
      }
      const [request] = requestsTo(fetchFn, LATE)
      expect(await request?.json()).toEqual({ status: 'PRESENT' })
      release(attendance('PRESENT'))
      await screen.findByText('Guardado. Ana Gil quedó Presente.')
    })

    it('DI107_onSuccessTheRowStaysWithItsOutcomeAndTheCountDrops', async () => {
      stubList([ana(), zoe()], () => attendance('PRESENT'))
      await open([ana(), zoe()])
      await userEvent.click(within(screen.getAllByRole('listitem')[0] as HTMLElement).getByRole('button', { name: 'Presente' }))
      await userEvent.click(screen.getByRole('button', { name: 'Marcar Presente' }))

      const saved = await screen.findByText('Guardado. Ana Gil quedó Presente.')

      expect(await screen.findByRole('heading', { name: 'Asistencia sin marcar (1)' })).toBeInTheDocument()
      const row = screen.getAllByRole('listitem')[0] as HTMLElement
      expect(within(row).getByText('Ana Gil')).toBeInTheDocument()
      expect(within(row).getByText('Presente')).toBeInTheDocument()
      expect(within(row).queryByRole('button')).not.toBeInTheDocument()
      expect(saved.parentElement).toHaveFocus()
    })

    it('DI106_ausenteOnAFixedBookingShowsAusenteARecuperar', async () => {
      stubList([ana()], () => attendance('ABSENT_RECOVERABLE'))
      await open()
      await userEvent.click(screen.getByRole('button', { name: 'Ausente' }))
      await userEvent.click(screen.getByRole('button', { name: 'Marcar Ausente' }))

      expect(await screen.findByText('Guardado. Ana Gil quedó Ausente a recuperar.')).toBeInTheDocument()
      expect(screen.getByText('Ausente a recuperar')).toBeInTheDocument()
    })

    const DI109_TEXT =
      'La asistencia de Ana Gil ya estaba cargada, seguramente por la otra docente. Tu marca no se guardó.'

    it('DI109_aStatusConflictSaysTheMarkWasNotSavedWithoutError', async () => {
      const fetchFn = stubList([ana(), zoe()], () =>
        errorResponse(
          409,
          'status_conflict',
          'Esta reserva ya no está sin registrar: puede que otra docente ya haya cargado la asistencia.',
        ),
      )
      await open([ana(), zoe()])
      await userEvent.click(within(screen.getAllByRole('listitem')[0] as HTMLElement).getByRole('button', { name: 'Presente' }))
      await userEvent.click(screen.getByRole('button', { name: 'Marcar Presente' }))

      const text = await screen.findByText(DI109_TEXT)
      expect(text).toHaveAttribute('role', 'status')
      expect(screen.queryByText(/Esta reserva ya no está sin registrar/)).not.toBeInTheDocument()
      await waitFor(() =>
        expect(screen.getByRole('heading', { name: 'Asistencia sin marcar (1)' })).toBeInTheDocument(),
      )
      const row = screen.getAllByRole('listitem')[0] as HTMLElement
      expect(within(row).queryByText('Error:')).not.toBeInTheDocument()
      expect(within(row).queryByRole('alert')).not.toBeInTheDocument()
      expect(within(row).queryByRole('button')).not.toBeInTheDocument()
      expect(within(row).queryByText('Sin registrar')).not.toBeInTheDocument()
      expect(within(row).getByRole('link', { name: /Llamar a Ana Gil/ })).toBeInTheDocument()
      expect(text.parentElement).toHaveFocus()
      expect(requestsTo(fetchFn, LATE)).toHaveLength(1)
    })

    it('DI106_aWindowClosed409ShowsTheApiMessageAndNoButtons', async () => {
      const code = 'late_attendance_window_closed'
      const message = 'Pasaron más de 30 días desde la clase.'
      stubList([ana(), zoe()], () => errorResponse(409, code, message))
      await open([ana(), zoe()])
      await userEvent.click(within(screen.getAllByRole('listitem')[0] as HTMLElement).getByRole('button', { name: 'Presente' }))
      await userEvent.click(screen.getByRole('button', { name: 'Marcar Presente' }))

      expect(await screen.findByText(message)).toBeInTheDocument()
      await waitFor(() =>
        expect(screen.getByRole('heading', { name: 'Asistencia sin marcar (1)' })).toBeInTheDocument(),
      )
      const row = screen.getAllByRole('listitem')[0] as HTMLElement
      expect(within(row).getByText('Ana Gil')).toBeInTheDocument()
      expect(within(row).getByText('Error:')).toBeInTheDocument()
      expect(within(row).queryByRole('button')).not.toBeInTheDocument()
      expect(within(row).queryByText('Sin registrar')).not.toBeInTheDocument()
      expect(within(row).getByRole('link', { name: /Llamar a Ana Gil/ })).toBeInTheDocument()
    })

    it('DI106_whenTheCallNeverArrivedTheButtonsComeBackWithTheError', async () => {
      stubList([ana()], () => Promise.reject(new TypeError('Failed to fetch')), false)
      await open()
      await userEvent.click(screen.getByRole('button', { name: 'Presente' }))
      await userEvent.click(screen.getByRole('button', { name: 'Marcar Presente' }))

      expect(await screen.findByText(/No pudimos conectar/)).toBeInTheDocument()
      expect(screen.getByText('Error:')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Ausente' })).toBeEnabled()
      expect(screen.getByRole('button', { name: 'Presente' })).toBeEnabled()
      expect(screen.getByText('Sin registrar')).toBeInTheDocument()
    })

    it('DI103_offlineBothMarksShowTheReasonInText', async () => {
      stubList([ana()], () => attendance('PRESENT'))
      await open()

      act(() => onlineManager.setOnline(false))

      await waitFor(() => expect(screen.getAllByText('Sin conexión. No se puede registrar ahora.')).toHaveLength(2))
      expect(screen.getByRole('button', { name: 'Ausente' })).toHaveAttribute('aria-disabled', 'true')
      expect(screen.getByRole('button', { name: 'Presente' })).toHaveAttribute('aria-disabled', 'true')
    })

    it('DI107_markingTheLastItemKeepsTheRowAndSaysNothingIsLeft', async () => {
      stubList([ana()], () => attendance('PRESENT'))
      await open()
      await userEvent.click(screen.getByRole('button', { name: 'Presente' }))
      await userEvent.click(screen.getByRole('button', { name: 'Marcar Presente' }))

      expect(await screen.findByText(ALL_MARKED_TEXT)).toBeInTheDocument()
      expect(screen.getByText('Guardado. Ana Gil quedó Presente.')).toBeInTheDocument()
      expect(screen.queryByText(LATE_HINT)).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Asistencia sin marcar (0)' })).toBeInTheDocument()
    })

    /** The first list loads; every later one fails, as when the connection drops after the mark. */
    function stubFailingRefetch(late: () => Response) {
      let calls = 0
      return stubApi({
        [PENDING]: () => {
          calls += 1
          return calls === 1
            ? jsonResponse(200, pendingBody([ana(), zoe()]))
            : errorResponse(503, 'service_unavailable', 'x')
        },
        'GET /api/v1/today': () => jsonResponse(200, { date: '2026-11-05', lessons: [], nextLesson: null }),
        [LATE]: late,
      })
    }

    async function markAnaPresent(fetchFn: ReturnType<typeof stubApi>) {
      await open([ana(), zoe()])
      await userEvent.click(within(screen.getAllByRole('listitem')[0] as HTMLElement).getByRole('button', { name: 'Presente' }))
      await userEvent.click(screen.getByRole('button', { name: 'Marcar Presente' }))
      // The initial call, the refetch and its one read retry.
      await waitFor(() => expect(requestsTo(fetchFn, PENDING).length).toBeGreaterThanOrEqual(3))
      await act(async () => {})
    }

    it('DI107_aFailedRefetchKeepsTheListAndTheConfirmation', async () => {
      const fetchFn = stubFailingRefetch(() => attendance('PRESENT'))
      await markAnaPresent(fetchFn)

      expect(screen.getByText('Guardado. Ana Gil quedó Presente.')).toBeInTheDocument()
      expect(screen.queryByText(/No pudimos cargar los pendientes/)).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Asistencia sin marcar (2)' })).toBeInTheDocument()
      const zoeRow = screen.getAllByRole('listitem')[1] as HTMLElement
      expect(within(zoeRow).getByRole('button', { name: 'Presente' })).toBeEnabled()
    })

    it('DI109_aConflictWithAFailedRefetchKeepsTheCardWithoutButtons', async () => {
      const fetchFn = stubFailingRefetch(() =>
        errorResponse(409, 'status_conflict', 'Esta reserva ya no está sin registrar.'),
      )
      await markAnaPresent(fetchFn)

      const row = screen.getAllByRole('listitem')[0] as HTMLElement
      expect(within(row).getByText(DI109_TEXT)).toBeInTheDocument()
      expect(within(row).queryByRole('button')).not.toBeInTheDocument()
      expect(within(row).queryByText('Sin registrar')).not.toBeInTheDocument()
      expect(screen.queryByText(/No pudimos cargar los pendientes/)).not.toBeInTheDocument()
    })

    it('DI106_aServerFailureIsNeverRetriedByItself', async () => {
      const fetchFn = stubList([ana()], () => errorResponse(500, 'internal', 'Falló.'), false)
      await open()
      await userEvent.click(screen.getByRole('button', { name: 'Presente' }))
      await userEvent.click(screen.getByRole('button', { name: 'Marcar Presente' }))

      expect(await screen.findByText('Algo falló en la API. Probá de nuevo en un rato.')).toBeInTheDocument()
      expect(requestsTo(fetchFn, LATE)).toHaveLength(1)
    })
  })
})
