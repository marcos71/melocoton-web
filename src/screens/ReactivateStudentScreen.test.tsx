import { act, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { brunoProfile, luciaProfile } from '../test/students'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'

const PROFILE = 'GET /api/v1/students/14'
const REACTIVATE = 'POST /api/v1/students/14/reactivate'

afterEach(() => onlineManager.setOnline(true))

const active = { ...brunoProfile, active: true }

function renderReactivate() {
  return renderApp({ role: 'LEAD_TEACHER', path: '/students/14/reactivate' })
}

describe('ReactivateStudentScreen', () => {
  it('RF46_reactivateSendsThePreselectedOrChosenType', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi({
      [PROFILE]: () => jsonResponse(200, brunoProfile),
      [REACTIVATE]: () => jsonResponse(200, active),
    })
    renderReactivate()

    expect(await screen.findByRole('heading', { name: 'Reactivar a Bruno Ríos', level: 1 })).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Mensual/ })).toBeChecked()
    await user.click(screen.getByRole('radio', { name: /Clase suelta/ }))
    await user.click(screen.getByRole('button', { name: 'Reactivar' }))

    expect(await requestsTo(fetchFn, REACTIVATE)[0]?.json()).toEqual({ enrollmentType: 'DROP_IN' })
    expect(await screen.findByText('Bruno Ríos está activo de nuevo.')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/students/14')
  })

  it('DI188_hasNoCancelLink', async () => {
    stubApi({ [PROFILE]: () => jsonResponse(200, brunoProfile) })
    renderReactivate()

    await screen.findByRole('button', { name: 'Reactivar' })
    expect(screen.queryByRole('link', { name: 'Cancelar' })).not.toBeInTheDocument()
  })

  it('RF46_monthlyNoticeAsksForAFixedSlot', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi({
      [PROFILE]: () => jsonResponse(200, brunoProfile),
      [REACTIVATE]: () => jsonResponse(200, active),
    })
    renderReactivate()

    await user.click(await screen.findByRole('button', { name: 'Reactivar' }))

    expect(await requestsTo(fetchFn, REACTIVATE)[0]?.json()).toEqual({ enrollmentType: 'MONTHLY' })
    expect(await screen.findByText('Bruno Ríos está activo de nuevo. Asignale un turno fijo.')).toBeInTheDocument()
  })

  it('DI110_debtWarnsButDoesNotBlock', async () => {
    stubApi({
      [PROFILE]: () =>
        jsonResponse(200, { ...brunoProfile, paymentStanding: 'IN_ARREARS', owedMonths: ['2026-09', '2026-10'] }),
      [REACTIVATE]: () => jsonResponse(200, active),
    })
    renderReactivate()

    expect(
      await screen.findByText(
        'Adeuda septiembre 2026 y octubre 2026 de cuando era mensual. Se puede reactivar, pero hasta registrar ese pago no se le asigna turno fijo ni se le anotan clases sueltas.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reactivar' })).not.toHaveAttribute('aria-disabled')
  })

  it('RF46_noDebtNoWarning', async () => {
    stubApi({ [PROFILE]: () => jsonResponse(200, brunoProfile) })
    renderReactivate()

    await screen.findByRole('button', { name: 'Reactivar' })
    expect(screen.queryByText(/de cuando era mensual/)).not.toBeInTheDocument()
  })

  it('RF46_alreadyActiveShowsTheReason', async () => {
    stubApi({ [PROFILE]: () => jsonResponse(200, active) })
    renderReactivate()

    expect(await screen.findByText('El alumno ya está activo.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver a la ficha' })).toHaveAttribute('href', '/students/14')
    expect(screen.queryByRole('button', { name: 'Reactivar' })).not.toBeInTheDocument()
  })

  it('RF46_aConflictShowsTheApiMessage', async () => {
    const user = userEvent.setup()
    stubApi({
      [PROFILE]: () => jsonResponse(200, brunoProfile),
      [REACTIVATE]: () => errorResponse(409, 'status_conflict', 'El alumno ya está activo.'),
    })
    renderReactivate()

    await user.click(await screen.findByRole('button', { name: 'Reactivar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Error: El alumno ya está activo.')
  })

  it('RF46_offlineDisablesTheAction', async () => {
    stubApi({ [PROFILE]: () => jsonResponse(200, brunoProfile) })
    renderReactivate()
    await screen.findByRole('button', { name: 'Reactivar' })

    act(() => onlineManager.setOnline(false))

    const button = await screen.findByRole('button', { name: 'Reactivar' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('Sin conexión: hace falta internet para reactivar.')
  })

  it('RF46_aDropInStudentComesPreselectedAsDropIn', async () => {
    stubApi({ 'GET /api/v1/students/13': () => jsonResponse(200, { ...luciaProfile, id: 13, active: false, enrollmentType: 'DROP_IN' }) })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/13/reactivate' })

    expect(await screen.findByRole('radio', { name: /Clase suelta/ })).toBeChecked()
  })
})
