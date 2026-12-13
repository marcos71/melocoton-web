import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { calendarBooking, candidate, cancelled, entitlements, scheduledMakeup } from '../test/calendarFixtures'
import { luciaProfile } from '../test/students'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'

const STUDENT = 'GET /api/v1/students/11'
const CALENDAR = 'GET /api/v1/students/11/calendar'
const CANDIDATES = 'GET /api/v1/students/11/makeup-candidates'
const ENTITLEMENTS = 'GET /api/v1/students/11/makeup-entitlements'
const PENDING = 'GET /api/v1/pending-items'
const CANCEL = 'POST /api/v1/bookings/20/cancel'

const noPending = { total: 0, makeupRequests: { count: 0, items: [] }, unrecordedBookings: { count: 0, items: [] } }

function pendingRequestOf(studentId: number) {
  const items = [
    {
      id: 7,
      createdAt: '2026-11-01T12:00:00Z',
      original: { bookingId: 5, kind: 'ABSENCE', lessonDate: '2026-10-29' },
      target: { slotId: 3, lessonDate: '2026-11-10', startTime: '18:00', endTime: '20:00' },
      paymentStanding: 'UP_TO_DATE',
      student: { id: studentId, name: 'Lucía Pérez' },
    },
  ]
  return { total: 1, makeupRequests: { count: 1, items }, unrecordedBookings: { count: 0, items: [] } }
}

function stubStudentCalendar(routes: Parameters<typeof stubApi>[0] = {}) {
  return stubApi({
    [STUDENT]: () => jsonResponse(200, luciaProfile),
    [CALENDAR]: () => jsonResponse(200, { bookings: [calendarBooking(1), scheduledMakeup] }),
    [CANDIDATES]: () => jsonResponse(200, []),
    [ENTITLEMENTS]: () => jsonResponse(200, entitlements),
    [PENDING]: () => jsonResponse(200, noPending),
    ...routes,
  })
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-05T15:00:00Z'))
})
afterEach(() => vi.useRealTimers())

function renderTeacher(path = '/students/11/calendar') {
  return renderApp({ role: 'LEAD_TEACHER', path })
}

describe('StudentCalendarScreen', () => {
  it('RF12_teacherReadsTheStudentsCalendarInTheThirdPerson', async () => {
    stubStudentCalendar()
    renderTeacher()

    expect(await screen.findByRole('heading', { name: 'Calendario de Lucía Pérez', level: 1 })).toBeInTheDocument()
    expect(await screen.findByText('Mar 3 · 18:00 a 20:00')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver a Lucía Pérez' })).toHaveAttribute('href', '/students/11')
  })

  it('DI48_teacherRequestLinksToTheStudentsFlow', async () => {
    stubStudentCalendar({ [CANDIDATES]: () => jsonResponse(200, [candidate(5)]) })
    renderTeacher('/students/11/calendar?view=recuperar')

    expect(await screen.findByRole('link', { name: 'Pedir recuperación' })).toHaveAttribute(
      'href',
      '/students/11/makeup?absence=5',
    )
    expect(screen.getByText('Se puede pedir hasta el 29/01/2027')).toBeInTheDocument()
  })

  it('DI48_requestIsInactiveWithTheMonthOwedInTheThirdPerson', async () => {
    stubStudentCalendar({
      [STUDENT]: () => jsonResponse(200, { ...luciaProfile, paymentStanding: 'IN_ARREARS', owedMonths: ['2026-10'] }),
      [CANDIDATES]: () => jsonResponse(200, [candidate(5)]),
    })
    renderTeacher('/students/11/calendar?view=recuperar')

    expect(await screen.findByText('Adeuda octubre 2026.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pedir recuperación' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('DI48_requestIsInactiveWithAPendingRequestOfThatStudent', async () => {
    stubStudentCalendar({
      [CANDIDATES]: () => jsonResponse(200, [candidate(5)]),
      [PENDING]: () => jsonResponse(200, pendingRequestOf(11)),
    })
    renderTeacher('/students/11/calendar?view=recuperar')

    expect(await screen.findByText('Ya tiene una solicitud pendiente: resolvela en Pendientes.')).toBeInTheDocument()
  })

  it('DI48_aPendingRequestOfAnotherStudentDoesNotBlock', async () => {
    stubStudentCalendar({
      [CANDIDATES]: () => jsonResponse(200, [candidate(5)]),
      [PENDING]: () => jsonResponse(200, pendingRequestOf(12)),
    })
    renderTeacher('/students/11/calendar?view=recuperar')

    expect(await screen.findByRole('link', { name: 'Pedir recuperación' })).toBeInTheDocument()
  })

  it('CU07_inactiveStudentRequestIsInactiveWithTheReason', async () => {
    stubStudentCalendar({
      [STUDENT]: () => jsonResponse(200, { ...luciaProfile, active: false, paymentStanding: null }),
      [CANDIDATES]: () => jsonResponse(200, [candidate(5)]),
    })
    renderTeacher('/students/11/calendar?view=recuperar')

    expect(await screen.findByText('Está inactivo: ves su historial de clases.')).toBeInTheDocument()
    expect(
      screen.getAllByText(
        'Está inactivo: no se le piden recuperaciones. Sus ausencias se conservan y su plazo sigue corriendo.',
      ),
    ).toHaveLength(1)
    expect(await screen.findByText(/Se puede pedir hasta el/)).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Pedir recuperación' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Pedir recuperación' })).not.toBeInTheDocument()
  })

  it('CU07_anActiveStudentHasNoHistoryNoticeAndKeepsTheRequestLink', async () => {
    stubStudentCalendar({
      [CANDIDATES]: () => jsonResponse(200, [candidate(5)]),
    })
    renderTeacher('/students/11/calendar?view=recuperar')

    expect(await screen.findByRole('link', { name: 'Pedir recuperación' })).toBeInTheDocument()
    expect(screen.queryByText('Está inactivo: ves su historial de clases.')).not.toBeInTheDocument()
  })

  it('DI247_teacherSeesTheControlInTheThirdPerson', async () => {
    stubStudentCalendar({ [CANDIDATES]: () => jsonResponse(200, [candidate(5)]) })
    renderTeacher()

    expect(await screen.findByRole('tab', { name: 'Clases' })).toHaveAttribute('aria-selected', 'true')
    await userEvent.click(await screen.findByRole('tab', { name: 'Recuperar (1)' }))
    expect(await screen.findByRole('heading', { name: 'Clases a recuperar' })).toBeInTheDocument()
  })

  it('DI247_teacherRecuperarWithNothingLeftSaysSoInTheThirdPerson', async () => {
    stubStudentCalendar({ [ENTITLEMENTS]: () => jsonResponse(200, []) })
    renderTeacher('/students/11/calendar?view=recuperar')

    expect(await screen.findByText('No tiene clases para recuperar.')).toBeInTheDocument()
  })

  it('RF18_teacherCancelsThroughBookingsCancel', async () => {
    const bodies: unknown[] = []
    const fetchFn = stubStudentCalendar({
      [CANCEL]: async (request) => {
        bodies.push(await request.json())
        return jsonResponse(200, cancelled(true))
      },
    })
    renderTeacher()

    await userEvent.click(await screen.findByRole('button', { name: 'Cancelar recuperación' }))
    const dialog = await screen.findByRole('alertdialog')
    expect(
      within(dialog).getByText('Faltan más de 24 horas: se le devuelve la recuperación de octubre.'),
    ).toBeInTheDocument()
    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar recuperación' }))

    expect(
      await screen.findByText('Recuperación cancelada. Se le devolvió la recuperación de octubre.'),
    ).toBeInTheDocument()
    expect(bodies).toEqual([{ acceptLateCancellation: false }])
    expect(requestsTo(fetchFn, CANCEL)).toHaveLength(1)
  })

  it('RF12_aMissingStudentShowsNotFound', async () => {
    stubApi({
      [STUDENT]: () => errorResponse(404, 'not_found', 'No existe.'),
      [PENDING]: () => jsonResponse(200, noPending),
    })
    renderTeacher()

    expect(await screen.findByText('No encontramos a este alumno.')).toBeInTheDocument()
  })

  it('RF12_loadingShowsTextFirst', async () => {
    stubApi({ [STUDENT]: () => new Promise<Response>(() => {}), [PENDING]: () => jsonResponse(200, noPending) })
    renderTeacher()

    expect(await screen.findByText('Cargando alumno…')).toBeInTheDocument()
  })

  it('DI215_teacherReadsTheClosedLessonInTheThirdPerson', async () => {
    stubStudentCalendar({
      [CALENDAR]: () =>
        jsonResponse(200, {
          bookings: [
            calendarBooking(2, {
              status: 'CANCELLED',
              cancellationReason: 'WORKSHOP_CLOSURE',
              closureReason: 'Feriado puente',
              requestDeadline: '2027-01-15',
            }),
          ],
        }),
    })
    renderTeacher()

    expect(await screen.findByText('Lo que indicó la docente: Feriado puente')).toBeInTheDocument()
    expect(screen.getByText('Recuperación excepcional: se puede pedir hasta el 15/01/2027')).toBeInTheDocument()
  })

  it('DI241_teacherSeesTheExceptionalCardInTheThirdPerson', async () => {
    stubStudentCalendar({
      [CANDIDATES]: () =>
        jsonResponse(200, [
          candidate(9, { kind: 'EXCEPTIONAL', lessonDate: '2026-10-15', entitlementMonth: null }),
        ]),
    })
    renderTeacher('/students/11/calendar?view=recuperar')

    expect(await screen.findByRole('heading', { name: 'Clases a recuperar' })).toBeInTheDocument()
    expect(await screen.findByText('No usa su recuperación de octubre.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pedir recuperación' })).toHaveAttribute(
      'href',
      '/students/11/makeup?absence=9',
    )
  })
})
