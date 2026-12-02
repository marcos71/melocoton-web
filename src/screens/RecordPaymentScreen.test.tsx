import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'

const DIRECTORY = 'GET /api/v1/students/directory'
const PROFILE = 'GET /api/v1/students/11'
const PAYABLE = 'GET /api/v1/students/11/payable-items'
const PREVIEW = 'POST /api/v1/payments/preview'
const RECORD = 'POST /api/v1/payments'

const lucia = { id: 11, name: 'Lucía Pérez', phone: '11 5555-0101', active: true }
const lucas = { id: 13, name: 'Lucas Díaz', phone: '11 5555-0104', active: true }

const monthlyProfile = {
  id: 11,
  name: 'Lucía Pérez',
  email: 'lucia@ejemplo.com',
  phone: '11 5555-0101',
  active: true,
  enrollmentType: 'MONTHLY',
  monthlyStartDate: '2026-09-01',
  fixedSlot: null,
  paymentStanding: 'IN_ARREARS',
  owedMonths: ['2026-10'],
  upcomingLessons: [],
}

const owedPayable = {
  enrollmentType: 'MONTHLY',
  periods: [
    { period: '2026-10', owed: true },
    { period: '2026-11', owed: false },
  ],
  dropInBookings: [],
}

const monthlySummary = {
  studentId: 11,
  studentName: 'Lucía Pérez',
  concept: 'MONTHLY_FEE',
  period: '2026-10',
  amount: 25000,
  paidOn: '2026-11-20',
  method: 'CASH',
}

const recordedMonthly = {
  payment: {
    id: 50,
    studentId: 11,
    concept: 'MONTHLY_FEE',
    period: '2026-10',
    amount: 25000,
    paidOn: '2026-11-20',
    method: 'CASH',
    recordedAt: '2026-11-20T15:00:00Z',
    recordedBy: 1,
  },
  owedMonths: ['2026-11'],
  paymentStanding: 'IN_ARREARS',
}

const existingPayment = { id: 3, amount: 25000, method: 'CASH', paidOn: '2026-11-02' }
const duplicateWarning = {
  code: 'possible_duplicate',
  message: 'Ya hay un pago igual.',
  details: { existingPayment },
}

type Routes = Parameters<typeof stubApi>[0]

function stubPayments(overrides: Routes = {}, students = [lucia, lucas]) {
  return stubApi({
    'GET /api/v1/pending-items': () =>
      jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
    [DIRECTORY]: () => jsonResponse(200, students),
    [PROFILE]: () => jsonResponse(200, monthlyProfile),
    [PAYABLE]: () => jsonResponse(200, owedPayable),
    [PREVIEW]: () => jsonResponse(200, { summary: monthlySummary, warnings: [] }),
    [RECORD]: () => jsonResponse(201, recordedMonthly),
    ...overrides,
  })
}

function renderNew(path = '/payments/new', state?: unknown) {
  return renderApp({ role: 'LEAD_TEACHER', path, state })
}

async function chooseStudent(name = 'Lucía Pérez') {
  await userEvent.click(await screen.findByRole('button', { name: /Alumno/ }))
  await userEvent.type(screen.getByRole('searchbox', { name: 'Buscar por nombre' }), name)
  await userEvent.click(screen.getByRole('option', { name }))
}

async function typeAmount(value = '25000') {
  await userEvent.type(screen.getByLabelText('Monto'), value)
}

function review() {
  return userEvent.click(screen.getByRole('button', { name: 'Revisar pago' }))
}

async function bodyOf(fetchFn: Parameters<typeof requestsTo>[0], key: string) {
  const [request] = requestsTo(fetchFn, key).slice(-1)
  return request?.json()
}

beforeEach(() => {
  // 12:00 in the workshop on Friday 20 November 2026.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T15:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
  onlineManager.setOnline(true)
})

describe('RecordPaymentScreen: the form', () => {
  it('RF34_startsWithTheWarningAnEmptyAmountAndTodaysDate', async () => {
    stubPayments()
    renderNew()

    expect(await screen.findByRole('heading', { name: 'Registrar pago', level: 1 })).toHaveFocus()
    expect(screen.getByText(/Un pago es definitivo: una vez guardado/)).toBeInTheDocument()
    expect(screen.getByLabelText('Monto')).toHaveValue('')
    expect(screen.getByLabelText('Monto')).toHaveAttribute('inputmode', 'numeric')
    expect(screen.getByLabelText('Fecha de pago')).toHaveValue('2026-11-20')
    expect(screen.getByLabelText('Fecha de pago')).toHaveAttribute('max', '2026-11-20')
    expect(screen.getByRole('radio', { name: 'Efectivo' })).toBeChecked()
    expect(screen.getByRole('link', { name: 'Cancelar' })).toHaveAttribute('href', '/payments')
  })

  it('RF34_theOldestOwedMonthIsTheDefaultAndOffersTheCurrentOne', async () => {
    stubPayments()
    renderNew()
    await chooseStudent()

    const select = await screen.findByLabelText('Mes que paga')
    expect(select).toHaveValue('2026-10')
    expect(screen.getByRole('option', { name: 'Octubre 2026 (adeudado)' })).toBeInTheDocument()
    expect(screen.getByRole('option', { name: 'Noviembre 2026' })).toBeInTheDocument()
    expect(select).toHaveAccessibleDescription(
      'Adeuda octubre 2026. Se ofrecen los meses adeudados y el mes en curso.',
    )
  })

  it('RF34_monthlyHappyPathSendsThePreviewThenTheSaveAndShowsTheNewStanding', async () => {
    const fetchFn = stubPayments()
    renderNew()
    await chooseStudent()
    await screen.findByLabelText('Mes que paga')
    await typeAmount()

    await review()

    expect(await screen.findByRole('heading', { name: 'Confirmar pago' })).toHaveFocus()
    expect(await bodyOf(fetchFn, PREVIEW)).toEqual({
      studentId: 11,
      concept: 'MONTHLY_FEE',
      period: '2026-10',
      amount: 25000,
      paidOn: '2026-11-20',
      method: 'CASH',
    })
    expect(screen.getByText('Revisá antes de guardar')).toBeInTheDocument()
    expect(screen.getByText('Octubre 2026')).toBeInTheDocument()
    expect(screen.getByText('$ 25.000')).toBeInTheDocument()
    expect(screen.getByText(/Esto es definitivo: no se puede editar, eliminar ni anular/)).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar y guardar' }))

    expect(await screen.findByRole('heading', { name: 'Pago registrado' })).toHaveFocus()
    expect(await bodyOf(fetchFn, RECORD)).toEqual({
      studentId: 11,
      concept: 'MONTHLY_FEE',
      period: '2026-10',
      amount: 25000,
      paidOn: '2026-11-20',
      method: 'CASH',
      confirmDuplicate: false,
    })
    expect(screen.getByText('Lucía Pérez figura Adeuda: noviembre 2026.')).toBeInTheDocument()
    expect(screen.queryByText(/no se puede editar ni eliminar/)).not.toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Volver a Pagos' })).toHaveAttribute('href', '/payments')
  })

  it('RF34_showsAlDiaWhenTheApiSaysSo', async () => {
    stubPayments({
      [RECORD]: () => jsonResponse(201, { ...recordedMonthly, owedMonths: [], paymentStanding: 'UP_TO_DATE' }),
    })
    renderNew()
    await chooseStudent()
    await screen.findByLabelText('Mes que paga')
    await typeAmount()
    await review()
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar y guardar' }))

    expect(await screen.findByText('Lucía Pérez figura Al día.')).toBeInTheDocument()
  })

  it('RF35_dropInPathPreselectsTheOldestUnpaidClassAndShowsPrepayment', async () => {
    const dropInPayable = {
      enrollmentType: 'DROP_IN',
      periods: [],
      dropInBookings: [
        { id: 202, lessonDate: '2026-11-19', startTime: '18:00', prepaymentStatus: 'NOT_PREPAID', status: 'SCHEDULED' },
        { id: 201, lessonDate: '2026-11-12', startTime: '18:00', prepaymentStatus: 'PREPAID', status: 'PRESENT' },
        { id: 203, lessonDate: '2026-11-26', startTime: '18:00', prepaymentStatus: 'NOT_PREPAID', status: 'SCHEDULED' },
      ],
    }
    const fetchFn = stubPayments(
      {
        'GET /api/v1/students/13/payable-items': () => jsonResponse(200, dropInPayable),
        [PREVIEW]: () =>
          jsonResponse(200, {
            summary: {
              ...monthlySummary,
              studentId: 13,
              studentName: 'Lucas Díaz',
              concept: 'DROP_IN_CLASS',
              period: null,
              bookingId: 202,
              lessonDate: '2026-11-19',
              startTime: '18:00',
            },
            warnings: [],
          }),
        [RECORD]: () =>
          jsonResponse(201, {
            payment: { ...recordedMonthly.payment, concept: 'DROP_IN_CLASS', period: null, bookingId: 202 },
            owedMonths: [],
            paymentStanding: null,
            prepaymentStatus: 'PREPAID',
          }),
      },
    )
    renderNew()
    await chooseStudent('Lucas Díaz')

    expect(await screen.findByRole('radio', { name: /Jue 12 de nov · 18:00/ })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Jue 19 de nov · 18:00/ })).toBeChecked()
    expect(screen.getByRole('radio', { name: /Jue 12 de nov · 18:00/ })).toHaveAccessibleDescription('Con pago previo')
    expect(screen.getByRole('radio', { name: /Jue 19 de nov · 18:00/ })).toHaveAccessibleDescription('Sin pago previo')
    expect(screen.getByText('Al guardar, esa clase pasa a Con pago previo.')).toBeInTheDocument()
    // Mensualidad is unavailable for a drop-in student, with its reason.
    expect(screen.getByRole('radio', { name: /Mensualidad/ })).toHaveAccessibleDescription(
      'Es alumno de clase suelta: no paga mensualidad.',
    )

    await typeAmount('8000')
    await review()
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar y guardar' }))

    expect(await screen.findByText('La clase del jueves 19 de noviembre figura Con pago previo.')).toBeInTheDocument()
    const previewBody = await bodyOf(fetchFn, PREVIEW)
    expect(previewBody).toMatchObject({ concept: 'DROP_IN_CLASS', bookingId: 202 })
    expect(previewBody).not.toHaveProperty('period')
  })

  it('RF34_aConceptWithNothingToPayIsInactiveWithItsReason', async () => {
    stubPayments({
      [PAYABLE]: () => jsonResponse(200, { enrollmentType: 'MONTHLY', periods: [{ period: '2026-11', owed: false }], dropInBookings: [] }),
    })
    renderNew()
    await chooseStudent()

    expect(await screen.findByRole('radio', { name: /^Clase suelta/ })).toHaveAccessibleDescription(
      'No tiene clases sueltas para pagar.',
    )
    expect(screen.getByRole('radio', { name: /^Mensualidad/ })).toBeChecked()
  })

  it('RF34_aMonthlyStudentWithNoMonthsToChargeGetsANeutralReason', async () => {
    stubPayments({
      [PAYABLE]: () =>
        jsonResponse(200, {
          enrollmentType: 'MONTHLY',
          periods: [],
          dropInBookings: [
            { id: 202, lessonDate: '2026-11-19', startTime: '18:00', prepaymentStatus: 'NOT_PREPAID', status: 'SCHEDULED' },
          ],
        }),
    })
    renderNew()
    await chooseStudent()

    expect(await screen.findByRole('radio', { name: /^Mensualidad/ })).toHaveAccessibleDescription(
      'No hay meses para cobrar ahora. Los meses futuros no se cobran.',
    )
  })

  it('RF34_whenThereIsNothingToChargeTheButtonIsInactiveWithTheReason', async () => {
    const fetchFn = stubPayments({
      [PAYABLE]: () => jsonResponse(200, { enrollmentType: 'MONTHLY', periods: [], dropInBookings: [] }),
    })
    renderNew()
    await chooseStudent()

    expect(await screen.findByText(/No hay nada para cobrarle a Lucía Pérez ahora/)).toBeInTheDocument()
    const button = screen.getByRole('button', { name: 'Revisar pago' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('No hay nada para cobrar.')
    await userEvent.click(button)
    expect(requestsTo(fetchFn, PREVIEW)).toHaveLength(0)
    expect(screen.queryByRole('link', { name: 'Anotar clase suelta' })).not.toBeInTheDocument()
  })

  it('RF34_aDropInStudentWithNothingToChargeGetsALinkToBookAClass', async () => {
    stubPayments({
      'GET /api/v1/students/13/payable-items': () => jsonResponse(200, { enrollmentType: 'DROP_IN', periods: [], dropInBookings: [] }),
    })
    renderNew()
    await chooseStudent('Lucas Díaz')

    expect(await screen.findByRole('link', { name: 'Anotar clase suelta' })).toHaveAttribute(
      'href',
      '/students/13/drop-in/new',
    )
  })

  it('RF34_anEmptyAmountIsRejectedBeforeAnyApiCall', async () => {
    const fetchFn = stubPayments()
    renderNew()
    await screen.findByLabelText('Monto')

    await review()

    expect(await screen.findByText('Revisá 2 datos.')).toBeInTheDocument()
    expect(screen.getAllByText('Elegí un alumno.').length).toBeGreaterThan(0)
    expect(screen.getAllByText('Ingresá un monto mayor a 0.').length).toBeGreaterThan(0)
    expect(screen.getByLabelText('Monto')).toHaveAccessibleDescription(/Error: Ingresá un monto mayor a 0\./)
    expect(requestsTo(fetchFn, PREVIEW)).toHaveLength(0)
  })

  it('RF34_anAmountWithCentsAsksForAWholeNumber', async () => {
    stubPayments()
    renderNew()
    await chooseStudent()
    await screen.findByLabelText('Mes que paga')
    await typeAmount('25,5')

    await review()

    expect((await screen.findAllByText('Sin centavos: ingresá un número entero.')).length).toBeGreaterThan(0)
  })

  it('DI117_aPaymentDateAfterTodayIsRejectedOnTheClient', async () => {
    const fetchFn = stubPayments()
    renderNew()
    await chooseStudent()
    await screen.findByLabelText('Mes que paga')
    await typeAmount()
    fireEvent.change(screen.getByLabelText('Fecha de pago'), { target: { value: '2026-11-21' } })

    await review()

    expect((await screen.findAllByText('La fecha no puede ser posterior a hoy.')).length).toBeGreaterThan(0)
    expect(requestsTo(fetchFn, PREVIEW)).toHaveLength(0)
  })

  it('RF34_theStudentOfTheQueryStringIsPreselected', async () => {
    stubPayments()
    renderNew('/payments/new?student=11')

    expect(await screen.findByLabelText('Mes que paga')).toHaveValue('2026-10')
    expect(screen.getByRole('button', { name: /Alumno/ })).toHaveTextContent('Lucía Pérez')
  })

  it('RF34_aStudentThatIsNotActiveInTheQueryStringIsIgnored', async () => {
    stubPayments()
    renderNew('/payments/new?student=99')

    expect(await screen.findByRole('button', { name: /Alumno/ })).toHaveTextContent('Elegí un alumno')
    expect(screen.queryByLabelText('Mes que paga')).not.toBeInTheDocument()
  })

  it('RF34_withNoActiveStudentsTheButtonIsInactiveWithTheReason', async () => {
    stubPayments({}, [])
    renderNew()

    expect(await screen.findAllByText('No hay alumnos activos.')).toHaveLength(2)
    expect(screen.getByRole('button', { name: 'Revisar pago' })).toHaveAccessibleDescription('No hay alumnos activos.')
  })

  it('RNF05_offlineTheReviewButtonIsInactiveWithTheReason', async () => {
    stubPayments()
    renderNew()
    await screen.findByLabelText('Monto')

    act(() => onlineManager.setOnline(false))

    const button = screen.getByRole('button', { name: 'Revisar pago' })
    expect(button).toHaveAccessibleDescription('Sin conexión: conectate para registrar el pago.')
    expect(button).toHaveAttribute('aria-disabled', 'true')
  })

  it('RF34_whatTheStudentCanPayShowsALoadingAndAnErrorStateWithRetry', async () => {
    let attempts = 0
    stubPayments({
      [PAYABLE]: () => {
        attempts += 1
        return attempts <= 2 ? errorResponse(500, 'internal_error', 'Falló.') : jsonResponse(200, owedPayable)
      },
    })
    renderNew()
    await chooseStudent()

    expect(await screen.findByText('No pudimos cargar qué puede pagar')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByLabelText('Mes que paga')).toBeInTheDocument()
  })
})

describe('RecordPaymentScreen: one read per student (DI-127)', () => {
  it('DI127_choosingAStudentReadsOnlyThePayableItems', async () => {
    const fetchFn = stubPayments()
    renderNew()
    await chooseStudent()

    expect(await screen.findByLabelText('Mes que paga')).toBeInTheDocument()
    expect(requestsTo(fetchFn, PAYABLE)).toHaveLength(1)
    expect(requestsTo(fetchFn, PROFILE)).toHaveLength(0)
  })
})

describe('RecordPaymentScreen: the duplicate warning (8c)', () => {
  async function reachSummaryOrDuplicate() {
    renderNew()
    await chooseStudent()
    await screen.findByLabelText('Mes que paga')
    await typeAmount()
    await review()
  }

  it('RF35_aWarningOfThePreviewLeadsToTheDuplicateStepAndBackKeepsTheValues', async () => {
    stubPayments({
      [PREVIEW]: () => jsonResponse(200, { summary: monthlySummary, warnings: [duplicateWarning] }),
    })
    await reachSummaryOrDuplicate()

    expect(await screen.findByRole('heading', { name: 'Posible pago repetido' })).toBeInTheDocument()
    expect(
      screen.getByText(
        'Ya hay una mensualidad de octubre 2026 para Lucía Pérez, registrada el 2 de nov de 2026 ($ 25.000, efectivo). ¿Querés registrar otra igual?',
      ),
    ).toBeInTheDocument()

    await userEvent.click(screen.getByRole('button', { name: 'Volver y revisar' }))

    expect(await screen.findByLabelText('Monto')).toHaveValue('25000')
    expect(screen.getByLabelText('Mes que paga')).toHaveValue('2026-10')
    expect(screen.getByRole('button', { name: /Alumno/ })).toHaveTextContent('Lucía Pérez')
  })

  it('RF35_keepingGoingSendsTheSaveWithConfirmDuplicate', async () => {
    const fetchFn = stubPayments({
      [PREVIEW]: () => jsonResponse(200, { summary: monthlySummary, warnings: [duplicateWarning] }),
    })
    await reachSummaryOrDuplicate()

    await userEvent.click(await screen.findByRole('button', { name: 'Seguir de todos modos' }))

    expect(await screen.findByRole('heading', { name: 'Confirmar pago' })).toBeInTheDocument()
    expect(screen.getByText('Ya hay otro pago igual, registrado el 2 de nov de 2026.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar y guardar' }))

    await screen.findByRole('heading', { name: 'Pago registrado' })
    expect(await bodyOf(fetchFn, RECORD)).toMatchObject({ confirmDuplicate: true })
  })

  it('RF35_aConflictOnSaveLeadsToTheDuplicateStep', async () => {
    stubPayments({
      [RECORD]: () =>
        jsonResponse(409, {
          error: { code: 'possible_duplicate', message: 'Ya hay un pago igual.', details: { existingPayment } },
        }),
    })
    await reachSummaryOrDuplicate()
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar y guardar' }))

    expect(await screen.findByRole('heading', { name: 'Posible pago repetido' })).toBeInTheDocument()
    expect(screen.getByText(/Ya hay una mensualidad de octubre 2026 para Lucía Pérez/)).toBeInTheDocument()
  })

  it('RF35_withUnreadableDetailsTheApiMessageIsShown', async () => {
    stubPayments({
      [PREVIEW]: () =>
        jsonResponse(200, {
          summary: monthlySummary,
          warnings: [{ code: 'possible_duplicate', message: 'Mensaje de la API.', details: {} }],
        }),
    })
    await reachSummaryOrDuplicate()

    expect(await screen.findByText('Mensaje de la API.')).toBeInTheDocument()
  })
})

describe('RecordPaymentScreen: saving (8d, 8e, 8g)', () => {
  async function reachSummary() {
    renderNew()
    await chooseStudent()
    await screen.findByLabelText('Mes que paga')
    await typeAmount()
    await review()
    await screen.findByRole('button', { name: 'Confirmar y guardar' })
  }

  it('RN06_DI137_whileSavingTheBackButtonIsDisabledAndOnlyOnePostIsSent', async () => {
    const fetchFn = stubPayments({ [RECORD]: () => new Promise<Response>(() => {}) })
    await reachSummary()

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar y guardar' }))

    const saving = await screen.findByRole('button', { name: 'Guardando…' })
    expect(saving).toBeDisabled()
    expect(screen.getByRole('button', { name: 'Volver y corregir' })).toBeDisabled()
    expect(screen.getByText('Guardando el pago. No cierres esta pantalla.')).toBeInTheDocument()
    await userEvent.click(saving)
    expect(requestsTo(fetchFn, RECORD)).toHaveLength(1)
  })

  it('RN06_twoFastTapsSendOnlyOnePost', async () => {
    const fetchFn = stubPayments({ [RECORD]: () => new Promise<Response>(() => {}) })
    await reachSummary()

    const confirm = screen.getByRole('button', { name: 'Confirmar y guardar' })
    fireEvent.click(confirm)
    fireEvent.click(confirm)

    await screen.findByRole('button', { name: 'Guardando…' })
    expect(requestsTo(fetchFn, RECORD)).toHaveLength(1)
  })

  it('RN06_afterASaveTimeoutTheRetryNoLongerConfirmsTheDuplicate', async () => {
    let saves = 0
    const fetchFn = stubPayments({
      [PREVIEW]: () => jsonResponse(200, { summary: monthlySummary, warnings: [duplicateWarning] }),
      [RECORD]: () => {
        saves += 1
        return saves === 1 ? Promise.reject(new DOMException('slow', 'TimeoutError')) : jsonResponse(201, recordedMonthly)
      },
    })
    renderNew()
    await chooseStudent()
    await screen.findByLabelText('Mes que paga')
    await typeAmount()
    await review()
    await userEvent.click(await screen.findByRole('button', { name: 'Seguir de todos modos' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Confirmar y guardar' }))
    await screen.findByText(/No sabemos si se guardó/)
    expect(await bodyOf(fetchFn, RECORD)).toMatchObject({ confirmDuplicate: true })

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar y guardar' }))

    await screen.findByRole('heading', { name: 'Pago registrado' })
    expect(requestsTo(fetchFn, RECORD)).toHaveLength(2)
    expect(await bodyOf(fetchFn, RECORD)).toMatchObject({ confirmDuplicate: false })
  })

  it('RN06_aTimeoutSaysWeDoNotKnowIfItWasSavedAndStaysOnTheSummary', async () => {
    stubPayments({ [RECORD]: () => Promise.reject(new DOMException('slow', 'TimeoutError')) })
    await reachSummary()

    await userEvent.click(screen.getByRole('button', { name: 'Confirmar y guardar' }))

    expect(
      await screen.findByText(
        'La API tardó demasiado. No sabemos si se guardó: revisá la lista de Pagos antes de intentar de nuevo.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Confirmar pago' })).toBeInTheDocument()
  })

  it('DI137_theSummaryHasNoCancelAndBackToCorrectKeepsTheValues', async () => {
    stubPayments()
    await reachSummary()

    expect(screen.queryByRole('link', { name: 'Cancelar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Volver y corregir' }))

    expect(await screen.findByLabelText('Monto')).toHaveValue('25000')
  })

  it('RF34_offlineTheConfirmButtonIsInactiveWithTheReason', async () => {
    stubPayments()
    await reachSummary()

    act(() => onlineManager.setOnline(false))

    const button = screen.getByRole('button', { name: 'Confirmar y guardar' })
    expect(button).toHaveAccessibleDescription('Sin conexión: conectate para registrar el pago.')
  })

  it('RF34_recordAnotherPaymentResetsEveryField', async () => {
    stubPayments()
    await reachSummary()
    await userEvent.click(screen.getByRole('button', { name: 'Confirmar y guardar' }))
    await userEvent.click(await screen.findByRole('button', { name: 'Registrar otro pago' }))

    expect(await screen.findByRole('heading', { name: 'Registrar pago' })).toHaveFocus()
    expect(screen.getByLabelText('Monto')).toHaveValue('')
    expect(screen.getByRole('button', { name: /Alumno/ })).toHaveTextContent('Elegí un alumno')
    expect(screen.queryByLabelText('Mes que paga')).not.toBeInTheDocument()
  })
})

describe('RecordPaymentScreen: API errors', () => {
  async function fillAndReview() {
    renderNew()
    await chooseStudent()
    await screen.findByLabelText('Mes que paga')
    await typeAmount()
    await review()
  }

  it('RF34_aMonthThatIsNoLongerPayableShowsTheErrorAndReadsThePayableItemsAgain', async () => {
    const fetchFn = stubPayments({
      [PREVIEW]: () => errorResponse(400, 'period_not_payable', 'Ese mes ya no se puede pagar.'),
    })
    await fillAndReview()

    expect(await screen.findByText('Ese mes ya no se puede pagar.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Registrar pago' })).toBeInTheDocument()
    await waitFor(() => expect(requestsTo(fetchFn, PAYABLE).length).toBeGreaterThan(1))
    expect(screen.getByLabelText('Mes que paga')).toHaveValue('')
  })

  it('RF35_aClassThatIsNoLongerPayableClearsTheChoice', async () => {
    const dropIn = {
      enrollmentType: 'DROP_IN',
      periods: [],
      dropInBookings: [
        { id: 202, lessonDate: '2026-11-19', startTime: '18:00', prepaymentStatus: 'NOT_PREPAID', status: 'SCHEDULED' },
      ],
    }
    const fetchFn = stubPayments({
      [PAYABLE]: () => jsonResponse(200, dropIn),
      [PREVIEW]: () => errorResponse(400, 'booking_not_payable', 'Esa clase ya no se puede pagar.'),
    })
    renderNew()
    await chooseStudent()
    await typeAmount()
    expect(await screen.findByRole('radio', { name: /Jue 19 de nov/ })).toBeChecked()

    await review()

    expect(await screen.findByText('Esa clase ya no se puede pagar.')).toBeInTheDocument()
    await waitFor(() => expect(requestsTo(fetchFn, PAYABLE).length).toBeGreaterThan(1))
    expect(screen.getByRole('radio', { name: /Jue 19 de nov/ })).not.toBeChecked()
  })

  it('RF34_anInactiveStudentIsClearedFromTheForm', async () => {
    const fetchFn = stubPayments({
      [PREVIEW]: () => errorResponse(409, 'student_inactive', 'El alumno está inactivo.'),
    })
    await fillAndReview()

    expect(await screen.findByText('El alumno está inactivo.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Alumno/ })).toHaveTextContent('Elegí un alumno')
    await waitFor(() => expect(requestsTo(fetchFn, DIRECTORY).length).toBeGreaterThan(1))
  })

  it('RF34_aPreviewTimeoutSaysNothingWasSaved', async () => {
    stubPayments({ [PREVIEW]: () => Promise.reject(new DOMException('slow', 'TimeoutError')) })
    await fillAndReview()

    expect(await screen.findByText(/No se guardó nada: probá de nuevo/)).toBeInTheDocument()
  })
})

describe('RecordPaymentScreen: back target (DI-134)', () => {
  it('DI134_theBackButtonGoesToPagosByDefault', async () => {
    stubPayments()
    renderNew()

    expect(await screen.findByRole('link', { name: 'Volver a Pagos' })).toHaveAttribute('href', '/payments')
  })

  it('DI134_openedFromAFichaTheBackButtonAndCancelGoBackToIt', async () => {
    stubPayments()
    renderNew('/payments/new?student=11', { from: '/students/11' })

    expect(await screen.findByRole('link', { name: 'Volver a Ficha de Lucía Pérez' })).toHaveAttribute('href', '/students/11')
    expect(screen.getByRole('link', { name: 'Cancelar' })).toHaveAttribute('href', '/students/11')
  })

  it('DI134_aFromThatIsNotAFichaIsIgnored', async () => {
    stubPayments()
    renderNew('/payments/new', { from: 'https://example.com' })

    expect(await screen.findByRole('link', { name: 'Cancelar' })).toHaveAttribute('href', '/payments')
  })
})
