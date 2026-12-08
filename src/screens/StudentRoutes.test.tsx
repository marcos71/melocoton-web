import { screen } from '@testing-library/react'
import { expectNoScreenCalls, jsonResponse, renderApp, stubApi } from '../test/utils'
import { lucasProfile, luciaProfile } from '../test/students'

describe('student routes', () => {
  it('RF02_theAlumnosTabOpensTheListNotThePlaceholder', async () => {
    stubApi({
      'GET /api/v1/students': () => jsonResponse(200, []),
      'GET /api/v1/slots': () => jsonResponse(200, []),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students' })

    expect(await screen.findByRole('heading', { name: 'Alumnos' })).toBeInTheDocument()
    expect(screen.queryByText(/Próximamente/)).not.toBeInTheDocument()
  })

  it.each(['/students/new', '/students/11', '/students/11/edit', '/students/11/fixed-slot'])(
    'RF02_theLeadTeacherOpens_%s',
    async (path) => {
      stubApi({
        'GET /api/v1/students/11': () => jsonResponse(200, luciaProfile),
        'GET /api/v1/slots': () => jsonResponse(200, []),
      })
      renderApp({ role: 'LEAD_TEACHER', path })

      await screen.findByRole('heading', { level: 1 })
      expect(screen.getByTestId('location')).toHaveTextContent(path)
    },
  )

  it.each([
    ['ASSISTANT_TEACHER', '/students/11', '/today', 'Hoy'],
    ['ASSISTANT_TEACHER', '/students/new', '/today', 'Hoy'],
    ['ASSISTANT_TEACHER', '/students/13/drop-in/new', '/today', 'Hoy'],
    ['STUDENT', '/students/11/fixed-slot', '/home', 'Inicio'],
  ] as const)('RF02_%sCannotOpen_%s', async (role, path, home, title) => {
    const fetchFn = stubApi({
      'GET /api/v1/today': () => jsonResponse(200, { date: '2026-11-05', lessons: [] }),
      'GET /api/v1/students/me/makeup-requests': () => jsonResponse(200, []),
        'GET /api/v1/students/me/withdrawal-requests': () => jsonResponse(200, { canRequest: false, items: [] }),
    })
    renderApp({ role, path })

    expect(await screen.findByRole('heading', { name: title })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(home)
    // Only the home screen the redirect lands on may read; the forbidden screen asked for nothing.
    expectNoScreenCalls(fetchFn, ['GET /api/v1/today', 'GET /api/v1/students/me/makeup-requests', 'GET /api/v1/students/me/withdrawal-requests'])
  })

  it('DI56_theLeadTeacherOpensTheDropInScreen', async () => {
    stubApi({
      'GET /api/v1/students/13': () => jsonResponse(200, lucasProfile),
      'GET /api/v1/slots': () => jsonResponse(200, []),
      'GET /api/v1/lessons': () => jsonResponse(200, []),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/13/drop-in/new' })

    expect(await screen.findByRole('heading', { name: 'Anotar clase suelta' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/students/13/drop-in/new')
  })
})
