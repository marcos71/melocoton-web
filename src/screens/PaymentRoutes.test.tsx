import { screen } from '@testing-library/react'
import { expectNoScreenCalls, jsonResponse, renderApp, stubApi, stubStudentHome, stubTeacherHome } from '../test/utils'
import { luciaProfile } from '../test/students'

/** Every read the payment screens make; each case uses only the ones its screen needs. */
function stubPaymentApi() {
  const monthly = { enrollmentType: 'MONTHLY', paymentStanding: 'UP_TO_DATE', owedMonths: [], dropInBookings: [], payments: [] }
  return stubApi({
    'GET /api/v1/today': () => jsonResponse(200, { lessons: [] }),
    'GET /api/v1/pending-items': () =>
      jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
    'GET /api/v1/students/me/payments': () => jsonResponse(200, monthly),
    'GET /api/v1/payments': () => jsonResponse(200, { items: [], nextCursor: null }),
    'GET /api/v1/students/directory': () => jsonResponse(200, []),
    'GET /api/v1/students/11': () => jsonResponse(200, luciaProfile),
    'GET /api/v1/students/11/payments': () => jsonResponse(200, monthly),
  })
}

describe('payment routes', () => {
  it('RF36_theStudentOpensTheirPaymentsInThePaymentsTab', async () => {
    stubPaymentApi()
    renderApp({ role: 'STUDENT', path: '/payments' })

    expect(await screen.findByRole('heading', { name: 'Pagos', level: 1 })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/payments')
  })

  it('RF37_theLeadTeacherOpensThePaymentsOfEveryStudent', async () => {
    stubPaymentApi()
    renderApp({ role: 'LEAD_TEACHER', path: '/payments' })

    expect(await screen.findByRole('heading', { name: 'Pagos', level: 1 })).toBeInTheDocument()
  })

  it.each([
    ['/payments/new', 'Registrar pago'],
    ['/payments/students/11', 'Pagos de Lucía Pérez'],
  ])('RF34_theLeadTeacherOpens_%s', async (path, heading) => {
    stubPaymentApi()
    renderApp({ role: 'LEAD_TEACHER', path })

    expect(await screen.findByRole('heading', { name: heading, level: 1 })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(path)
  })

  it('CP22_theAssistantTeacherTypingPaymentsGoesToHoy', async () => {
    stubTeacherHome()
    renderApp({ role: 'ASSISTANT_TEACHER', path: '/payments' })

    expect(await screen.findByRole('heading', { name: 'Hoy' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/today')
  })

  it.each(['/payments/new', '/payments/students/11'])(
    'CP22_aStudentTyping_%s_GoesHomeWithoutCallingTheApi',
    async (path) => {
      const fetchFn = stubStudentHome({
        'GET /api/v1/students/me/withdrawal-requests': () => jsonResponse(200, { canRequest: false, items: [] }),
      })
      renderApp({ role: 'STUDENT', path })

      expect(await screen.findByRole('heading', { name: 'Inicio' })).toBeInTheDocument()
      expect(screen.getByTestId('location')).toHaveTextContent('/home')
      // Only what Inicio itself reads: the payment screens were never opened.
      expectNoScreenCalls(fetchFn, [
        'GET /api/v1/students/me/home',
        'GET /api/v1/students/me/makeup-requests',
        'GET /api/v1/students/me/makeup-candidates',
        'GET /api/v1/students/me/withdrawal-requests',
      ])
    },
  )
})
