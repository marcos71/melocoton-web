import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import {
  jsonResponse,
  renderApp,
  stubApi,
  stubStudentHome,
  stubTeacherHome,
  TEST_USER_NAME,
} from '../test/utils'
import { myProfile } from '../screens/homeFixtures'

async function openMenu() {
  await userEvent.click(await screen.findByRole('button', { name: TEST_USER_NAME }))
}

describe('AccountMenu', () => {
  beforeEach(() => {
    stubTeacherHome()
  })

  it('RF02_showsTheNameAndTheRoleLabelAsText', async () => {
    renderApp({ role: 'ASSISTANT_TEACHER' })

    await openMenu()

    expect(screen.getByRole('button', { name: TEST_USER_NAME })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
    expect(screen.getByText('Docente secundario')).toBeVisible()
    expect(screen.getByRole('link', { name: 'Estado de la conexión' })).toHaveAttribute(
      'href',
      '/health',
    )
  })

  it('RF02_showsSettingsToTheLeadTeacher', async () => {
    renderApp({ role: 'LEAD_TEACHER' })
    await openMenu()
    expect(screen.getByRole('link', { name: 'Ajustes' })).toHaveAttribute('href', '/admin')
  })

  it.each(['STUDENT', 'ASSISTANT_TEACHER'] as const)(
    'RF02_doesNotShowSettingsTo%s',
    async (role) => {
      renderApp({ role })
      await openMenu()
      expect(screen.queryByRole('link', { name: 'Ajustes' })).not.toBeInTheDocument()
    },
  )

  it('closesWithEscapeAndReturnsTheFocusToTheButton', async () => {
    renderApp({ role: 'STUDENT' })
    await openMenu()

    await userEvent.keyboard('{Escape}')

    const button = screen.getByRole('button', { name: TEST_USER_NAME })
    expect(button).toHaveAttribute('aria-expanded', 'false')
    expect(button).toHaveFocus()
    expect(screen.queryByRole('button', { name: 'Cerrar sesión' })).not.toBeInTheDocument()
  })

  it('closesWhenClickingOutside', async () => {
    renderApp({ role: 'STUDENT' })
    await openMenu()

    await userEvent.click(screen.getByRole('main'))

    expect(screen.getByRole('button', { name: TEST_USER_NAME })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('closesAfterChoosingAnItem', async () => {
    renderApp({ role: 'LEAD_TEACHER' })
    await openMenu()

    await userEvent.click(screen.getByRole('link', { name: 'Ajustes' }))

    expect(screen.getByRole('heading', { name: 'Ajustes' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: TEST_USER_NAME })).toHaveAttribute(
      'aria-expanded',
      'false',
    )
  })

  it('DI94_showsThePendingCountToTheTeachers', async () => {
    stubApi({
      'GET /api/v1/pending-items': () =>
        jsonResponse(200, { total: 2, unrecordedBookings: { count: 2, items: [] } }),
    })
    renderApp({ role: 'ASSISTANT_TEACHER' })
    await openMenu()

    expect(await screen.findByRole('link', { name: 'Pendientes (2)' })).toHaveAttribute('href', '/pending')
  })

  it('DI94_theItemHasNoNumberWhileLoading', async () => {
    stubApi({ 'GET /api/v1/pending-items': () => new Promise<Response>(() => {}) })
    renderApp({ role: 'LEAD_TEACHER' })
    await openMenu()

    expect(screen.getByRole('link', { name: 'Pendientes' })).toBeInTheDocument()
  })

  it('DI94_aStudentHasNoPendingItemAndNeverAsks', async () => {
    const fetchFn = stubStudentHome()
    renderApp({ role: 'STUDENT' })
    await openMenu()

    expect(screen.queryByRole('link', { name: /Pendientes/ })).not.toBeInTheDocument()
    expect(fetchFn.mock.calls.map(([request]) => new URL((request as Request).url).pathname)).not.toContain(
      '/api/v1/pending-items',
    )
  })

  it('DI231_studentOpensMyProfileFromTheMenu', async () => {
    stubStudentHome({ 'GET /api/v1/students/me': () => jsonResponse(200, myProfile()) })
    renderApp({ role: 'STUDENT' })
    await openMenu()

    await userEvent.click(screen.getByRole('link', { name: 'Mi perfil' }))

    expect(await screen.findByRole('heading', { name: 'Mi perfil', level: 1 })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/home/profile')
    expect(screen.getByRole('button', { name: TEST_USER_NAME })).toHaveAttribute('aria-expanded', 'false')
  })

  it.each(['LEAD_TEACHER', 'ASSISTANT_TEACHER'] as const)('DI231_%sHasNoMyProfile', async (role) => {
    renderApp({ role })
    await openMenu()

    expect(screen.queryByRole('link', { name: 'Mi perfil' })).not.toBeInTheDocument()
  })
})
