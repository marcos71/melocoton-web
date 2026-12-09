import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'

const PAYMENTS = 'GET /api/v1/payments'
const STANDINGS = 'GET /api/v1/payment-standings'
const DIRECTORY = 'GET /api/v1/students/directory'

const lucia = { id: 11, name: 'Lucía Pérez', phone: '11 5555-0101', active: true }
const bruno = { id: 14, name: 'Bruno Ríos', phone: '11 5555-0105', active: false }

function payment(id: number, overrides: Record<string, unknown> = {}) {
  return {
    id,
    amount: 25000,
    concept: 'MONTHLY_FEE',
    period: '2026-11',
    method: 'CASH',
    paidOn: '2026-11-05',
    recordedAt: '2026-11-05T15:00:00Z',
    recordedBy: { id: 1, name: 'Ana' },
    student: { id: 11, name: 'Lucía Pérez' },
    ...overrides,
  }
}

function standing(id: number, name: string, state: 'UP_TO_DATE' | 'IN_ARREARS', owedMonths: string[] = []) {
  return { student: { id, name }, standing: state, owedMonths }
}

function nth<T>(items: T[], index: number): T {
  const item = items[index]
  if (item === undefined) throw new Error(`No item at ${index}`)
  return item
}

function query(request: Request | undefined, name: string) {
  return request ? new URL(request.url).searchParams.get(name) : null
}

function stubPayments(overrides: Parameters<typeof stubApi>[0] = {}) {
  return stubApi({
    'GET /api/v1/pending-items': () =>
      jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
    [DIRECTORY]: () => jsonResponse(200, [lucia, bruno]),
    [PAYMENTS]: () => jsonResponse(200, { items: [payment(1)], nextCursor: null }),
    [STANDINGS]: () => jsonResponse(200, []),
    ...overrides,
  })
}

function renderPayments(path = '/payments') {
  return renderApp({ role: 'LEAD_TEACHER', path })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T15:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

describe('PaymentsScreen: Pagos view', () => {
  it('DI138_showsThePaymentsFirstWithTheRecordButtonOnTopAndRealTabs', async () => {
    stubPayments({
      [PAYMENTS]: () =>
        jsonResponse(200, {
          items: [
            payment(1),
            payment(2, {
              concept: 'DROP_IN_CLASS',
              period: null,
              lessonDate: '2026-11-12',
              bookingId: 5,
              method: 'TRANSFER',
              amount: 8000,
              student: { id: 13, name: 'Lucas Díaz' },
            }),
          ],
          nextCursor: null,
        }),
    })
    renderPayments()

    expect(await screen.findByRole('heading', { name: 'Pagos', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Registrar pago' })).toHaveAttribute('href', '/payments/new')
    expect(screen.getByRole('tab', { name: 'Pagos registrados' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByRole('tab', { name: 'Quién adeuda' })).toHaveAttribute('aria-selected', 'false')
    expect(screen.getByText('Todos los pagos, del más reciente al más viejo.')).toBeInTheDocument()
    const cards = await screen.findAllByRole('listitem')
    expect(cards).toHaveLength(2)
    expect(within(nth(cards, 0)).getByText('Lucía Pérez')).toBeInTheDocument()
    expect(within(nth(cards, 0)).getByText('$ 25.000')).toBeInTheDocument()
    expect(within(nth(cards, 0)).getByText('Mensualidad de noviembre 2026')).toBeInTheDocument()
    expect(within(nth(cards, 0)).getByText('Pagado el 5 de nov de 2026 · Efectivo')).toBeInTheDocument()
    expect(within(nth(cards, 1)).getByText('Clase suelta del jueves 12 de noviembre')).toBeInTheDocument()
    expect(within(nth(cards, 1)).getByText('Pagado el 5 de nov de 2026 · Transferencia')).toBeInTheDocument()
  })

  it('DI135_theCardsAreNotLinksNorButtons', async () => {
    stubPayments()
    renderPayments()

    const card = nth(await screen.findAllByRole('listitem'), 0)
    expect(within(card).queryByRole('link')).not.toBeInTheDocument()
    expect(within(card).queryByRole('button')).not.toBeInTheDocument()
  })

  it('RF37_theFiltersReachTheQueryAndTheUrl', async () => {
    const fetchFn = stubPayments()
    renderPayments()
    await screen.findAllByRole('listitem')

    await userEvent.click(screen.getByRole('button', { name: 'Mensualidad' }))
    await userEvent.selectOptions(await screen.findByLabelText('Mes'), '2026-10')

    await screen.findAllByRole('listitem')
    expect(screen.getByTestId('location')).toHaveTextContent('/payments?concept=MONTHLY_FEE&period=2026-10')
    const last = requestsTo(fetchFn, PAYMENTS).slice(-1)[0]
    expect(query(last, 'concept')).toBe('MONTHLY_FEE')
    expect(query(last, 'period')).toBe('2026-10')
    expect(query(last, 'limit')).toBe('50')
  })

  it('RF37_filtersByStudentFromThePicker', async () => {
    const fetchFn = stubPayments()
    renderPayments()
    await screen.findAllByRole('listitem')

    await userEvent.click(await screen.findByRole('button', { name: /Alumno/ }))
    await userEvent.click(screen.getByRole('option', { name: 'Bruno Ríos (inactivo)' }))

    await screen.findAllByRole('listitem')
    expect(screen.getByTestId('location')).toHaveTextContent('student=14')
    expect(query(requestsTo(fetchFn, PAYMENTS).slice(-1)[0], 'studentId')).toBe('14')
  })

  it('DI132_theMonthFilterOnlyAppearsWithMensualidadAndOffersTwelveMonths', async () => {
    stubPayments()
    renderPayments()
    await screen.findAllByRole('listitem')

    expect(screen.queryByLabelText('Mes')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Clase suelta' }))
    expect(screen.queryByLabelText('Mes')).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Mensualidad' }))

    const month = await screen.findByLabelText('Mes')
    const options = within(month).getAllByRole('option')
    expect(options).toHaveLength(13)
    expect(options[0]).toHaveTextContent('Todos los meses')
    expect(options[1]).toHaveTextContent('Noviembre 2026')
    expect(options[12]).toHaveTextContent('Diciembre 2025')
  })

  it('DI132_leavingMensualidadDropsThePeriodFromTheUrl', async () => {
    stubPayments()
    renderPayments('/payments?concept=MONTHLY_FEE&period=2026-10')
    await screen.findAllByRole('listitem')

    await userEvent.click(screen.getByRole('button', { name: 'Clase suelta' }))

    expect(screen.getByTestId('location')).toHaveTextContent('/payments?concept=DROP_IN_CLASS')
    expect(screen.getByTestId('location')).not.toHaveTextContent('period')
  })

  it('RF37_anInvalidValueInTheUrlIsIgnored', async () => {
    const fetchFn = stubPayments()
    renderPayments('/payments?student=abc&concept=BARTER&period=2026-10')
    await screen.findAllByRole('listitem')

    const [first] = requestsTo(fetchFn, PAYMENTS)
    expect(query(first, 'studentId')).toBeNull()
    expect(query(first, 'concept')).toBeNull()
    expect(query(first, 'period')).toBeNull()
    expect(screen.getByRole('button', { name: 'Todos' })).toHaveAttribute('aria-pressed', 'true')
  })

  it('RF37_emptyWithoutFiltersSaysThereAreNoPayments', async () => {
    stubPayments({ [PAYMENTS]: () => jsonResponse(200, { items: [], nextCursor: null }) })
    renderPayments()

    expect(await screen.findByText('Sin pagos registrados.')).toBeInTheDocument()
  })

  it('RF37_emptyWithFiltersOffersToSeeAllThePayments', async () => {
    stubPayments({
      [PAYMENTS]: (request) =>
        query(request, 'concept')
          ? jsonResponse(200, { items: [], nextCursor: null })
          : jsonResponse(200, { items: [payment(1)], nextCursor: null }),
    })
    renderPayments('/payments?concept=DROP_IN_CLASS')

    expect(await screen.findByText('No hay pagos con estos filtros.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Ver todos los pagos' }))

    expect(await screen.findAllByRole('listitem')).toHaveLength(1)
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/payments$/)
  })

  it('RF37_showsLoadingAndThenAnErrorWithRetry', async () => {
    let attempts = 0
    stubPayments({
      [PAYMENTS]: () => {
        attempts += 1
        return attempts <= 2
          ? errorResponse(500, 'internal_error', 'Falló.')
          : jsonResponse(200, { items: [payment(1)], nextCursor: null })
      },
    })
    renderPayments()

    expect(screen.queryByText('Cargando pagos…')).not.toBeInTheDocument()
    expect(await screen.findByText('No pudimos cargar los pagos')).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Error:')
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findAllByRole('listitem')).toHaveLength(1)
  })

  it('DI88_loadMoreAddsThePageAndMovesTheFocusToTheFirstNewCard', async () => {
    const fetchFn = stubPayments({
      [PAYMENTS]: (request) =>
        query(request, 'cursor')
          ? jsonResponse(200, { items: [payment(2, { student: { id: 12, name: 'Luis Gómez' } })], nextCursor: null })
          : jsonResponse(200, { items: [payment(1)], nextCursor: 'abc' }),
    })
    renderPayments()
    await screen.findAllByRole('listitem')

    await userEvent.click(screen.getByRole('button', { name: 'Cargar más pagos' }))

    const cards = await screen.findAllByRole('listitem')
    expect(cards).toHaveLength(2)
    await vi.waitFor(() => expect(cards[1]).toHaveFocus())
    expect(query(requestsTo(fetchFn, PAYMENTS)[1], 'cursor')).toBe('abc')
    expect(screen.queryByRole('button', { name: 'Cargar más pagos' })).not.toBeInTheDocument()
  })
})

describe('PaymentsScreen: Quién adeuda view', () => {
  it('DI138_theTabOpensTheOwingViewOnAdeudanWithItsExplanation', async () => {
    const fetchFn = stubPayments({
      [STANDINGS]: () => jsonResponse(200, [standing(11, 'Lucía Pérez', 'IN_ARREARS', ['2026-10', '2026-11'])]),
    })
    renderPayments()
    await screen.findAllByRole('listitem')

    await userEvent.click(screen.getByRole('tab', { name: 'Quién adeuda' }))

    expect(await screen.findByText('Adeuda octubre 2026 y noviembre 2026.')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/payments?view=students')
    expect(screen.getByRole('tab', { name: 'Quién adeuda' })).toHaveAttribute('aria-selected', 'true')
    expect(screen.getByText('Alumnos mensuales activos con su estado de pago.')).toBeInTheDocument()
    expect(screen.queryByText('Todos los pagos, del más reciente al más viejo.')).not.toBeInTheDocument()
    expect(query(requestsTo(fetchFn, STANDINGS)[0], 'standing')).toBe('IN_ARREARS')
    expect(screen.getByRole('button', { name: 'Adeudan' })).toHaveAttribute('aria-pressed', 'true')
    expect(
      screen.getByText('Alumnos activos con cuota. Los de clase suelta figuran solo si deben meses de cuando eran mensuales.'),
    ).toBeInTheDocument()
    expect(screen.getByText('1 alumno')).toBeInTheDocument()
  })

  it('RF37_everyOwingRowHasItsBadgeAndALinkToRecordAPayment', async () => {
    stubPayments({
      [STANDINGS]: () =>
        jsonResponse(200, [
          standing(11, 'Lucía Pérez', 'IN_ARREARS', ['2026-10']),
          standing(12, 'Luis Gómez', 'UP_TO_DATE'),
        ]),
    })
    renderPayments('/payments?view=students&standing=ALL')

    const cards = await screen.findAllByRole('listitem')
    expect(cards).toHaveLength(2)
    expect(within(nth(cards, 0)).getByText('Adeuda', { selector: 'span' })).toBeInTheDocument()
    expect(within(nth(cards, 1)).getByText('Al día')).toBeInTheDocument()
    expect(within(nth(cards, 0)).getByRole('link', { name: 'Lucía Pérez' })).toHaveAttribute(
      'href',
      '/payments/students/11',
    )
    expect(within(nth(cards, 0)).getByRole('link', { name: 'Registrar pago de Lucía Pérez' })).toHaveAttribute(
      'href',
      '/payments/new?student=11',
    )
    expect(within(nth(cards, 1)).queryByRole('link', { name: /Registrar pago/ })).not.toBeInTheDocument()
    expect(screen.getByText('2 alumnos')).toBeInTheDocument()
  })

  it('RF37_theFilterAsksTheApiForTheChosenStanding', async () => {
    const fetchFn = stubPayments()
    renderPayments('/payments?view=students')
    await screen.findByText(/Nadie adeuda/)

    await userEvent.click(screen.getByRole('button', { name: 'Al día' }))
    await screen.findByText('Ningún alumno mensual activo está al día.')
    await userEvent.click(screen.getByRole('button', { name: 'Todos' }))
    await screen.findByText('No hay alumnos con cuota.')

    const [first, second, third] = requestsTo(fetchFn, STANDINGS)
    expect(query(first, 'standing')).toBe('IN_ARREARS')
    expect(query(second, 'standing')).toBe('UP_TO_DATE')
    expect(query(third, 'standing')).toBeNull()
  })

  it('RF37_anInvalidStandingInTheUrlFallsBackToAdeudan', async () => {
    const fetchFn = stubPayments()
    renderPayments('/payments?view=students&standing=NOPE')
    await screen.findByText(/Nadie adeuda/)

    expect(query(requestsTo(fetchFn, STANDINGS)[0], 'standing')).toBe('IN_ARREARS')
  })

  it('RF37_showsAnErrorWithRetryWhenTheListFails', async () => {
    let attempts = 0
    stubPayments({
      [STANDINGS]: () => {
        attempts += 1
        return attempts <= 2 ? errorResponse(500, 'internal_error', 'Falló.') : jsonResponse(200, [])
      },
    })
    renderPayments('/payments?view=students')

    expect(await screen.findByText('No pudimos cargar los alumnos')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText(/Nadie adeuda/)).toBeInTheDocument()
  })
})
