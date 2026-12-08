import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { errorResponse, jsonResponse, renderApp, stubApi } from '../test/utils'

const MINE = 'GET /api/v1/students/me/payments'

const payment = {
  id: 1,
  amount: 25000,
  concept: 'MONTHLY_FEE',
  period: '2026-10',
  method: 'TRANSFER',
  paidOn: '2026-11-05',
  recordedAt: '2026-11-05T15:00:00Z',
  recordedBy: { id: 1, name: 'Ana' },
  student: { id: 11, name: 'Lucía Pérez' },
}

function monthly(overrides: Record<string, unknown> = {}) {
  return {
    enrollmentType: 'MONTHLY',
    paymentStanding: 'UP_TO_DATE',
    owedMonths: [],
    dropInBookings: [],
    payments: [payment],
    ...overrides,
  }
}

function renderMine() {
  return renderApp({ role: 'STUDENT', path: '/payments' })
}

describe('MyPaymentsScreen', () => {
  it('RF36_aMonthlyStudentUpToDateSeesTheirStateAndPayments', async () => {
    stubApi({ [MINE]: () => jsonResponse(200, monthly()) })
    renderMine()

    expect(await screen.findByRole('heading', { name: 'Pagos', level: 1 })).toBeInTheDocument()
    const standing = await screen.findByRole('region', { name: 'Tu estado' })
    expect(within(standing).getByText('Estás al día.')).toBeInTheDocument()
    expect(within(standing).getByText('Al día')).toBeInTheDocument()
    const list = within(screen.getByRole('region', { name: 'Pagos registrados' }))
    expect(list.getByText('Mensualidad de octubre 2026')).toBeInTheDocument()
    expect(list.getByText('$ 25.000')).toBeInTheDocument()
    expect(list.getByText('Pagado el 5 de nov de 2026 · Transferencia')).toBeInTheDocument()
    // The student's own cards do not repeat their name.
    expect(list.queryByText('Lucía Pérez')).not.toBeInTheDocument()
  })

  it('RN12_aMonthlyStudentInArrearsSeesTheOwedMonths', async () => {
    stubApi({
      [MINE]: () =>
        jsonResponse(200, monthly({ paymentStanding: 'IN_ARREARS', owedMonths: ['2026-10'], payments: [] })),
    })
    renderMine()

    expect(await screen.findByText('Adeudás octubre 2026.')).toBeInTheDocument()
    expect(screen.getByText('Adeuda')).toBeInTheDocument()
    expect(screen.getByText('Sin pagos registrados.')).toBeInTheDocument()
  })

  it('RN11_aDropInStudentSeesEachClassWithOrWithoutPrepayment', async () => {
    stubApi({
      [MINE]: () =>
        jsonResponse(
          200,
          monthly({
            enrollmentType: 'DROP_IN',
            paymentStanding: null,
            payments: [],
            dropInBookings: [
              { id: 201, lessonDate: '2026-11-12', startTime: '18:00', prepaymentStatus: 'PREPAID', status: 'PRESENT' },
              { id: 202, lessonDate: '2026-11-19', startTime: '18:00', prepaymentStatus: 'NOT_PREPAID', status: 'SCHEDULED' },
            ],
          }),
        ),
    })
    renderMine()

    const classes = within(await screen.findByRole('region', { name: 'Tus clases sueltas' }))
    expect(classes.getByText('Jue 12 de nov · 18:00')).toBeInTheDocument()
    expect(classes.getByText('Con pago previo')).toBeInTheDocument()
    expect(classes.getByText('Jue 19 de nov · 18:00')).toBeInTheDocument()
    expect(classes.getByText('Sin pago previo')).toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Tu estado' })).not.toBeInTheDocument()
  })

  it('RN11_aDropInStudentWithoutClassesSaysSo', async () => {
    stubApi({
      [MINE]: () =>
        jsonResponse(200, monthly({ enrollmentType: 'DROP_IN', paymentStanding: null, payments: [] })),
    })
    renderMine()

    expect(await screen.findByText('No tenés clases sueltas.')).toBeInTheDocument()
  })

  it('DI174_neverMonthlyStudentHasNoStandingAndSaysWhy', async () => {
    stubApi({ [MINE]: () => jsonResponse(200, monthly({ paymentStanding: null })) })
    renderMine()

    expect(
      await screen.findByText('Nunca fuiste mensual: no tenés Al día / Adeuda.'),
    ).toBeInTheDocument()
    expect(screen.queryByText('Al día')).not.toBeInTheDocument()
    expect(screen.queryByText('Adeuda')).not.toBeInTheDocument()
  })

  it('RF36_showsLoadingAndThenAnErrorWithRetry', async () => {
    let attempts = 0
    stubApi({
      [MINE]: () => {
        attempts += 1
        return attempts <= 2 ? errorResponse(500, 'internal_error', 'Falló.') : jsonResponse(200, monthly())
      },
    })
    renderMine()

    expect(await screen.findByText('Cargando pagos…')).toBeInTheDocument()
    expect(await screen.findByText('No pudimos cargar tus pagos')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByText('Estás al día.')).toBeInTheDocument()
  })
})
