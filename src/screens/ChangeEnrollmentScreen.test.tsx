import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { brunoProfile, lesson, lucasProfile, luciaProfile } from '../test/students'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'
import { noCancelled } from './withdrawalFixtures'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T15:00:00Z'))
})
afterEach(() => vi.useRealTimers())

const MONTHLY_PROFILE = 'GET /api/v1/students/11'
const DROP_IN_PROFILE = 'GET /api/v1/students/13'
const IMPACT_11 = 'GET /api/v1/students/11/enrollment-change-impact'
const IMPACT_13 = 'GET /api/v1/students/13/enrollment-change-impact'
const CHANGE_11 = 'POST /api/v1/students/11/change-enrollment-type'
const CHANGE_13 = 'POST /api/v1/students/13/change-enrollment-type'

const fixedSlot = { id: 3, dayOfWeek: 2, startTime: '18:00', endTime: '20:00' }

function toDropInImpact(overrides: Record<string, unknown> = {}) {
  return {
    studentId: 11,
    name: 'Lucía Pérez',
    from: 'MONTHLY',
    to: 'DROP_IN',
    fixedSlot,
    fixedBookings: [lesson(101, '2026-11-24', 'FIXED'), lesson(102, '2026-12-01', 'FIXED')],
    makeupBookings: [lesson(103, '2026-11-26', 'MAKEUP')],
    openMakeupRequest: { requestId: 9, lessonDate: '2026-12-03', slotId: 3 },
    dropInBookings: [],
    pendingWithdrawalRequest: false,
    ...overrides,
  }
}

function toMonthlyImpact(dropIns: { prepaid: boolean; date: string }[]) {
  return {
    studentId: 13,
    name: 'Lucas Díaz',
    from: 'DROP_IN',
    to: 'MONTHLY',
    fixedSlot: null,
    fixedBookings: [],
    makeupBookings: [],
    openMakeupRequest: null,
    pendingWithdrawalRequest: false,
    dropInBookings: dropIns.map(({ prepaid, date }, index) => ({
      lesson: lesson(300 + index, date, 'DROP_IN', { startTime: '10:00', endTime: '12:00' }),
      prepaid,
    })),
  }
}

describe('ChangeEnrollmentScreen', () => {
  it('CP23_toDropInListsWhatIsCancelledAndConfirms', async () => {
    const user = userEvent.setup()
    let changed = false
    const fetchFn = stubApi({
      [MONTHLY_PROFILE]: () =>
        jsonResponse(200, changed ? { ...luciaProfile, enrollmentType: 'DROP_IN', fixedSlot: null } : luciaProfile),
      [IMPACT_11]: () => jsonResponse(200, toDropInImpact()),
      [CHANGE_11]: () => {
        changed = true
        return jsonResponse(200, {
          student: { ...luciaProfile, enrollmentType: 'DROP_IN', fixedSlot: null },
          cancelled: { ...noCancelled, fixedBookings: 2, makeupBookings: 1, makeupRequests: 1 },
          closedWithdrawalRequests: 0,
        })
      },
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/enrollment' })

    expect(await screen.findByRole('heading', { name: 'Pasar a clase suelta', level: 1 })).toBeInTheDocument()
    const card = within(await screen.findByRole('region', { name: 'Qué cambia' }))
    expect(
      card.getByText('Su turno fijo (Martes 18:00 a 20:00) se libera y se cancelan sus clases de ese turno.'),
    ).toBeInTheDocument()
    expect(card.getByText('Recuperaciones reservadas: 1. Se le devuelve el derecho.')).toBeInTheDocument()
    expect(card.getByText('Su solicitud de recuperación del Jue 3 de dic se cancela.')).toBeInTheDocument()
    expect(screen.queryByText(/Clases fijas que se cancelan/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Cancelar' })).not.toBeInTheDocument()
    expect(requestsTo(fetchFn, IMPACT_11)[0]?.url).toContain('to=DROP_IN')

    await user.click(screen.getByRole('button', { name: 'Pasar a clase suelta' }))
    const dialog = screen.getByRole('alertdialog', { name: '¿Pasar a Lucía Pérez a clase suelta?' })
    expect(dialog).toHaveTextContent(
      'Se libera su turno fijo, se cancelan sus próximas clases y se cancela su solicitud de recuperación.',
    )
    expect(requestsTo(fetchFn, CHANGE_11)).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Sí, pasar a clase suelta' }))

    expect(
      await screen.findByText('Lucía Pérez ahora es de clase suelta.'),
    ).toBeInTheDocument()
    expect(await requestsTo(fetchFn, CHANGE_11)[0]?.json()).toEqual({ enrollmentType: 'DROP_IN' })
    expect(screen.getByTestId('location')).toHaveTextContent('/students/11')
  })

  it('DI171_toMonthlyListsDropInsWithPaidInText', async () => {
    stubApi({
      [DROP_IN_PROFILE]: () => jsonResponse(200, lucasProfile),
      [IMPACT_13]: () =>
        jsonResponse(
          200,
          toMonthlyImpact([
            { prepaid: true, date: '2026-11-26' },
            { prepaid: false, date: '2026-12-03' },
          ]),
        ),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/13/enrollment' })

    expect(await screen.findByRole('heading', { name: 'Pasar a mensual', level: 1 })).toBeInTheDocument()
    const list = within(await screen.findByRole('region', { name: 'Clases sueltas que se cancelan' }))
    const rows = list.getAllByRole('listitem').map((row) => row.textContent)
    expect(rows).toEqual(['Jue 26 de nov · 10:00 · Pagada', 'Jue 3 de dic · 10:00 · Sin pagar'])
    expect(
      screen.getByText('Los pagos ya registrados no cambian. Después asignale un turno fijo.'),
    ).toBeInTheDocument()
  })

  it('DI178_toMonthlyShowsTodayAsStart', async () => {
    stubApi({
      [DROP_IN_PROFILE]: () => jsonResponse(200, lucasProfile),
      [IMPACT_13]: () => jsonResponse(200, toMonthlyImpact([])),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/13/enrollment' })

    expect(await screen.findByText('Ingreso como mensual: hoy, 20/11/2026.')).toBeInTheDocument()
  })

  it('RF05_toMonthlyWithNothingToCancelAppliesWithoutDialog', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi({
      [DROP_IN_PROFILE]: () => jsonResponse(200, lucasProfile),
      [IMPACT_13]: () => jsonResponse(200, toMonthlyImpact([])),
      [CHANGE_13]: () =>
        jsonResponse(200, {
          student: { ...lucasProfile, enrollmentType: 'MONTHLY' },
          cancelled: noCancelled,
        }),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/13/enrollment' })

    await screen.findByText(/Ingreso como mensual/)
    await user.click(screen.getByRole('button', { name: 'Pasar a mensual' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(await screen.findByText('Lucas Díaz ahora es mensual.')).toBeInTheDocument()
    expect(await requestsTo(fetchFn, CHANGE_13)[0]?.json()).toEqual({ enrollmentType: 'MONTHLY' })
  })

  it('RF05_toMonthlyWithDropInsAsksConfirmation', async () => {
    const user = userEvent.setup()
    stubApi({
      [DROP_IN_PROFILE]: () => jsonResponse(200, lucasProfile),
      [IMPACT_13]: () => jsonResponse(200, toMonthlyImpact([{ prepaid: false, date: '2026-12-03' }])),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/13/enrollment' })

    await screen.findByText(/Ingreso como mensual/)
    await user.click(screen.getByRole('button', { name: 'Pasar a mensual' }))

    expect(screen.getByRole('alertdialog', { name: '¿Pasar a Lucas Díaz a mensual?' })).toHaveTextContent(
      'Se cancelan 1 clase suelta.',
    )
  })

  it('RF05_aFixedSlotAloneStillAsksConfirmationWithoutNumbers', async () => {
    const user = userEvent.setup()
    stubApi({
      [MONTHLY_PROFILE]: () => jsonResponse(200, luciaProfile),
      [IMPACT_11]: () =>
        jsonResponse(200, toDropInImpact({ fixedBookings: [], makeupBookings: [], openMakeupRequest: null })),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/enrollment' })

    await screen.findByRole('region', { name: 'Qué cambia' })
    await user.click(screen.getByRole('button', { name: 'Pasar a clase suelta' }))

    const dialog = screen.getByRole('alertdialog', { name: '¿Pasar a Lucía Pérez a clase suelta?' })
    expect(dialog).toHaveTextContent('Se libera su turno fijo y se cancelan sus próximas clases.')
    expect(dialog).not.toHaveTextContent(/\d/)
  })

  it('DI190_toDropInWithAPendingWithdrawalRequestSaysItIsClosed', async () => {
    const user = userEvent.setup()
    stubApi({
      [MONTHLY_PROFILE]: () => jsonResponse(200, luciaProfile),
      [IMPACT_11]: () =>
        jsonResponse(
          200,
          toDropInImpact({
            fixedSlot: null,
            fixedBookings: [],
            makeupBookings: [],
            openMakeupRequest: null,
            pendingWithdrawalRequest: true,
          }),
        ),
      [CHANGE_11]: () =>
        jsonResponse(200, {
          student: { ...luciaProfile, enrollmentType: 'DROP_IN', fixedSlot: null },
          cancelled: noCancelled,
          closedWithdrawalRequests: 1,
        }),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/enrollment' })

    const card = within(await screen.findByRole('region', { name: 'Qué cambia' }))
    expect(card.getByText('Su solicitud de baja se cierra: deja de ser mensual.')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pasar a clase suelta' }))
    const dialog = screen.getByRole('alertdialog', { name: '¿Pasar a Lucía Pérez a clase suelta?' })
    expect(dialog).toHaveTextContent('Se cierra su solicitud de baja.')
    await user.click(within(dialog).getByRole('button', { name: 'Sí, pasar a clase suelta' }))

    expect(
      await screen.findByText('Lucía Pérez ahora es de clase suelta. Cerramos su solicitud de baja.'),
    ).toBeInTheDocument()
  })

  it('DI190_theNoticeHasNoMentionWhenNoRequestWasClosed', async () => {
    const user = userEvent.setup()
    stubApi({
      [MONTHLY_PROFILE]: () => jsonResponse(200, luciaProfile),
      [IMPACT_11]: () => jsonResponse(200, toDropInImpact()),
      [CHANGE_11]: () =>
        jsonResponse(200, {
          student: { ...luciaProfile, enrollmentType: 'DROP_IN', fixedSlot: null },
          cancelled: noCancelled,
          closedWithdrawalRequests: 0,
        }),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/enrollment' })

    await screen.findByRole('region', { name: 'Qué cambia' })
    await user.click(screen.getByRole('button', { name: 'Pasar a clase suelta' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, pasar a clase suelta' }))

    expect(await screen.findByText('Lucía Pérez ahora es de clase suelta.')).toBeInTheDocument()
    expect(screen.queryByText(/Cerramos su solicitud/)).not.toBeInTheDocument()
  })

  it('DI190_toMonthlyIgnoresThePendingRequestFlag', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi({
      [DROP_IN_PROFILE]: () => jsonResponse(200, lucasProfile),
      [IMPACT_13]: () => jsonResponse(200, { ...toMonthlyImpact([]), pendingWithdrawalRequest: true }),
      [CHANGE_13]: () =>
        jsonResponse(200, {
          student: { ...lucasProfile, enrollmentType: 'MONTHLY' },
          cancelled: noCancelled,
          closedWithdrawalRequests: 0,
        }),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/13/enrollment' })

    await screen.findByText(/Ingreso como mensual/)
    expect(screen.queryByText(/solicitud de baja/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Pasar a mensual' }))
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await screen.findByText('Lucas Díaz ahora es mensual.')
    expect(requestsTo(fetchFn, CHANGE_13)).toHaveLength(1)
  })

  it('RF05_inactiveConflictShowsTheMessage', async () => {
    stubApi({
      [MONTHLY_PROFILE]: () => jsonResponse(200, luciaProfile),
      [IMPACT_11]: () => errorResponse(409, 'student_inactive', 'El alumno está inactivo.'),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/enrollment' })

    expect(await screen.findByText('El alumno está inactivo.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver a la ficha' })).toHaveAttribute('href', '/students/11')
    expect(screen.queryByRole('button', { name: 'Pasar a clase suelta' })).not.toBeInTheDocument()
  })

  it('RF05_anInactiveProfileDoesNotAskForTheImpact', async () => {
    const fetchFn = stubApi({ 'GET /api/v1/students/14': () => jsonResponse(200, brunoProfile) })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/14/enrollment' })

    expect(await screen.findByText('El alumno está inactivo: no se le cambia la modalidad.')).toBeInTheDocument()
    expect(requestsTo(fetchFn, 'GET /api/v1/students/14/enrollment-change-impact')).toHaveLength(0)
  })

  it('DI187_aScheduledWithdrawalGetsTheReasonAndNoForm', async () => {
    const fetchFn = stubApi({
      [MONTHLY_PROFILE]: () => jsonResponse(200, { ...luciaProfile, withdrawalEffectiveDate: '2026-12-01' }),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/enrollment' })

    expect(
      await screen.findByText('Tiene la baja programada para el 1 de dic de 2026: no se le cambia la modalidad.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver a la ficha' })).toHaveAttribute('href', '/students/11')
    expect(screen.queryByRole('button', { name: 'Pasar a clase suelta' })).not.toBeInTheDocument()
    expect(requestsTo(fetchFn, IMPACT_11)).toHaveLength(0)
  })

  it('DI187_aScheduledConflictOnTheActionShowsItsText', async () => {
    const user = userEvent.setup()
    stubApi({
      [MONTHLY_PROFILE]: () => jsonResponse(200, luciaProfile),
      [IMPACT_11]: () => jsonResponse(200, toDropInImpact()),
      [CHANGE_11]: () => errorResponse(409, 'withdrawal_scheduled', 'otro texto'),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/enrollment' })

    await screen.findByRole('heading', { name: 'Qué cambia' })
    await user.click(screen.getByRole('button', { name: 'Pasar a clase suelta' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, pasar a clase suelta' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Error: Ya tiene la baja programada.')
  })

  it('RF05_loadingShowsTheTextAndTheActionWaits', async () => {
    stubApi({
      [MONTHLY_PROFILE]: () => jsonResponse(200, luciaProfile),
      [IMPACT_11]: () => new Promise<Response>(() => {}),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/enrollment' })

    expect(await screen.findByText('Calculando a quién afecta…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pasar a clase suelta' })).toHaveAttribute('aria-disabled', 'true')
  })
})
