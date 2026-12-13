import { act, screen, within } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import { jsonResponse, renderApp, stubApi } from '../test/utils'

const LIST = 'GET /api/v1/students/me/withdrawal-requests'

afterEach(() => onlineManager.setOnline(true))

function renderRequest() {
  stubApi({
    [LIST]: () => jsonResponse(200, { canRequest: true, items: [] }),
    'GET /api/v1/students/me/makeup-requests': () => jsonResponse(200, []),
  })
  return renderApp({ role: 'STUDENT', path: '/home/withdrawal' })
}

// Submitting and the already-requested conflict are covered in MyWithdrawal.test.tsx.
describe('RequestWithdrawalScreen', () => {
  it('RF20_explainsWhatHappensInTwoCards', async () => {
    renderRequest()

    expect(await screen.findByText('Le pedís a la docente que te dé de baja del taller.')).toBeInTheDocument()
    const pending = within(screen.getByRole('region', { name: 'Mientras esté pendiente' }))
    expect(pending.getAllByRole('listitem').map((item) => item.textContent)).toEqual([
      'Seguís viniendo a tu turno fijo como siempre.',
      'Podés cancelarla desde Mi perfil.',
    ])
    const applied = within(screen.getByRole('region', { name: 'Cuando la docente la aplique' }))
    expect(applied.getAllByRole('listitem')).toHaveLength(5)
  })

  it('DI187_theAppliedCardStartsWithTheLineOfThePaidMonth', async () => {
    renderRequest()

    const applied = within(await screen.findByRole('region', { name: 'Cuando la docente la aplique' }))
    const [first, second] = applied.getAllByRole('listitem')
    expect(first).toHaveTextContent(
      'Si ya pagaste el mes, la baja se aplica el 1° del mes siguiente y seguís viniendo hasta fin de mes. Si no, se aplica en el momento.',
    )
    expect(second).toHaveTextContent('Se libera tu turno fijo')
  })

  it('DI187_aScheduledWithdrawalShowsTheBajaDelTallerHeadingTheMessageAndNoForm', async () => {
    stubApi({
      [LIST]: () =>
        jsonResponse(200, { canRequest: false, items: [], withdrawalEffectiveDate: '2026-12-01' }),
      'GET /api/v1/students/me/makeup-requests': () => jsonResponse(200, []),
    })
    renderApp({ role: 'STUDENT', path: '/home/withdrawal' })

    expect(
      await screen.findByText(
        'Tu baja se aplica el 1 de dic de 2026. Hasta el 30 de nov de 2026 seguís viniendo a tus clases.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Solicitar baja' })).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(screen.queryByText(/Solo un alumno mensual/)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Baja del taller' })).toBeInTheDocument()
    expect(screen.queryByRole('heading', { level: 1, name: 'Solicitar baja' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('main')).queryByRole('link', { name: 'Volver a Mi perfil' })).not.toBeInTheDocument()
  })

  it('DI188_hasNoCancelLink', async () => {
    renderRequest()

    await screen.findByRole('button', { name: 'Solicitar baja' })
    expect(screen.queryByRole('link', { name: 'Cancelar' })).not.toBeInTheDocument()
  })

  it('RF20_offlineShowsTheDisabledButtonWithItsReason', async () => {
    renderRequest()
    await screen.findByRole('region', { name: 'Mientras esté pendiente' })

    act(() => onlineManager.setOnline(false))

    const button = await screen.findByRole('button', { name: 'Solicitar baja' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('Sin conexión: hace falta internet para solicitar la baja.')
  })
})
