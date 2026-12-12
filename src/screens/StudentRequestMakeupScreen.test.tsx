import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { luciaProfile } from '../test/students'
import { jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'

const STUDENT = 'GET /api/v1/students/11'
const CANDIDATES = 'GET /api/v1/students/11/makeup-candidates'
const TARGETS = 'GET /api/v1/students/11/makeup-targets'
const SEND = 'POST /api/v1/students/11/makeup-requests'
const PENDING = 'GET /api/v1/pending-items'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T15:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
})

const routes = {
  [STUDENT]: () => jsonResponse(200, luciaProfile),
  [PENDING]: () =>
    jsonResponse(200, {
      total: 0,
      unrecordedBookings: { count: 0, items: [] },
      makeupRequests: { count: 0, items: [] },
    }),
  [CANDIDATES]: () =>
    jsonResponse(200, [
      {
        bookingId: 7,
        kind: 'ABSENCE',
        lessonDate: '2026-11-05',
        startTime: '18:00',
        entitlementMonth: '2026-11',
        entitlementStatus: 'AVAILABLE',
        requestableFrom: '2026-11-01',
        requestDeadline: '2027-01-29',
      },
    ]),
  [TARGETS]: () =>
    jsonResponse(200, {
      horizonEnd: '2027-01-19',
      lessons: [{ slotId: 3, lessonDate: '2026-11-24', startTime: '18:00', endTime: '20:00', freeSpots: 3 }],
    }),
  [SEND]: () =>
    jsonResponse(201, {
      id: 90,
      studentId: 11,
      status: 'PENDING',
      createdAt: '2026-11-20T15:00:00Z',
      original: { bookingId: 7, kind: 'ABSENCE', lessonDate: '2026-11-05' },
      target: { slotId: 3, lessonDate: '2026-11-24', startTime: '18:00' },
    }),
}

describe('StudentRequestMakeupScreen', () => {
  it('CU07_teacherSeesTheOnBehalfNotice', async () => {
    stubApi(routes)
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/makeup' })

    expect(
      await screen.findByText(/Actuás en nombre de Lucía Pérez\. La solicitud queda a su nombre/),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver a Lucía Pérez' })).toHaveAttribute('href', '/students/11')
    expect(await screen.findByText('Paso 2 de 3')).toBeInTheDocument()
  })

  it('CU07_teacherReturnsToTheFileWithTheNotice', async () => {
    const fetchFn = stubApi({ ...routes, 'GET /api/v1/today': () => jsonResponse(200, {}) })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/makeup' })

    await userEvent.click(await screen.findByRole('radio', { name: /Mar 24 de nov/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))
    expect(await screen.findByText(/Todavía no tiene lugar/)).toBeInTheDocument()
    await userEvent.click(screen.getByRole('button', { name: 'Enviar solicitud' }))

    expect(await screen.findByText(/Solicitud enviada para Lucía Pérez\. Quedó Pendiente/)).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/students/11')
    expect(await requestsTo(fetchFn, SEND)[0]?.json()).toEqual({
      originalBookingId: 7,
      targetSlotId: 3,
      targetDate: '2026-11-24',
    })
  })

  it('CU07_teacherSeesTheOpenRequestAsInactiveWithTheReason', async () => {
    stubApi({
      ...routes,
      [PENDING]: () =>
        jsonResponse(200, {
          total: 1,
          unrecordedBookings: { count: 0, items: [] },
          makeupRequests: { count: 1, items: [{ id: 5, student: { id: 11, name: 'Lucía Pérez' } }] },
        }),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/makeup?absence=7' })

    expect(await screen.findByText(/Ya tiene una solicitud pendiente: resolvela en Pendientes/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Continuar' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByRole('link', { name: 'Ir a Pendientes' })).toHaveAttribute('href', '/pending')
  })

  it('DI240_teacherSeesTheExceptionalNoteInHerVoice', async () => {
    stubApi({
      ...routes,
      [CANDIDATES]: () =>
        jsonResponse(200, [
          {
            bookingId: 9,
            kind: 'EXCEPTIONAL',
            lessonDate: '2026-10-15',
            startTime: '18:00',
            entitlementMonth: null,
            entitlementStatus: 'AVAILABLE',
            requestableFrom: '2026-10-16',
            requestDeadline: '2027-01-15',
          },
          {
            bookingId: 7,
            kind: 'ABSENCE',
            lessonDate: '2026-11-05',
            startTime: '18:00',
            entitlementMonth: '2026-11',
            entitlementStatus: 'AVAILABLE',
            requestableFrom: '2026-11-01',
            requestDeadline: '2027-01-29',
          },
        ]),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/makeup' })

    await userEvent.click(await screen.findByRole('radio', { name: /Jue 15 de oct/ }))
    await userEvent.click(await screen.findByRole('button', { name: 'Cambiar clase' }))
    expect(screen.getByText('Recuperación excepcional: no usa su recuperación de octubre.')).toBeInTheDocument()
  })

  it('DI240_teacherReviewShowsTheExceptionalKindAndNoteInHerVoice', async () => {
    stubApi({
      ...routes,
      [CANDIDATES]: () =>
        jsonResponse(200, [
          {
            bookingId: 9,
            kind: 'EXCEPTIONAL',
            lessonDate: '2026-10-15',
            startTime: '18:00',
            entitlementMonth: null,
            entitlementStatus: 'AVAILABLE',
            requestableFrom: '2026-10-16',
            requestDeadline: '2027-01-15',
          },
        ]),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/makeup' })

    await userEvent.click(await screen.findByRole('radio', { name: /Mar 24 de nov/ }))
    await userEvent.click(screen.getByRole('button', { name: 'Continuar' }))

    expect(await screen.findByText('Tipo')).toBeInTheDocument()
    expect(screen.getByText('Recuperación excepcional')).toBeInTheDocument()
    expect(screen.getByText('No usa su recuperación de octubre.')).toBeInTheDocument()
  })

  it('DI230_teacherSeesTheNewEmptyText', async () => {
    stubApi({ ...routes, [CANDIDATES]: () => jsonResponse(200, []) })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/makeup' })

    expect(await screen.findByText('No hay clases para recuperar.')).toBeInTheDocument()
  })
})
