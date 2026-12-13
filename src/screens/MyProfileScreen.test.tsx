import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { errorResponse, jsonResponse, renderApp, stubStudentHome } from '../test/utils'
import { myProfile } from './homeFixtures'

const PROFILE = 'GET /api/v1/students/me'

function renderProfile() {
  return renderApp({ role: 'STUDENT', path: '/home/profile' })
}

describe('MyProfileScreen (CU-21, DI-223)', () => {
  it('DI223_showsPersonalData', async () => {
    stubStudentHome({ [PROFILE]: () => jsonResponse(200, myProfile()) })
    renderProfile()

    expect(await screen.findByRole('heading', { name: 'Mi perfil', level: 1 })).toBeInTheDocument()
    expect(await screen.findByText('ana@example.com')).toBeInTheDocument()
    expect(screen.getByText('Mensual')).toBeInTheDocument()
    expect(screen.getByText('Jueves 18:00 a 20:00')).toBeInTheDocument()
    expect(screen.getByText('Si tenés que cambiar algún dato, avisale al taller.')).toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Volver a Inicio' })).toHaveAttribute('href', '/home')
  })

  it('DI51_phoneIsATelLink', async () => {
    stubStudentHome({ [PROFILE]: () => jsonResponse(200, myProfile()) })
    renderProfile()

    const phone = await screen.findByRole('link', { name: /Llamar a Ana Prueba/ })
    expect(phone).toHaveAttribute('href', expect.stringMatching(/^tel:/))
    expect(phone).toHaveTextContent('11 5555-0101')
  })

  it('DI223_withoutFixedSlotSaysSo', async () => {
    stubStudentHome({
      [PROFILE]: () => jsonResponse(200, myProfile({ enrollmentType: 'DROP_IN', fixedSlot: null })),
    })
    renderProfile()

    expect(await screen.findByText('Sin turno fijo.')).toBeInTheDocument()
    expect(screen.getByText('Clase suelta')).toBeInTheDocument()
  })

  it('RF55_offersNoEdit', async () => {
    stubStudentHome({ [PROFILE]: () => jsonResponse(200, myProfile()) })
    renderProfile()

    await screen.findByText('ana@example.com')
    expect(screen.queryByRole('button', { name: /Editar|Guardar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Editar|Guardar/ })).not.toBeInTheDocument()
  })

  it('CU21_profileLoadingShowsText', async () => {
    stubStudentHome({ [PROFILE]: () => new Promise<Response>(() => {}) })
    renderProfile()

    expect(await screen.findByText('Cargando tu perfil…')).toBeInTheDocument()
    expect(screen.queryByText('Nombre')).not.toBeInTheDocument()
  })

  it('CU21_profileErrorOffersRetry', async () => {
    const user = userEvent.setup()
    let fail = true
    stubStudentHome({
      [PROFILE]: () => (fail ? errorResponse(500, 'internal_error', 'x') : jsonResponse(200, myProfile())),
    })
    renderProfile()

    expect(await screen.findByText('No pudimos cargar tu perfil')).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('ana@example.com')).toBeInTheDocument()
  })

  it('DI246_miPerfilOffersSolicitarBaja', async () => {
    stubStudentHome({ [PROFILE]: () => jsonResponse(200, myProfile()) })
    renderProfile()

    const baja = within(await screen.findByRole('region', { name: 'Baja del taller' }))
    expect(await baja.findByRole('link', { name: 'Solicitar baja' })).toHaveAttribute('href', '/home/withdrawal')
  })
})
