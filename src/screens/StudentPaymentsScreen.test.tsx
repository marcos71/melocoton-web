import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { errorResponse, jsonResponse, renderApp, stubApi } from '../test/utils'
import { brunoProfile, luciaProfile } from '../test/students'

const PAYMENTS_11 = 'GET /api/v1/students/11/payments'
const PAYMENTS_14 = 'GET /api/v1/students/14/payments'

const payment = {
  id: 1,
  amount: 25000,
  concept: 'MONTHLY_FEE',
  period: '2026-10',
  method: 'CASH',
  paidOn: '2026-11-05',
  recordedAt: '2026-11-05T15:00:00Z',
  recordedBy: { id: 1, name: 'Ana' },
  student: { id: 11, name: 'Lucía Pérez' },
}

const arrears = {
  enrollmentType: 'MONTHLY',
  paymentStanding: 'IN_ARREARS',
  owedMonths: ['2026-10', '2026-11'],
  dropInBookings: [],
  payments: [payment],
}

function stubStudent(overrides: Parameters<typeof stubApi>[0] = {}) {
  return stubApi({
    'GET /api/v1/pending-items': () =>
      jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
    'GET /api/v1/students/11': () => jsonResponse(200, luciaProfile),
    [PAYMENTS_11]: () => jsonResponse(200, arrears),
    ...overrides,
  })
}

function renderStudent(path = '/payments/students/11', state?: unknown) {
  return renderApp({ role: 'LEAD_TEACHER', path, state })
}

describe('StudentPaymentsScreen', () => {
  it('DI130_readsThePaymentsOfTheStudentInTheThirdPerson', async () => {
    stubStudent()
    renderStudent()

    expect(await screen.findByRole('heading', { name: 'Pagos de Lucía Pérez', level: 1 })).toBeInTheDocument()
    expect(await screen.findByText('Adeuda octubre 2026 y noviembre 2026.')).toBeInTheDocument()
    expect(screen.getByText('Mensualidad de octubre 2026')).toBeInTheDocument()
    expect(screen.queryByText(/Adeudás/)).not.toBeInTheDocument()
  })

  it('DI130_anActiveStudentHasARecordPaymentLinkForThem', async () => {
    stubStudent()
    renderStudent()

    expect(await screen.findByRole('link', { name: 'Registrar pago' })).toHaveAttribute(
      'href',
      '/payments/new?student=11',
    )
  })

  it('DI174_neverMonthlyInactiveStudentExplainsWhyAndHasTheRecordButtonInactive', async () => {
    stubStudent({
      'GET /api/v1/students/14': () => jsonResponse(200, brunoProfile),
      [PAYMENTS_14]: () => jsonResponse(200, { ...arrears, paymentStanding: null, owedMonths: [] }),
    })
    renderStudent('/payments/students/14')

    const button = await screen.findByRole('button', { name: 'Registrar pago' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('El alumno está inactivo: no se le registran pagos.')
    expect(screen.queryByRole('link', { name: 'Registrar pago' })).not.toBeInTheDocument()
    expect(await screen.findByText('Nunca fue mensual: no tiene Al día / Adeuda.')).toBeInTheDocument()
  })

  it('DI130_aDropInStudentSeesTheirClassesWithPrepayment', async () => {
    stubStudent({
      [PAYMENTS_11]: () =>
        jsonResponse(200, {
          ...arrears,
          enrollmentType: 'DROP_IN',
          paymentStanding: null,
          owedMonths: [],
          dropInBookings: [
            { id: 202, lessonDate: '2026-11-19', startTime: '18:00', prepaymentStatus: 'NOT_PREPAID', status: 'SCHEDULED' },
          ],
        }),
    })
    renderStudent()

    expect(await screen.findByText('Jue 19 de nov · 18:00')).toBeInTheDocument()
    expect(screen.getByText('Sin pago previo')).toBeInTheDocument()
  })

  it('DI134_theBackButtonGoesToPagosByDefaultAndToTheFichaWhenOpenedFromIt', async () => {
    stubStudent()
    const { unmount } = renderStudent()
    expect(await screen.findByRole('link', { name: 'Volver a Pagos' })).toHaveAttribute('href', '/payments')
    unmount()

    renderStudent('/payments/students/11', { from: '/students/11' })
    expect(await screen.findByRole('link', { name: 'Volver a Ficha de Lucía Pérez' })).toHaveAttribute(
      'href',
      '/students/11',
    )
  })

  it('RF37_showsLoadingAndAnErrorWithRetryForThePayments', async () => {
    let attempts = 0
    stubStudent({
      [PAYMENTS_11]: () => {
        attempts += 1
        return attempts <= 2 ? errorResponse(500, 'internal_error', 'Falló.') : jsonResponse(200, arrears)
      },
    })
    renderStudent()

    expect(await screen.findByText('No pudimos cargar los pagos')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText('Adeuda octubre 2026 y noviembre 2026.')).toBeInTheDocument()
  })

  it('RF37_aStudentThatDoesNotExistShowsTheNotFoundScreen', async () => {
    stubStudent({
      'GET /api/v1/students/11': () => errorResponse(404, 'not_found', 'No existe.'),
    })
    renderStudent()

    expect(await screen.findByText('No encontramos a este alumno.')).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Volver a Alumnos' }).length).toBeGreaterThan(0)
  })
})
