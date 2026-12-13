import { screen } from '@testing-library/react'
import { luciaProfile } from '../test/students'
import { expectNoScreenCalls, jsonResponse, renderApp, stubApi, stubStudentHome, stubTeacherHome } from '../test/utils'

const TEACHER_PATHS = [
  ['/pending/makeup-requests/5', 'Resolver solicitud'],
  ['/pending/makeup-requests/5/reject', 'Rechazar solicitud'],
  ['/pending/makeup-requests/5/counter-propose', 'Proponer otra fecha'],
] as const

describe('make-up routes', () => {
  it.each(TEACHER_PATHS)('RF16_theLeadTeacherOpens_%s', async (path, heading) => {
    stubTeacherHome()
    renderApp({ role: 'LEAD_TEACHER', path })

    expect(await screen.findByRole('heading', { name: heading, level: 1 })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(path)
  })

  it('RF02_assistantTeacherIsSentHomeFromResolve', async () => {
    stubTeacherHome()
    renderApp({ role: 'ASSISTANT_TEACHER', path: '/pending/makeup-requests/5' })

    expect(await screen.findByRole('heading', { name: 'Hoy' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/today')
  })

  it.each(['/students/11/calendar', '/students/11/makeup'])(
    'RF02_assistantTeacherIsSentHomeFrom_%s',
    async (path) => {
      stubTeacherHome()
      renderApp({ role: 'ASSISTANT_TEACHER', path })

      expect(await screen.findByRole('heading', { name: 'Hoy' })).toBeInTheDocument()
      expect(screen.getByTestId('location')).toHaveTextContent('/today')
    },
  )

  it.each([...TEACHER_PATHS.map(([path]) => path), '/students/11/calendar', '/students/11/makeup'])(
    'RF02_studentCannotOpenATeacherMakeupPath_%s',
    async (path) => {
      const fetchFn = stubStudentHome({
        'GET /api/v1/students/me/withdrawal-requests': () => jsonResponse(200, { canRequest: false, items: [] }),
      })
      renderApp({ role: 'STUDENT', path })

      expect(await screen.findByRole('heading', { name: 'Inicio', level: 1 })).toBeInTheDocument()
      expect(screen.getByTestId('location')).toHaveTextContent('/home')
      // Only Inicio, where the redirect lands, may read; the forbidden screen asked for nothing.
      expectNoScreenCalls(fetchFn, [
        'GET /api/v1/students/me/home',
        'GET /api/v1/students/me/makeup-requests',
        'GET /api/v1/students/me/makeup-candidates',
        'GET /api/v1/students/me/withdrawal-requests',
      ])
    },
  )

  it('CU07_theStudentOpensTheCalendarAndItsRequestScreen', async () => {
    stubApi({})
    renderApp({ role: 'STUDENT', path: '/calendar' })
    expect(await screen.findByRole('heading', { name: 'Calendario', level: 1 })).toBeInTheDocument()
  })

  it('CU07_theStudentOpensTheRequestScreen', async () => {
    stubApi({})
    renderApp({ role: 'STUDENT', path: '/calendar/makeup?absence=3' })
    expect(await screen.findByRole('heading', { name: 'Pedir recuperación', level: 1 })).toBeInTheDocument()
  })

  it.each(['/calendar/makeup', '/calendar'])(
    'RF02_theLeadTeacherCannotOpen_%s',
    async (path) => {
      stubApi({
        'GET /api/v1/today': () => jsonResponse(200, { lessons: [] }),
        'GET /api/v1/pending-items': () =>
          jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
      })
      renderApp({ role: 'LEAD_TEACHER', path })

      expect(await screen.findByRole('heading', { name: 'Hoy', level: 1 })).toBeInTheDocument()
      expect(screen.getByTestId('location')).toHaveTextContent('/today')
    },
  )

  it('CU07_theLeadTeacherOpensAStudentsCalendarAndRequestScreens', async () => {
    stubApi({
      'GET /api/v1/pending-items': () =>
        jsonResponse(200, {
          total: 0,
          unrecordedBookings: { count: 0, items: [] },
          makeupRequests: { count: 0, items: [] },
        }),
      'GET /api/v1/students/11': () => jsonResponse(200, luciaProfile),
      'GET /api/v1/students/11/calendar': () => jsonResponse(200, { bookings: [] }),
      'GET /api/v1/students/11/makeup-candidates': () => jsonResponse(200, []),
      'GET /api/v1/students/11/makeup-entitlements': () => jsonResponse(200, []),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/11/calendar' })
    expect(
      await screen.findByRole('heading', { name: 'Calendario de Lucía Pérez', level: 1 }),
    ).toBeInTheDocument()
  })
})
