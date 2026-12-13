import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { calendarBooking, candidate, cancelled, entitlements, scheduledExceptionalMakeup, scheduledMakeup } from '../test/calendarFixtures'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'

const CALENDAR = 'GET /api/v1/students/me/calendar'
const CANDIDATES = 'GET /api/v1/students/me/makeup-candidates'
const ENTITLEMENTS = 'GET /api/v1/students/me/makeup-entitlements'
const PAYMENTS = 'GET /api/v1/students/me/payments'
const REQUESTS = 'GET /api/v1/students/me/makeup-requests'
const CANCEL = 'POST /api/v1/students/me/bookings/20/cancel'

const upToDate = { enrollmentType: 'MONTHLY', paymentStanding: 'UP_TO_DATE', owedMonths: [], dropInBookings: [], payments: [] }
const inArrears = { ...upToDate, paymentStanding: 'IN_ARREARS', owedMonths: ['2026-10'] }

type Routes = Parameters<typeof stubApi>[0]

function stubCalendar(routes: Routes = {}) {
  return stubApi({
    [CALENDAR]: () => jsonResponse(200, { bookings: [calendarBooking(1), scheduledMakeup] }),
    [CANDIDATES]: () => jsonResponse(200, []),
    [ENTITLEMENTS]: () => jsonResponse(200, entitlements),
    [PAYMENTS]: () => jsonResponse(200, upToDate),
    [REQUESTS]: () => jsonResponse(200, []),
    ...routes,
  })
}

function openRequest(status = 'PENDING') {
  return {
    id: 7,
    status,
    studentId: 1,
    createdAt: '2026-11-01T12:00:00Z',
    original: { bookingId: 5, kind: 'ABSENCE', lessonDate: '2026-10-29' },
    target: { slotId: 3, lessonDate: '2026-11-10', startTime: '18:00', endTime: '20:00' },
  }
}

/** Thursday 5 of November 2026, 12:00 in the workshop. */
function at(iso: string) {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date(iso))
}

beforeEach(() => at('2026-11-05T15:00:00Z'))
afterEach(() => {
  vi.useRealTimers()
  onlineManager.setOnline(true)
})

function renderCalendar(path = '/calendar') {
  return renderApp({ role: 'STUDENT', path })
}

describe('CalendarScreen', () => {
  it('RF12_eachBookingShowsTypeAndStatusInText', async () => {
    stubCalendar()
    renderCalendar()

    expect(await screen.findByRole('heading', { name: 'Clases de noviembre' })).toBeInTheDocument()
    const fixed = (await screen.findByText('Mar 3 · 18:00 a 20:00')).closest('li')
    expect(fixed).not.toBeNull()
    expect(within(fixed as HTMLElement).getByText('Fija')).toBeInTheDocument()
    expect(within(fixed as HTMLElement).getByText('Presente')).toBeInTheDocument()
    const makeup = screen.getByText('Mar 10 · 18:00 a 20:00').closest('li') as HTMLElement
    expect(within(makeup).getByText('Recuperación')).toBeInTheDocument()
    expect(within(makeup).getByText('Prevista')).toBeInTheDocument()
    expect(within(makeup).getByText('Recupera la clase del jue 29 de oct')).toBeInTheDocument()
  })

  it('RF12_cancelledShowsItsReason', async () => {
    stubCalendar({
      [CALENDAR]: () =>
        jsonResponse(200, {
          bookings: [calendarBooking(2, { status: 'CANCELLED', cancellationReason: 'WORKSHOP_CLOSURE' })],
        }),
    })
    renderCalendar()

    expect(await screen.findByText('Motivo: Cierre del taller')).toBeInTheDocument()
    expect(screen.getByText('Cancelada')).toBeInTheDocument()
  })

  it('CP13_originalShowsNoRecuperable', async () => {
    stubCalendar({
      [CALENDAR]: () =>
        jsonResponse(200, { bookings: [calendarBooking(2, { lessonDate: '2026-11-03', status: 'NOT_RECOVERABLE' })] }),
    })
    renderCalendar()

    expect(await screen.findByText('No recuperable')).toBeInTheDocument()
  })

  it('RF12_anAbsenceToRecoverShowsItsDeadline', async () => {
    stubCalendar({
      [CALENDAR]: () =>
        jsonResponse(200, {
          bookings: [calendarBooking(2, { status: 'ABSENT_RECOVERABLE', requestDeadline: '2027-01-29' })],
        }),
    })
    renderCalendar()

    expect(await screen.findByText('Podés pedirla hasta el 29/01/2027')).toBeInTheDocument()
  })

  it('DI247_recuperarViewShowsTheAbsencesThenTheMonthlyRecovery', async () => {
    stubCalendar({ [CANDIDATES]: () => jsonResponse(200, [candidate(5)]) })
    renderCalendar('/calendar?view=recuperar')

    const absences = await screen.findByRole('heading', { name: 'Clases a recuperar' })
    const months = await screen.findByRole('heading', { name: 'Recuperación por mes' })
    expect(absences.compareDocumentPosition(months) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('heading', { name: 'Clases de noviembre' })).not.toBeInTheDocument()
    const card = screen.getByText('Jue 29 de oct').closest('li') as HTMLElement
    expect(within(card).getByText('Ausente a recuperar')).toBeInTheDocument()
    expect(within(card).getByText('Podés pedirla hasta el 29/01/2027')).toBeInTheDocument()
    expect(within(card).getByRole('link', { name: 'Pedir recuperación' })).toHaveAttribute(
      'href',
      '/calendar/makeup?absence=5',
    )
  })

  it('DI247_defaultViewIsMisClasesWithTheCount', async () => {
    stubCalendar({ [CANDIDATES]: () => jsonResponse(200, [candidate(5)]) })
    renderCalendar()

    expect(await screen.findByRole('heading', { name: 'Clases de noviembre' })).toBeInTheDocument()
    expect(await screen.findByRole('tab', { name: 'Recuperar (1)' })).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByRole('tab', { name: 'Mis clases' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.queryByRole('heading', { name: 'Clases a recuperar' })).not.toBeInTheDocument()
  })

  it('DI247_countSkipsAReservedRecovery', async () => {
    stubCalendar({
      [CANDIDATES]: () => jsonResponse(200, [candidate(5), candidate(6, { entitlementStatus: 'RESERVED' })]),
    })
    renderCalendar()

    expect(await screen.findByRole('tab', { name: 'Recuperar (1)' })).toBeInTheDocument()
  })

  it('DI247_tappingRecuperarKeepsTheViewInTheUrl', async () => {
    stubCalendar({ [CANDIDATES]: () => jsonResponse(200, [candidate(5)]) })
    renderCalendar()

    await userEvent.click(await screen.findByRole('tab', { name: 'Recuperar (1)' }))

    expect(await screen.findByRole('heading', { name: 'Clases a recuperar' })).toBeInTheDocument()
    expect(screen.getByTestId('location').textContent).toMatch(/view=recuperar$/)
    expect(screen.queryByRole('navigation', { name: 'Mes del calendario' })).not.toBeInTheDocument()
  })

  it('DI247_switchingViewsKeepsTheMonth', async () => {
    stubCalendar({ [CANDIDATES]: () => jsonResponse(200, [candidate(5)]) })
    renderCalendar('/calendar?month=2026-10')

    expect(await screen.findByRole('heading', { name: 'Clases de octubre' })).toBeInTheDocument()
    await userEvent.click(await screen.findByRole('tab', { name: 'Recuperar (1)' }))
    expect(await screen.findByRole('heading', { name: 'Clases a recuperar' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('tab', { name: 'Mis clases' }))

    expect(await screen.findByRole('heading', { name: 'Clases de octubre' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/calendar?month=2026-10')
  })

  it('DI247_controlIsAlwaysShown', async () => {
    stubCalendar({
      [CANDIDATES]: () => jsonResponse(200, []),
      [ENTITLEMENTS]: () => jsonResponse(200, []),
    })
    renderCalendar()

    const recover = await screen.findByRole('tab', { name: 'Recuperar' })
    expect(recover).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByRole('tablist', { name: 'Vista del calendario' })).toBeInTheDocument()
  })

  it('DI247_recuperarWithNothingLeftSaysSo', async () => {
    stubCalendar({
      [CANDIDATES]: () => jsonResponse(200, []),
      [ENTITLEMENTS]: () => jsonResponse(200, []),
    })
    renderCalendar('/calendar?view=recuperar')

    expect(await screen.findByText('No tenés clases para recuperar.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Clases a recuperar' })).not.toBeInTheDocument()
  })

  it('DI48_requestIsInactiveWithTheMonthOwed', async () => {
    stubCalendar({
      [CANDIDATES]: () => jsonResponse(200, [candidate(5)]),
      [PAYMENTS]: () => jsonResponse(200, inArrears),
    })
    renderCalendar('/calendar?view=recuperar')

    expect(
      await screen.findByText('Adeudás octubre 2026. Cuando la docente registre tu pago vas a poder pedirla.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pedir recuperación' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByRole('link', { name: 'Pedir recuperación' })).not.toBeInTheDocument()
  })

  it('DI48_requestIsInactiveWithAnOpenRequest', async () => {
    stubCalendar({
      [CANDIDATES]: () => jsonResponse(200, [candidate(5)]),
      [REQUESTS]: () => jsonResponse(200, [openRequest('COUNTER_PROPOSED')]),
    })
    renderCalendar('/calendar?view=recuperar')

    expect(
      await screen.findByText('Ya tenés una solicitud abierta. Esperá la respuesta o cancelala desde Inicio.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pedir recuperación' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('DI48_aClosedRequestDoesNotBlock', async () => {
    stubCalendar({
      [CANDIDATES]: () => jsonResponse(200, [candidate(5)]),
      [REQUESTS]: () => jsonResponse(200, [openRequest('REJECTED')]),
    })
    renderCalendar('/calendar?view=recuperar')

    expect(await screen.findByRole('link', { name: 'Pedir recuperación' })).toBeInTheDocument()
  })

  it('CP05_absenceRequestableTomorrowIsInactive', async () => {
    stubCalendar({ [CANDIDATES]: () => jsonResponse(200, [candidate(5, { lessonDate: '2026-11-05', requestableFrom: '2026-11-06' })]) })
    renderCalendar('/calendar?view=recuperar')

    expect(await screen.findByText('La podés pedir desde mañana.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pedir recuperación' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('CP10_aReservedMonthIsInactiveWithItsReason', async () => {
    stubCalendar({ [CANDIDATES]: () => jsonResponse(200, [candidate(5, { entitlementStatus: 'RESERVED' })]) })
    renderCalendar('/calendar?view=recuperar')

    expect(await screen.findByText('La recuperación de octubre ya está reservada para otra clase.')).toBeInTheDocument()
  })

  it('DI48_offlineMakesRequestInactiveWithTheReason', async () => {
    stubCalendar({ [CANDIDATES]: () => jsonResponse(200, [candidate(5)]) })
    renderCalendar('/calendar?view=recuperar')
    await screen.findByRole('link', { name: 'Pedir recuperación' })

    act(() => onlineManager.setOnline(false))

    expect(await screen.findByText('Sin conexión: conectate para pedir la recuperación.')).toBeInTheDocument()
    expect(screen.getByText(/Sin conexión: lo que ves puede no estar al día\./)).toBeInTheDocument()
  })

  it('RF13_showsEachMonthEntitlement', async () => {
    stubCalendar()
    renderCalendar('/calendar?view=recuperar')

    const section = within(await screen.findByRole('region', { name: 'Recuperación por mes' }))
    const rows = await section.findAllByRole('listitem')
    expect(rows.map((row) => row.textContent)).toEqual([
      'Octubre 2026Disponible1 falta para recuperar',
    ])
  })

  it('DI166_aReservedMonthWithoutAbsencesIsListedAndAnEmptyOneIsNot', async () => {
    stubCalendar({
      [ENTITLEMENTS]: () =>
        jsonResponse(200, [
          { entitlementMonth: '2026-10', status: 'AVAILABLE', recoverableAbsences: 0 },
          { entitlementMonth: '2026-11', status: 'RESERVED', recoverableAbsences: 0 },
        ]),
    })
    renderCalendar('/calendar?view=recuperar')

    const section = within(await screen.findByRole('region', { name: 'Recuperación por mes' }))
    expect((await section.findAllByRole('listitem')).map((row) => row.textContent)).toEqual(['Noviembre 2026En curso'])
  })

  it('DI166_noMonthToShowHidesTheSection', async () => {
    stubCalendar({
      [ENTITLEMENTS]: () =>
        jsonResponse(200, [{ entitlementMonth: '2026-10', status: 'AVAILABLE', recoverableAbsences: 0 }]),
    })
    renderCalendar('/calendar?view=recuperar')

    expect(await screen.findByText('No tenés clases para recuperar.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Recuperación por mes' })).not.toBeInTheDocument()
  })

  it('RF13_aDropInStudentSeesNoAbsencesNorEntitlements', async () => {
    stubCalendar({
      [CANDIDATES]: () => jsonResponse(200, []),
      [ENTITLEMENTS]: () => jsonResponse(200, []),
      [PAYMENTS]: () => jsonResponse(200, { ...upToDate, enrollmentType: 'DROP_IN', paymentStanding: null }),
    })
    renderCalendar('/calendar?view=recuperar')

    expect(await screen.findByText('No tenés clases para recuperar.')).toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Clases a recuperar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('heading', { name: 'Recuperación por mes' })).not.toBeInTheDocument()
  })

  it('RF12_monthNavigationLoadsTheOtherMonth', async () => {
    const fetchFn = stubCalendar({
      [CALENDAR]: (request) =>
        jsonResponse(200, {
          bookings:
            new URL(request.url).searchParams.get('month') === '2026-10'
              ? [calendarBooking(9, { lessonDate: '2026-10-06' })]
              : [calendarBooking(1)],
        }),
    })
    renderCalendar()
    await screen.findByText('Mar 3 · 18:00 a 20:00')

    await userEvent.click(screen.getByRole('button', { name: 'Mes anterior: octubre 2026' }))

    expect(await screen.findByRole('heading', { name: 'Clases de octubre' })).toBeInTheDocument()
    expect(await screen.findByText('Mar 6 · 18:00 a 20:00')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/calendar?month=2026-10')
    expect(requestsTo(fetchFn, CALENDAR).map((r) => new URL(r.url).searchParams.get('month'))).toEqual([
      '2026-11',
      '2026-10',
    ])
  })

  it('RF12_anInvalidMonthFallsBackToTheCurrentOne', async () => {
    stubCalendar()
    renderCalendar('/calendar?month=hola')

    expect(await screen.findByRole('heading', { name: 'Clases de noviembre' })).toBeInTheDocument()
  })

  it('RF12_emptyMonthSaysSoAndTheCurrentOneHintsTheWorkshop', async () => {
    stubCalendar({ [CALENDAR]: () => jsonResponse(200, { bookings: [] }) })
    renderCalendar()

    expect(await screen.findByText('No tenés clases en noviembre.')).toBeInTheDocument()
    expect(screen.getByText('Si todavía no tenés turno, consultá con el taller.')).toBeInTheDocument()
  })

  it('RF12_loadingShowsTextFirst', async () => {
    stubCalendar({ [CALENDAR]: () => new Promise<Response>(() => {}) })
    renderCalendar()

    expect(await screen.findByText('Cargando tus clases…')).toBeInTheDocument()
  })

  it('RF12_errorShowsTheWordErrorAndReintentarRefetches', async () => {
    let fail = true
    stubCalendar({
      [CALENDAR]: () =>
        fail ? errorResponse(500, 'internal', 'Falló.') : jsonResponse(200, { bookings: [calendarBooking(1)] }),
    })
    renderCalendar()

    expect(await screen.findByText(/No pudimos cargar tus clases/)).toBeInTheDocument()
    expect(screen.getByText('Error:')).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText('Mar 3 · 18:00 a 20:00')).toBeInTheDocument()
  })

  it('RF12_aFailedAbsencesReadHasItsOwnError', async () => {
    stubCalendar({ [CANDIDATES]: () => errorResponse(500, 'internal', 'Falló.') })
    renderCalendar('/calendar?view=recuperar')

    expect(await screen.findByText(/No pudimos cargar tus clases a recuperar/)).toBeInTheDocument()
    expect(screen.getByRole('tab', { name: 'Mis clases' })).toBeInTheDocument()
  })

  describe('cancelling a make-up (CU-09, DI-22)', () => {
    async function openDialog() {
      await userEvent.click(await screen.findByRole('button', { name: 'Cancelar recuperación' }))
      return screen.findByRole('alertdialog')
    }

    it('CP07_onTimeCancelSaysTheEntitlementIsReturned', async () => {
      const bodies: unknown[] = []
      stubCalendar({
        [CANCEL]: async (request) => {
          bodies.push(await request.json())
          return jsonResponse(200, cancelled(true))
        },
      })
      renderCalendar()

      const dialog = await openDialog()
      expect(within(dialog).getByText('¿Cancelar la recuperación del mar 10 de nov, 18:00?')).toBeInTheDocument()
      expect(
        within(dialog).getByText('Faltan más de 24 horas: se te devuelve la recuperación de octubre.'),
      ).toBeInTheDocument()
      expect(within(dialog).getByRole('button', { name: 'Volver' })).toHaveFocus()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar recuperación' }))

      expect(
        await screen.findByText('Recuperación cancelada. Se te devolvió la recuperación de octubre.'),
      ).toBeInTheDocument()
      expect(screen.getByText('Listo:')).toBeInTheDocument()
      expect(bodies).toEqual([{ acceptLateCancellation: false }])
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(screen.getByRole('heading', { name: 'Clases de noviembre' })).toHaveFocus()
    })

    it('CP07_lateCancelSendsTheFlagOnTheFirstRequest', async () => {
      at('2026-11-10T13:00:00Z')
      const bodies: unknown[] = []
      const fetchFn = stubCalendar({
        [CANCEL]: async (request) => {
          bodies.push(await request.json())
          return jsonResponse(200, cancelled(false))
        },
      })
      renderCalendar()

      const dialog = await openDialog()
      expect(
        within(dialog).getByText(
          'Faltan menos de 24 horas: no se te devuelve la recuperación de octubre y la ausencia del jue 29 de oct pasa a No recuperable.',
        ),
      ).toBeInTheDocument()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar igual' }))

      expect(
        await screen.findByText(
          'Recuperación cancelada. No se devolvió la recuperación de octubre: la ausencia quedó No recuperable.',
        ),
      ).toBeInTheDocument()
      expect(bodies).toEqual([{ acceptLateCancellation: true }])
      expect(requestsTo(fetchFn, CANCEL)).toHaveLength(1)
    })

    it('DI202_cancellingAnExceptionalMakeupSpeaksOfTheExceptionalOnly', async () => {
      at('2026-11-10T13:00:00Z')
      stubCalendar({
        [CALENDAR]: () => jsonResponse(200, { bookings: [calendarBooking(1), scheduledExceptionalMakeup] }),
        [CANCEL]: () => jsonResponse(200, cancelled(false)),
      })
      renderCalendar()

      const dialog = await openDialog()
      expect(
        within(dialog).getByText(
          'Faltan menos de 24 horas: no se te devuelve la recuperación excepcional de la clase del jue 15 de oct. Tu recuperación del mes no cambia.',
        ),
      ).toBeInTheDocument()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar igual' }))

      expect(
        await screen.findByText(
          'Recuperación cancelada. No se devolvió la recuperación excepcional de la clase del jue 15 de oct.',
        ),
      ).toBeInTheDocument()
    })

    it('DI22_a409TurnsTheDialogLateAndResendsWithTheFlag', async () => {
      const bodies: unknown[] = []
      stubCalendar({
        [CANCEL]: async (request) => {
          const body = (await request.json()) as { acceptLateCancellation: boolean }
          bodies.push(body)
          return body.acceptLateCancellation
            ? jsonResponse(200, cancelled(false))
            : jsonResponse(409, {
                error: {
                  code: 'late_cancellation_not_confirmed',
                  message: 'Falta confirmar.',
                  details: { requiresConfirmation: true },
                },
              })
        },
      })
      renderCalendar()

      const dialog = await openDialog()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar recuperación' }))

      const late = await screen.findByRole('button', { name: 'Cancelar igual' })
      expect(screen.getByText(/Faltan menos de 24 horas/)).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Volver' })).toHaveFocus()
      await userEvent.click(late)

      expect(await screen.findByText(/No se devolvió la recuperación de octubre/)).toBeInTheDocument()
      expect(bodies).toEqual([{ acceptLateCancellation: false }, { acceptLateCancellation: true }])
    })

    it('RF18_volverClosesTheDialogAndReturnsTheFocusToTheButton', async () => {
      const fetchFn = stubCalendar()
      renderCalendar()

      const dialog = await openDialog()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Volver' }))

      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Cancelar recuperación' })).toHaveFocus()
      expect(requestsTo(fetchFn, CANCEL)).toHaveLength(0)
    })

    it('RF18_startedMakeupCannotBeCancelled', async () => {
      at('2026-11-10T21:30:00Z')
      stubCalendar()
      renderCalendar()

      expect(await screen.findByText('Ya empezó: no se puede cancelar.')).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Cancelar recuperación' })).toHaveAttribute('aria-disabled', 'true')
    })

    it('RF18_offlineMakesCancelInactiveWithTheReason', async () => {
      stubCalendar()
      renderCalendar()
      await screen.findByRole('button', { name: 'Cancelar recuperación' })

      act(() => onlineManager.setOnline(false))

      expect(await screen.findByText('Sin conexión: conectate para cancelar la recuperación.')).toBeInTheDocument()
    })

    it('RF18_aStartedLessonAnswerShowsItsTextAndKeepsTheCalendar', async () => {
      stubCalendar({
        [CANCEL]: () => errorResponse(409, 'lesson_already_started', 'La clase ya empezó.'),
      })
      renderCalendar()

      const dialog = await openDialog()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar recuperación' }))

      expect(await screen.findByText('La clase ya empezó: no se puede cancelar.')).toBeInTheDocument()
      expect(screen.getByText('Error:')).toBeInTheDocument()
      expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    })

    it('RF18_aStatusConflictSaysTheMakeupIsNoLongerScheduled', async () => {
      stubCalendar({ [CANCEL]: () => errorResponse(409, 'status_conflict', 'Cambió.') })
      renderCalendar()

      const dialog = await openDialog()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar recuperación' }))

      expect(await screen.findByText('Esa recuperación ya no está prevista.')).toBeInTheDocument()
    })

    it('RF18_aServerFailureOnCancelIsNeverRetried', async () => {
      const fetchFn = stubCalendar({ [CANCEL]: () => errorResponse(500, 'internal', 'Falló.') })
      renderCalendar()

      const dialog = await openDialog()
      await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar recuperación' }))

      expect(await screen.findByText('Algo falló en la API. Probá de nuevo en un rato.')).toBeInTheDocument()
      expect(requestsTo(fetchFn, CANCEL)).toHaveLength(1)
    })
  })

  describe('closed lessons and exceptional make-ups (DI-215, DI-241)', () => {
    const exceptional = (overrides: Record<string, unknown> = {}) =>
      candidate(9, {
        kind: 'EXCEPTIONAL',
        lessonDate: '2026-10-15',
        entitlementMonth: null,
        requestDeadline: '2027-01-15',
        ...overrides,
      })

    function stubClosed(booking: Record<string, unknown>) {
      stubCalendar({ [CALENDAR]: () => jsonResponse(200, { bookings: [booking] }) })
    }

    it('DI215_aClosedLessonShowsTheReasonAndTheTeachersText', async () => {
      stubClosed(
        calendarBooking(2, { status: 'CANCELLED', cancellationReason: 'WORKSHOP_CLOSURE', closureReason: 'Feriado puente' }),
      )
      renderCalendar()

      expect(await screen.findByText('Motivo: Cierre del taller')).toBeInTheDocument()
      expect(screen.getByText('Lo que indicó la docente: Feriado puente')).toBeInTheDocument()
    })

    it('DI215_aClosedLessonWithAnAvailableExceptionalShowsItsDeadline', async () => {
      stubClosed(
        calendarBooking(2, {
          status: 'CANCELLED',
          cancellationReason: 'WORKSHOP_CLOSURE',
          requestDeadline: '2027-01-15',
        }),
      )
      renderCalendar()

      expect(
        await screen.findByText('Recuperación excepcional: podés pedirla hasta el 15/01/2027'),
      ).toBeInTheDocument()
    })

    it('DI215_aBlankClosureReasonAddsNoLine', async () => {
      stubClosed(
        calendarBooking(2, { status: 'CANCELLED', cancellationReason: 'WORKSHOP_CLOSURE', closureReason: '   ' }),
      )
      renderCalendar()

      expect(await screen.findByText('Motivo: Cierre del taller')).toBeInTheDocument()
      expect(screen.queryByText(/Lo que indicó la docente/)).not.toBeInTheDocument()
    })

    it('DI215_aMadeUpClosedLessonKeepsItsReason', async () => {
      stubClosed(calendarBooking(2, { status: 'MADE_UP', cancellationReason: 'WORKSHOP_CLOSURE' }))
      renderCalendar()

      expect(await screen.findByText('Recuperada')).toBeInTheDocument()
      expect(screen.getByText('Motivo: Cierre del taller')).toBeInTheDocument()
    })

    it('DI241_anExceptionalCandidateIsACancelledCardThatDoesNotUseTheMonth', async () => {
      stubCalendar({ [CANDIDATES]: () => jsonResponse(200, [exceptional()]) })
      renderCalendar('/calendar?view=recuperar')

      const card = (await screen.findByText('Jue 15 de oct')).closest('li') as HTMLElement
      expect(within(card).getByText('Cancelada')).toBeInTheDocument()
      expect(within(card).getByText('Recuperación excepcional. Clase cerrada por el taller.')).toBeInTheDocument()
      expect(within(card).getByText('No usa tu recuperación de octubre.')).toBeInTheDocument()
      expect(within(card).queryByText('Ausente a recuperar')).not.toBeInTheDocument()
      expect(within(card).getByRole('link', { name: 'Pedir recuperación' })).toHaveAttribute(
        'href',
        '/calendar/makeup?absence=9',
      )
    })

    it('DI241_aReservedExceptionalIsInactiveWithItsReasonAndKeepsTheDeadline', async () => {
      stubCalendar({
        [CANDIDATES]: () => jsonResponse(200, [exceptional({ entitlementStatus: 'RESERVED' })]),
      })
      renderCalendar('/calendar?view=recuperar')

      const card = (await screen.findByText('Jue 15 de oct')).closest('li') as HTMLElement
      expect(within(card).getByText('La recuperación de esta clase ya está reservada.')).toBeInTheDocument()
      expect(within(card).getByText('Podés pedirla hasta el 15/01/2027')).toBeInTheDocument()
      expect(within(card).getByRole('button', { name: 'Pedir recuperación' })).toHaveAttribute(
        'aria-disabled',
        'true',
      )
    })

    it('DI241_arrearsDisableAnExceptionalWithTheReason', async () => {
      stubCalendar({
        [CANDIDATES]: () => jsonResponse(200, [exceptional()]),
        [PAYMENTS]: () => jsonResponse(200, inArrears),
      })
      renderCalendar('/calendar?view=recuperar')

      expect(
        await screen.findByText('Adeudás octubre 2026. Cuando la docente registre tu pago vas a poder pedirla.'),
      ).toBeInTheDocument()
      expect(screen.getByRole('button', { name: 'Pedir recuperación' })).toHaveAttribute('aria-disabled', 'true')
    })
  })
})
