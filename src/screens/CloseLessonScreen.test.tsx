import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { closureDropIn, closureImpact } from '../test/lessonClosure'
import { apiLesson, mondayMorning, thursdayEvening } from '../test/slots'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi, stubTeacherHome } from '../test/utils'

const SLOTS = 'GET /api/v1/slots'
const LESSONS = 'GET /api/v1/lessons'
const IMPACT = 'GET /api/v1/slots/4/lessons/2026-11-26/closure-impact'
const CLOSE = 'POST /api/v1/slots/4/lessons/2026-11-26/close'

// Friday 20 Nov 2026, 12:00 in the workshop; the calendar covers up to Thursday 17 Dec.
beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T15:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  onlineManager.setOnline(true)
})

function thursday(date: string, overrides: { closed?: boolean; started?: boolean } = {}) {
  return {
    ...apiLesson(4, date, { dayOfWeek: 4, startTime: '18:00', endTime: '20:00', ...overrides }),
    closable: !(overrides.closed || overrides.started),
  }
}

const lessonList = () => [
  thursday('2026-11-26'),
  thursday('2026-12-03', { closed: true }),
  thursday('2026-12-10'),
  { ...thursday('2026-11-20', { started: true }), dayOfWeek: 5, startTime: '10:00', endTime: '12:00' },
]

const ana = closureDropIn(21, 'Ana Gil')
const impactBody = (overrides = {}) =>
  closureImpact({ slotId: 4, fixedBookings: 3, makeupBookings: 1, openRequests: 2, dropIns: [ana], ...overrides })
const closedBody = (overrides = {}) => ({
  closure: { id: 1, slotId: 4, lessonDate: '2026-11-26', reason: 'Feriado', createdAt: '2026-11-20T15:00:00Z' },
  fixedBookings: 3,
  makeupBookings: 1,
  makeupRequests: 2,
  dropInBookings: 1,
  dropIns: [ana],
  ...overrides,
})

function stubClose(routes: Parameters<typeof stubApi>[0] = {}) {
  return stubApi({
    [SLOTS]: () => jsonResponse(200, [mondayMorning, thursdayEvening]),
    [LESSONS]: () => jsonResponse(200, lessonList()),
    ...routes,
  })
}

function renderClose(path = '/slots/close-lesson?slot=4', state?: unknown) {
  return renderApp({ role: 'LEAD_TEACHER', path, state })
}

const dayButton = () => screen.findByRole('button', { name: 'Jueves 26 de noviembre, 18:00' })
const reasonField = () => screen.getByLabelText('Motivo (lo ven los alumnos)')

async function reachImpact(reason = 'Feriado') {
  await userEvent.click(await dayButton())
  await userEvent.type(reasonField(), reason)
  await userEvent.click(screen.getByRole('button', { name: 'Ver qué se afecta' }))
}

/** Taps Cerrar la clase once the impact is read: while it is calculated the button is inactive. */
async function tapCerrarLaClase() {
  await waitFor(() =>
    expect(screen.getByRole('button', { name: 'Cerrar la clase' })).not.toHaveAttribute('aria-disabled'),
  )
  await userEvent.click(screen.getByRole('button', { name: 'Cerrar la clase' }))
}

async function reachConfirm() {
  await reachImpact()
  await tapCerrarLaClase()
}

async function confirmClose() {
  await userEvent.click(await screen.findByRole('button', { name: 'Sí, cerrar la clase' }))
}

describe('CloseLessonScreen: pick the lesson (9a)', () => {
  it('CU19_preselectsTheSlotFromTheUrlAndShowsTheWindowCalendar', async () => {
    stubClose()
    renderClose()

    const heading = await screen.findByRole('heading', { level: 1, name: 'Cerrar una clase' })
    expect(heading).toHaveFocus()
    expect(await screen.findByText('Solo clases que todavía no empezaron.')).toBeInTheDocument()
    expect(await screen.findByLabelText('Turno')).toHaveValue('4')
    expect(await screen.findByText('Del 20 de noviembre al 17 de diciembre')).toBeInTheDocument()
  })

  it('CU19_anUnknownSlotInTheUrlPreselectsNothing', async () => {
    stubClose()
    renderClose('/slots/close-lesson?slot=99')

    expect(await screen.findByLabelText('Turno')).toHaveValue('')
    expect(screen.queryByText(/Del 20 de noviembre/)).not.toBeInTheDocument()
  })

  it('CU19_theSlotsAreListedByTheWeek', async () => {
    stubClose()
    renderClose('/slots/close-lesson')

    const options = within(await screen.findByLabelText('Turno')).getAllByRole('option')
    expect(options.map((option) => option.textContent)).toEqual([
      'Elegí un turno',
      'Lunes 10:00 a 12:00',
      'Jueves 18:00 a 20:00',
    ])
  })

  it('DI224_closedAndStartedDaysAreInactiveWithTheirText', async () => {
    stubClose()
    renderClose()

    await dayButton()
    expect(screen.getByText('Jueves 3 de diciembre, Cerrada')).toBeInTheDocument()
    expect(screen.getByText('Viernes 20 de noviembre, Ya empezó')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Jueves 10 de diciembre, 18:00' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cerrada|Ya empezó/ })).not.toBeInTheDocument()
  })

  it('CU19_changingTheSlotClearsTheChosenDayAndReplacesTheUrl', async () => {
    stubClose()
    renderClose('/slots/close-lesson?slot=4&date=2026-11-26')
    expect(await dayButton()).toHaveAttribute('aria-pressed', 'true')

    await userEvent.selectOptions(screen.getByLabelText('Turno'), '2')

    expect(screen.getByTestId('location')).toHaveTextContent(/^\/slots\/close-lesson\?slot=2$/)
    expect(screen.getByRole('button', { name: 'Ver qué se afecta' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('DI238_aClosableDateInTheUrlIsPreselected', async () => {
    stubClose()
    renderClose('/slots/close-lesson?slot=4&date=2026-11-26')

    const day = await dayButton()
    expect(day).toHaveAttribute('aria-pressed', 'true')
    expect(day).toHaveTextContent('Elegida')
    expect(screen.getByRole('button', { name: 'Ver qué se afecta' })).not.toHaveAttribute('aria-disabled')
  })

  it.each([
    ['2026-12-03', 'Jueves 3 de diciembre, Cerrada'],
    ['2026-11-20', 'Viernes 20 de noviembre, Ya empezó'],
  ])('DI238_aDateInTheUrlThatCannotBeClosedSelectsNothing_%s', async (date, text) => {
    stubClose()
    renderClose(`/slots/close-lesson?slot=4&date=${date}`)

    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(screen.queryByText('Elegida')).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Ver qué se afecta' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('CU19_withoutADayTheButtonIsInactiveAndSaysWhy', async () => {
    stubClose()
    renderClose()

    const button = await screen.findByRole('button', { name: 'Ver qué se afecta' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('Elegí una clase en el calendario.')).toBeInTheDocument()
  })

  it('CU19_offlineTheButtonIsInactiveAndSaysWhy', async () => {
    stubClose()
    renderClose('/slots/close-lesson?slot=4&date=2026-11-26')
    await dayButton()

    act(() => onlineManager.setOnline(false))

    expect(await screen.findByText('Sin conexión: hace falta internet para ver qué se afecta.')).toBeInTheDocument()
  })

  it('CU19_aBlankReasonShowsItsError', async () => {
    stubClose()
    renderClose('/slots/close-lesson?slot=4&date=2026-11-26')
    await dayButton()

    await userEvent.click(screen.getByRole('button', { name: 'Ver qué se afecta' }))

    expect(await screen.findByText('Escribí el motivo.')).toBeInTheDocument()
    expect(screen.queryByText('Calculando a quién afecta…')).not.toBeInTheDocument()
  })

  it('CU19_aReasonOverFiveHundredCharactersShowsItsError', async () => {
    stubClose()
    renderClose('/slots/close-lesson?slot=4&date=2026-11-26')
    await dayButton()
    await userEvent.click(reasonField())
    await userEvent.paste('a'.repeat(501))

    await userEvent.click(screen.getByRole('button', { name: 'Ver qué se afecta' }))

    expect(await screen.findByText('Hasta 500 caracteres.')).toBeInTheDocument()
    expect(screen.getByText('501 de 500')).toBeInTheDocument()
  })

  it('CU19_theReasonCountsItsCharactersAndHasAHint', async () => {
    stubClose()
    renderClose()
    await screen.findByLabelText('Turno')
    await userEvent.type(reasonField(), 'Feriado')

    expect(screen.getByText('7 de 500')).toBeInTheDocument()
    await userEvent.type(reasonField(), '   ')
    expect(screen.getByText('7 de 500')).toBeInTheDocument()
    expect(screen.getByText('Texto libre. Aparece en el calendario de cada alumno afectado.')).toBeInTheDocument()
  })

  it('CU19_noActiveSlotsSaysSo', async () => {
    stubClose({ [SLOTS]: () => jsonResponse(200, []) })
    renderClose('/slots/close-lesson')

    expect(await screen.findByText('No hay turnos activos.')).toBeInTheDocument()
    expect(screen.queryByLabelText('Turno')).not.toBeInTheDocument()
  })

  it('CU19_aFailedSlotsListOffersRetry', async () => {
    stubClose({ [SLOTS]: () => errorResponse(500, 'internal', 'Falló.') })
    renderClose('/slots/close-lesson')

    expect(await screen.findByText('No se pudieron cargar los turnos.', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
  })

  it('CU19_aFailedLessonsReadOffersRetry', async () => {
    let fail = true
    stubClose({
      [LESSONS]: () => (fail ? errorResponse(500, 'internal', 'Falló.') : jsonResponse(200, lessonList())),
    })
    renderClose()

    expect(await screen.findByText('No pudimos cargar las clases', {}, { timeout: 3000 })).toBeInTheDocument()
    fail = false
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await dayButton()).toBeInTheDocument()
  })

  it('CU19_whileTheLessonsLoadTheScreenSaysSo', async () => {
    stubClose({ [LESSONS]: () => new Promise<Response>(() => {}) })
    renderClose()

    expect(await screen.findByText('Cargando las clases…')).toBeInTheDocument()
  })

  it('CU19_aSlotWithNothingToCloseSaysSo', async () => {
    stubClose({ [LESSONS]: () => jsonResponse(200, []) })
    renderClose()

    expect(await screen.findByText('No hay clases para cerrar en las próximas 4 semanas.')).toBeInTheDocument()
  })
})

describe('CloseLessonScreen: the impact (9b, 9f, 9g)', () => {
  it('CU19_showsTheCountsTheMonthlyNoteAndTheDropInsToWarn', async () => {
    stubClose({ [IMPACT]: () => jsonResponse(200, impactBody()) })
    renderClose()

    await reachImpact('  Feriado puente  ')

    const heading = await screen.findByRole('heading', { level: 2, name: 'Jueves 26 de noviembre · 18:00 a 20:00' })
    expect(heading).toHaveFocus()
    expect(screen.getByText('Motivo que verán los alumnos: Feriado puente')).toBeInTheDocument()
    expect(screen.getByText('Reservas fijas que se cancelan').nextSibling).toHaveTextContent('3')
    expect(screen.getByText('Recuperaciones aprobadas que se devuelven').nextSibling).toHaveTextContent('1')
    expect(screen.getByText('Solicitudes con ese destino que se cancelan').nextSibling).toHaveTextContent('2')
    expect(screen.getByText('Clases sueltas que se anulan').nextSibling).toHaveTextContent('1')
    expect(screen.getByText('Los 3 alumnos mensuales reciben una recuperación excepcional.')).toBeInTheDocument()
    const card = within(screen.getByRole('region', { name: 'Avisales vos a estos alumnos' }))
    expect(card.getByRole('link', { name: 'Llamar a Ana Gil, 11 5555-0101' })).toHaveAttribute('href', 'tel:1155550101')
    expect(card.getByText('La app no les escribe. Su pago no se modifica.')).toBeInTheDocument()
  })

  it('CU19_rowsWithZeroAreLeftOutAndOneMonthlyStudentUsesTheSingular', async () => {
    stubClose({
      [IMPACT]: () =>
        jsonResponse(200, impactBody({ fixedBookings: 1, makeupBookings: 0, openRequests: 0, dropIns: [] })),
    })
    renderClose()
    await reachImpact()

    expect(await screen.findByText('El alumno mensual recibe una recuperación excepcional.')).toBeInTheDocument()
    expect(screen.queryByText('Clases sueltas que se anulan')).not.toBeInTheDocument()
    expect(screen.queryByText('Solicitudes con ese destino que se cancelan')).not.toBeInTheDocument()
    expect(screen.queryByRole('region', { name: 'Avisales vos a estos alumnos' })).not.toBeInTheDocument()
  })

  it('CU19_whileTheImpactIsCalculatedCerrarLaClaseIsInactiveWithItsReason', async () => {
    stubClose({ [IMPACT]: () => new Promise<Response>(() => {}) })
    renderClose()
    await reachImpact()

    expect(await screen.findByText('Calculando a quién afecta…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cerrar la clase' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('Esperá a que termine el cálculo.')).toBeInTheDocument()
  })

  it('DI225_withNobodyAffectedItSaysSoAndStillAllowsClosing', async () => {
    stubClose({
      [IMPACT]: () =>
        jsonResponse(200, impactBody({ fixedBookings: 0, makeupBookings: 0, openRequests: 0, dropIns: [] })),
    })
    renderClose()
    await reachImpact()

    expect(await screen.findByText('Nadie queda afectado')).toBeInTheDocument()
    expect(screen.getByText('No hay reservas ni solicitudes para esa clase.')).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Cerrar la clase' }))

    expect(await screen.findByRole('alertdialog')).toHaveTextContent('Nadie queda afectado.')
  })

  it('CU19_offlineCerrarLaClaseIsInactiveWithItsReason', async () => {
    stubClose({ [IMPACT]: () => jsonResponse(200, impactBody()) })
    renderClose()
    await reachImpact()
    await screen.findByText('Reservas fijas que se cancelan')

    act(() => onlineManager.setOnline(false))

    expect(await screen.findByText('Sin conexión: hace falta internet para cerrar la clase.')).toBeInTheDocument()
  })

  it('DI232_volverKeepsTheSlotTheDayAndTheReason', async () => {
    stubClose({ [IMPACT]: () => jsonResponse(200, impactBody()) })
    renderClose()
    await reachImpact('Feriado puente')
    await screen.findByText('Reservas fijas que se cancelan')

    await userEvent.click(screen.getByRole('button', { name: 'Volver' }))

    expect(screen.getByLabelText('Turno')).toHaveValue('4')
    expect(screen.getByRole('button', { name: 'Jueves 26 de noviembre, 18:00' })).toHaveAttribute('aria-pressed', 'true')
    expect(reasonField()).toHaveValue('Feriado puente')
  })

  it('CU19_aServerErrorOnTheImpactOffersRetryAndVolver', async () => {
    stubClose({ [IMPACT]: () => errorResponse(500, 'internal', 'Falló.') })
    renderClose()
    await reachImpact()

    expect(await screen.findByText('No pudimos calcular a quién afecta', {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Volver' })).toBeInTheDocument()
  })

  it('DI236_aRefusedImpactSendsYouBackToTheFirstStepWithTheError', async () => {
    stubClose({ [IMPACT]: () => errorResponse(409, 'lesson_already_started', 'Ya empezó.') })
    renderClose()
    await reachImpact()

    expect(await screen.findByText('Esa clase ya empezó')).toBeInTheDocument()
    expect(screen.getByLabelText('Turno')).toHaveValue('4')
    expect(screen.getByRole('button', { name: 'Ver qué se afecta' })).toHaveAttribute('aria-disabled', 'true')
  })
})

describe('CloseLessonScreen: refused impact reads again once', () => {
  it('DI236_aRefusedImpactReadsTheLessonsAgainOnlyOnce', async () => {
    const fetchFn = stubClose({ [IMPACT]: () => errorResponse(409, 'lesson_already_started', 'Ya empezó.') })
    renderClose()
    await reachImpact()
    await screen.findByText('Esa clase ya empezó')

    await new Promise((resolve) => setTimeout(resolve, 300))
    const settled = requestsTo(fetchFn, LESSONS).length
    await new Promise((resolve) => setTimeout(resolve, 300))

    expect(requestsTo(fetchFn, LESSONS)).toHaveLength(settled)
    expect(settled).toBe(2)
    expect(requestsTo(fetchFn, IMPACT)).toHaveLength(1)
  })
})

describe('CloseLessonScreen: confirm and done (9c, 9d)', () => {
  it('CU19_theConfirmationSaysWhatHappensAndTheSafeOptionHasTheFocus', async () => {
    stubClose({ [IMPACT]: () => jsonResponse(200, impactBody()) })
    renderClose()
    await reachConfirm()

    const dialog = await screen.findByRole('alertdialog', { name: '¿Cerrar la clase del jueves 26/11?' })
    expect(dialog).toHaveTextContent(
      'Se cancelan 3 reservas, se anula 1 clase suelta, se devuelve 1 recuperación y se cancelan 2 solicitudes.',
    )
    expect(dialog).toHaveTextContent('Una clase cerrada no se reabre.')
    expect(within(dialog).getByRole('button', { name: 'No, volver' })).toHaveFocus()
  })

  it('CU19_cancellingTheConfirmationChangesNothing', async () => {
    const fetchFn = stubClose({ [IMPACT]: () => jsonResponse(200, impactBody()) })
    renderClose()
    await reachConfirm()

    await userEvent.click(await screen.findByRole('button', { name: 'No, volver' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(requestsTo(fetchFn, CLOSE)).toHaveLength(0)
  })

  it('RF51_confirmingSendsTheTrimmedReasonAndShowsTheDoneStateWithTheDropIns', async () => {
    const fetchFn = stubClose({
      [IMPACT]: () => jsonResponse(200, impactBody()),
      [CLOSE]: () => jsonResponse(200, closedBody()),
    })
    renderClose()
    await reachImpact('  Feriado puente  ')
    await tapCerrarLaClase()

    await confirmClose()

    const heading = await screen.findByRole('heading', { level: 2, name: 'Listo: Clase cerrada' })
    expect(heading).toHaveFocus()
    expect(await requestsTo(fetchFn, CLOSE)[0]?.json()).toEqual({ reason: 'Feriado puente' })
    expect(screen.getByText(/Jueves 26 de noviembre, 18:00\./)).toHaveTextContent(
      'Los alumnos mensuales lo ven en su Calendario, con tu motivo.',
    )
    expect(
      within(screen.getByRole('region', { name: 'Avisales vos a estos alumnos' })).getByRole('link', {
        name: 'Llamar a Ana Gil, 11 5555-0101',
      }),
    ).toBeInTheDocument()
    // DI-232: nothing to press in the screen itself; the exit is the top bar.
    const content = within(screen.getByRole('main'))
    expect(content.queryByRole('button')).not.toBeInTheDocument()
    expect(content.queryByRole('link', { name: /Volver|Turnos/ })).not.toBeInTheDocument()
  })

  it('DI232_theDoneStateOnlyExitsThroughTheTopBar', async () => {
    stubClose({
      [IMPACT]: () => jsonResponse(200, impactBody()),
      [CLOSE]: () => jsonResponse(200, closedBody({ fixedBookings: 0, dropIns: [] })),
    })
    renderClose()
    await reachConfirm()
    await confirmClose()

    await screen.findByRole('heading', { name: 'Listo: Clase cerrada' })
    expect(screen.queryByText(/Los alumnos mensuales lo ven/)).not.toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Volver a Turnos' })).toHaveLength(1)
  })

  it('CU19_aDoubleTapOnConfirmSendsOneRequest', async () => {
    const fetchFn = stubClose({
      [IMPACT]: () => jsonResponse(200, impactBody()),
      [CLOSE]: () => jsonResponse(200, closedBody()),
    })
    renderClose()
    await reachConfirm()
    const confirm = await screen.findByRole('button', { name: 'Sí, cerrar la clase' })

    await userEvent.dblClick(confirm)

    await screen.findByRole('heading', { name: 'Listo: Clase cerrada' })
    expect(requestsTo(fetchFn, CLOSE)).toHaveLength(1)
  })
})

describe('CloseLessonScreen: errors (9e)', () => {
  async function closeWith(error: Response) {
    stubClose({
      [IMPACT]: () => jsonResponse(200, impactBody()),
      [CLOSE]: () => error,
    })
    renderClose()
    await reachConfirm()
    await confirmClose()
  }

  it.each([
    ['lesson_already_started', 'Esa clase ya empezó', 'Solo se pueden cerrar clases que no empezaron. Elegí otra fecha.'],
    ['lesson_already_closed', 'Esa clase ya está cerrada', 'Ya existe un cierre para el jueves 26 de noviembre.'],
    ['invalid_lesson_date', 'Esa fecha no se puede cerrar', 'Elegí otra fecha del calendario.'],
  ])('DI236_%s_goesBackToTheFirstStepAndClearsTheDay', async (code, title, detail) => {
    await closeWith(errorResponse(409, code, 'Mensaje.'))

    expect(await screen.findByText(title)).toBeInTheDocument()
    expect(screen.getByText(detail)).toBeInTheDocument()
    expect(screen.getByLabelText('Turno')).toHaveValue('4')
    expect(screen.getByRole('button', { name: 'Ver qué se afecta' })).toHaveAttribute('aria-disabled', 'true')
    expect(reasonField()).toHaveValue('Feriado')
  })

  it('DI236_aLessonClosedMeanwhileShowsCerradaAfterTheRefresh', async () => {
    let closed = false
    stubClose({
      [LESSONS]: () => jsonResponse(200, closed ? [thursday('2026-11-26', { closed: true })] : [thursday('2026-11-26')]),
      [IMPACT]: () => jsonResponse(200, impactBody()),
      [CLOSE]: () => {
        closed = true
        return errorResponse(409, 'lesson_already_closed', 'Ya está cerrada.')
      },
    })
    renderClose()
    await reachConfirm()
    await confirmClose()

    expect(await screen.findByText('Jueves 26 de noviembre, Cerrada')).toBeInTheDocument()
  })

  it.each([
    [409, 'status_conflict'],
    [404, 'not_found'],
  ])('DI236_%s_%s_clearsTheSlot', async (status, code) => {
    await closeWith(errorResponse(status, code, 'Mensaje.'))

    expect(await screen.findByText('Ese turno ya no está activo')).toBeInTheDocument()
    expect(screen.getByText('Elegí otro turno.')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByLabelText('Turno')).toHaveValue(''))
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/slots\/close-lesson$/)
  })

  it('DI236_aValidationErrorGoesToTheReasonField', async () => {
    await closeWith(errorResponse(400, 'validation_error', 'El motivo no puede estar vacío.'))

    expect(await screen.findByText('El motivo no puede estar vacío.')).toBeInTheDocument()
    await waitFor(() => expect(reasonField()).toHaveFocus())
  })

  it('CU19_aServerErrorStaysOnTheImpactWithTheActionErrorAndIsNotRetried', async () => {
    const fetchFn = stubClose({
      [IMPACT]: () => jsonResponse(200, impactBody()),
      [CLOSE]: () => errorResponse(500, 'internal', 'Falló.'),
    })
    renderClose()
    await reachConfirm()
    await confirmClose()

    expect(await screen.findByText('Algo falló en la API. Probá de nuevo en un rato.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cerrar la clase' })).toBeInTheDocument()
    expect(requestsTo(fetchFn, CLOSE)).toHaveLength(1)
  })

  it('CU19_aTimeoutSaysWeDoNotKnowIfItWasClosed', async () => {
    stubClose({
      [IMPACT]: () => jsonResponse(200, impactBody()),
      [CLOSE]: () => {
        throw new DOMException('timeout', 'TimeoutError')
      },
    })
    renderClose()
    await reachConfirm()
    await confirmClose()

    expect(
      await screen.findByText(
        'La API tardó demasiado. No sabemos si se cerró: probá de nuevo; si ya se cerró, te lo decimos.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Jueves 26 de noviembre · 18:00 a 20:00' })).toBeInTheDocument()
  })

  it('DI200_aTimeoutThenAlreadyClosedMeansItWentThroughAndShowsTheDoneState', async () => {
    let calls = 0
    stubClose({
      [IMPACT]: () => jsonResponse(200, impactBody()),
      [CLOSE]: () => {
        calls += 1
        if (calls === 1) throw new DOMException('timeout', 'TimeoutError')
        return errorResponse(409, 'lesson_already_closed', 'Ya está cerrada.')
      },
    })
    renderClose()
    await reachConfirm()
    await confirmClose()
    await screen.findByText(/No sabemos si se cerró/)

    await tapCerrarLaClase()
    await confirmClose()

    expect(await screen.findByRole('heading', { name: 'Listo: Clase cerrada' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Llamar a Ana Gil, 11 5555-0101' })).toBeInTheDocument()
  })
})

describe('CloseLessonScreen: back target and access', () => {
  it('DI232_theTopBarGoesBackToTurnos', async () => {
    stubClose()
    renderClose()

    expect(await screen.findByRole('link', { name: 'Volver a Turnos' })).toHaveAttribute('href', '/slots')
  })

  it('DI238_openedFromHoyTheTopBarGoesBackToHoyOnThatLesson', async () => {
    stubClose()
    renderClose('/slots/close-lesson?slot=3&date=2026-11-26', { from: 'today' })

    expect(await screen.findByRole('link', { name: 'Volver a Hoy' })).toHaveAttribute('href', '/today?slot=3')
  })

  it('DI238_anUnexpectedStateFallsBackToTurnos', async () => {
    stubClose()
    renderClose('/slots/close-lesson?slot=3', { from: '/students/3' })

    expect(await screen.findByRole('link', { name: 'Volver a Turnos' })).toBeInTheDocument()
  })

  it('DI238_tappingCerrarEstaClaseInHoyLandsOnTheScreenWithTheDayChosen', async () => {
    stubClose({
      'GET /api/v1/today': () =>
        jsonResponse(200, {
          date: '2026-11-26',
          lessons: [
            {
              slotId: 4,
              phase: 'UPCOMING',
              startTime: '18:00',
              endTime: '20:00',
              capacity: 8,
              occupancy: 0,
              expectedCount: 0,
              pendingAttendanceCount: 0,
              overbooked: false,
              closed: false,
              closureReason: null,
              bookings: [],
            },
          ],
          nextLesson: null,
        }),
      'GET /api/v1/pending-items': () => jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
    })
    renderClose('/today')

    await userEvent.click(await screen.findByRole('link', { name: 'Cerrar esta clase' }))

    expect(await screen.findByRole('heading', { level: 1, name: 'Cerrar una clase' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/slots/close-lesson?slot=4&date=2026-11-26')
    expect(await screen.findByRole('link', { name: 'Volver a Hoy' })).toHaveAttribute('href', '/today?slot=4')
    expect(await dayButton()).toHaveAttribute('aria-pressed', 'true')
  })

  it('DI234_anAssistantTeacherIsSentHome', async () => {
    stubTeacherHome()
    renderApp({ role: 'ASSISTANT_TEACHER', path: '/slots/close-lesson?slot=4' })

    expect(await screen.findByRole('heading', { name: 'Hoy' })).toBeInTheDocument()
  })

  it('DI234_aStudentIsSentHome', async () => {
    stubApi({
      'GET /api/v1/students/me/makeup-requests': () => jsonResponse(200, []),
      'GET /api/v1/students/me/withdrawal-requests': () => jsonResponse(200, { canRequest: false, items: [] }),
    })
    renderApp({ role: 'STUDENT', path: '/slots/close-lesson?slot=4' })

    expect(await screen.findByRole('heading', { name: 'Inicio', level: 1 })).toBeInTheDocument()
  })
})
