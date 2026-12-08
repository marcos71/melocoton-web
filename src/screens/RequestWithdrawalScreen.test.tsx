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
      'Podés cancelarla desde Inicio.',
    ])
    const applied = within(screen.getByRole('region', { name: 'Cuando la docente la aplique' }))
    expect(applied.getAllByRole('listitem')).toHaveLength(4)
  })

  it('RF20_hasNoPaidMonthLine', async () => {
    renderRequest()

    await screen.findByRole('region', { name: 'Mientras esté pendiente' })
    expect(screen.queryByText(/Si ya pagaste el mes/)).not.toBeInTheDocument()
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
