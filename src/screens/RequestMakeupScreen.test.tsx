import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'

const CANDIDATES = 'GET /api/v1/students/me/makeup-candidates'
const TARGETS = 'GET /api/v1/students/me/makeup-targets'
const PAYMENTS = 'GET /api/v1/students/me/payments'
const REQUESTS = 'GET /api/v1/students/me/makeup-requests'
const SEND = 'POST /api/v1/students/me/makeup-requests'

// Friday 20 Nov 2026, 12:00 in the workshop.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T15:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
})

function candidate(bookingId: number, lessonDate: string, overrides: Record<string, unknown> = {}) {
  return {
    bookingId,
    kind: 'ABSENCE',
    lessonDate,
    startTime: '18:00',
    entitlementMonth: lessonDate.slice(0, 7),
    entitlementStatus: 'AVAILABLE',
    requestableFrom: '2026-11-01',
    requestDeadline: '2027-01-29',
    ...overrides,
  }
}

function target(slotId: number, lessonDate: string, freeSpots = 3) {
  return { slotId, lessonDate, startTime: '18:00', endTime: '20:00', freeSpots }
}

const sentRequest = {
  id: 90,
  studentId: 1,
  status: 'PENDING',
  createdAt: '2026-11-20T15:00:00Z',
  original: { bookingId: 7, kind: 'ABSENCE', lessonDate: '2026-11-05' },
  target: { slotId: 3, lessonDate: '2026-11-24', startTime: '18:00' },
}

const routes = {
  [CANDIDATES]: () => jsonResponse(200, [candidate(7, '2026-11-05'), candidate(8, '2026-11-12')]),
  [TARGETS]: () =>
    jsonResponse(200, { horizonEnd: '2027-01-19', lessons: [target(3, '2026-11-24'), target(3, '2026-12-01', 1)] }),
  [PAYMENTS]: () =>
    jsonResponse(200, { enrollmentType: 'MONTHLY', paymentStanding: 'UP_TO_DATE', owedMonths: [], payments: [], dropInBookings: [] }),
  [REQUESTS]: () => jsonResponse(200, []),
  [SEND]: () => jsonResponse(201, sentRequest),
}

function renderRequest(path = '/calendar/makeup') {
  return renderApp({ role: 'STUDENT', path })
}

describe('RequestMakeupScreen', () => {
  it('DI48_startsAtStep2FromAnAbsenceButton', async () => {
    stubApi(routes)
    renderRequest('/calendar/makeup?absence=8')

    expect(await screen.findByText('Paso 2 de 3')).toBeInTheDocument()
    expect(await screen.findByRole('radio', { name: /Mar 24 de nov/ })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cambiar clase' })).toBeInTheDocument()
  })

  it('DI48_startsAtStep2WithASingleCandidate', async () => {
    stubApi({ ...routes, [CANDIDATES]: () => jsonResponse(200, [candidate(7, '2026-11-05')]) })
    renderRequest()

    expect(await screen.findByText('Paso 2 de 3')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cambiar clase' })).not.toBeInTheDocument()
  })

  it('RF14_startsAtStep1WithSeveralCandidatesAndNoChoice', async () => {
    stubApi(routes)
    renderRequest()

    expect(await screen.findByText('Paso 1 de 3')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Jue 5 de nov · 18:00/ })).toBeInTheDocument()
    expect(screen.getAllByText('Ausente a recuperar · hasta el 29/01/2027')).toHaveLength(2)
    expect(screen.getByText('Elegí una clase.')).toBeInTheDocument()
  })

  it('CP03_sendsTheRequestAndShowsPendiente', async () => {
    const fetchFn = stubApi(routes)
    renderRequest('/calendar/makeup?absence=7')

    await userEvent.click(await screen.findByRole('radio', { name: /Mar 24 de nov/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByText('Paso 3 de 3')).toBeInTheDocument()
    expect(screen.getByText(/Todavía no tenés lugar/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }))

    expect(await screen.findByText(/Solicitud enviada/)).toBeInTheDocument()
    expect(screen.getByText('Pendiente')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver mis solicitudes' })).toHaveAttribute('href', '/home')
    expect(await requestsTo(fetchFn, SEND)[0]?.json()).toEqual({
      originalBookingId: 7,
      targetSlotId: 3,
      targetDate: '2026-11-24',
    })
  })

  it('RF14_noTargetsShowsTheEmptyError', async () => {
    stubApi({ ...routes, [TARGETS]: () => jsonResponse(200, { horizonEnd: '2027-01-19', lessons: [] }) })
    renderRequest('/calendar/makeup?absence=7')

    expect(await screen.findByText(/No hay fechas con lugar/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver al calendario' })).toHaveAttribute('href', '/calendar')
  })

  it('RF15_capacityFullReturnsToStep2WithTheError', async () => {
    stubApi({ ...routes, [SEND]: () => errorResponse(409, 'capacity_full', 'Sin lugar') })
    renderRequest('/calendar/makeup?absence=7')

    await userEvent.click(await screen.findByRole('radio', { name: /Mar 24 de nov/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar solicitud' }))

    expect(await screen.findByText('Paso 2 de 3')).toBeInTheDocument()
    expect(screen.getByText(/Esa clase se llenó/)).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Mar 24 de nov/ })).not.toBeChecked()
  })

  it('CP04_inArrearsShowsTheMonths', async () => {
    stubApi({
      ...routes,
      [PAYMENTS]: () =>
        jsonResponse(200, { enrollmentType: 'MONTHLY', paymentStanding: 'IN_ARREARS', owedMonths: ['2026-10'], payments: [], dropInBookings: [] }),
    })
    renderRequest('/calendar/makeup?absence=7')

    expect(await screen.findByText(/Adeudás octubre 2026/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continuar' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('link', { name: 'Ver mi estado de pago' })).toHaveAttribute('href', '/payments')
  })

  it('RF15_openRequestExistsShowsItsAction', async () => {
    stubApi({
      ...routes,
      [REQUESTS]: () => jsonResponse(200, [{ ...sentRequest, status: 'COUNTER_PROPOSED' }]),
    })
    renderRequest('/calendar/makeup?absence=7')

    expect(await screen.findByText(/Ya tenés una solicitud abierta/)).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a Mis solicitudes' })).toHaveAttribute('href', '/home')
  })

  it('RF15_openRequestExistsFromTheApiEndsTheFlowWithItsAction', async () => {
    stubApi({ ...routes, [SEND]: () => errorResponse(409, 'open_request_exists', 'Ya hay una') })
    renderRequest('/calendar/makeup?absence=7')

    await userEvent.click(await screen.findByRole('radio', { name: /Mar 24 de nov/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar solicitud' }))

    const alert = await screen.findByRole('alert')
    expect(within(alert).getByText(/Ya tenés una solicitud abierta/)).toBeInTheDocument()
    expect(within(alert).getByRole('link', { name: 'Ir a Mis solicitudes' })).toBeInTheDocument()
  })

  it('RF14_aFailedSendIsNotRetried', async () => {
    const fetchFn = stubApi({ ...routes, [SEND]: () => errorResponse(500, 'internal_error', 'boom') })
    renderRequest('/calendar/makeup?absence=7')

    await userEvent.click(await screen.findByRole('radio', { name: /Mar 24 de nov/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Enviar solicitud' }))

    expect(await screen.findByText(/Algo falló en la API/)).toBeInTheDocument()
    expect(screen.getByText('Paso 3 de 3')).toBeInTheDocument()
    expect(requestsTo(fetchFn, SEND)).toHaveLength(1)
  })

  it('CU07_noCandidatesShowsTheEmptyTextAndTheWayBack', async () => {
    stubApi({ ...routes, [CANDIDATES]: () => jsonResponse(200, []) })
    renderRequest()

    expect(await screen.findByText('No tenés clases para recuperar.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver al calendario' })).toBeInTheDocument()
  })

  it('CP05_anAbsenceNotYetRequestableShowsItsReasonAndIsNotChosen', async () => {
    stubApi({
      ...routes,
      [CANDIDATES]: () =>
        jsonResponse(200, [candidate(7, '2026-11-05'), candidate(8, '2026-11-20', { requestableFrom: '2026-11-21' })]),
    })
    renderRequest('/calendar/makeup?absence=8')

    expect(await screen.findByText('Paso 1 de 3')).toBeInTheDocument()
    expect(screen.getByText('La podés pedir desde mañana.')).toBeInTheDocument()
  })

  describe('exceptional make-up (RF-63, DI-240)', () => {
    const exceptional = (bookingId: number, overrides: Record<string, unknown> = {}) =>
      candidate(bookingId, '2026-10-15', {
        kind: 'EXCEPTIONAL',
        entitlementMonth: null,
        requestDeadline: '2027-01-15',
        ...overrides,
      })
    const mixed = () => jsonResponse(200, [candidate(7, '2026-11-05'), exceptional(9)])

    it('DI240_bothKindsShowTheirOwnSubtitle', async () => {
      stubApi({ ...routes, [CANDIDATES]: mixed })
      renderRequest()

      expect(await screen.findByText('Ausente a recuperar · hasta el 29/01/2027')).toBeInTheDocument()
      expect(
        screen.getByText('Cancelada por cierre del taller · Recuperación excepcional · hasta el 15/01/2027'),
      ).toBeInTheDocument()
      expect(screen.getByRole('group', { name: 'Elegí la clase a recuperar' })).toBeInTheDocument()
    })

    it('DI240_choosingTheExceptionalSaysItDoesNotUseTheMonthlyRight', async () => {
      stubApi({ ...routes, [CANDIDATES]: mixed })
      renderRequest()

      await userEvent.click(await screen.findByRole('radio', { name: /Jue 15 de oct/ }))
      await userEvent.click(await screen.findByRole('button', { name: 'Cambiar clase' }))
      expect(
        screen.getByText('Recuperación excepcional: no usa tu recuperación de octubre.'),
      ).toBeInTheDocument()
      expect(screen.queryByText(/^Recuperación de /)).not.toBeInTheDocument()
    })

    it('DI217_anAvailableExceptionalIsChoosableEvenWithTheMonthConsumed', async () => {
      stubApi({
        ...routes,
        [CANDIDATES]: () => jsonResponse(200, [candidate(7, '2026-11-05', { entitlementStatus: 'CONSUMED' }), exceptional(9)]),
      })
      renderRequest()

      expect(await screen.findByRole('radio', { name: /Jue 15 de oct/ })).not.toHaveAttribute('aria-disabled')
    })

    it('DI217_aReservedExceptionalShowsItsReasonAndIsDisabled', async () => {
      stubApi({
        ...routes,
        [CANDIDATES]: () =>
          jsonResponse(200, [candidate(7, '2026-11-05'), exceptional(9, { entitlementStatus: 'RESERVED' })]),
      })
      renderRequest()

      expect(await screen.findByText('La recuperación de esta clase ya está reservada.')).toBeInTheDocument()
      expect(screen.getByRole('radio', { name: /Jue 15 de oct/ })).toHaveAttribute('aria-disabled', 'true')
    })

    it('RF63_sendsAnExceptionalWithoutAKind', async () => {
      const fetchFn = stubApi({ ...routes, [CANDIDATES]: () => jsonResponse(200, [exceptional(9)]) })
      renderRequest()

      await userEvent.click(await screen.findByRole('radio', { name: /Mar 24 de nov/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Enviar solicitud' }))

      expect(await screen.findByText(/Solicitud enviada/)).toBeInTheDocument()
      expect(await requestsTo(fetchFn, SEND)[0]?.json()).toEqual({
        originalBookingId: 9,
        targetSlotId: 3,
        targetDate: '2026-11-24',
      })
    })

    it('DI240_theReviewOfAnExceptionalShowsItsKindAndTheNote', async () => {
      stubApi({ ...routes, [CANDIDATES]: () => jsonResponse(200, [exceptional(9)]) })
      renderRequest()

      await userEvent.click(await screen.findByRole('radio', { name: /Mar 24 de nov/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))

      expect(await screen.findByText('Paso 3 de 3')).toBeInTheDocument()
      expect(screen.getByText('Tipo')).toBeInTheDocument()
      expect(screen.getByText('Recuperación excepcional')).toBeInTheDocument()
      expect(screen.getByText('No usa tu recuperación de octubre.')).toBeInTheDocument()
    })

    it('DI240_theReviewOfAnAbsenceHasNoKindRow', async () => {
      stubApi({ ...routes, [CANDIDATES]: () => jsonResponse(200, [candidate(7, '2026-11-05')]) })
      renderRequest()

      await userEvent.click(await screen.findByRole('radio', { name: /Mar 24 de nov/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))

      expect(await screen.findByText('Paso 3 de 3')).toBeInTheDocument()
      expect(screen.queryByText('Tipo')).not.toBeInTheDocument()
    })

    it('RF63_anExpiredExceptionalEndsTheFlowWithTheExceptionalText', async () => {
      stubApi({
        ...routes,
        [CANDIDATES]: () => jsonResponse(200, [exceptional(9)]),
        [SEND]: () => errorResponse(409, 'absence_expired', 'Venció'),
      })
      renderRequest()

      await userEvent.click(await screen.findByRole('radio', { name: /Mar 24 de nov/ }))
      await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
      await userEvent.click(await screen.findByRole('button', { name: 'Enviar solicitud' }))

      expect(
        await screen.findByText('Venció el plazo para pedir la recuperación excepcional de esa clase.'),
      ).toBeInTheDocument()
    })
  })
})
