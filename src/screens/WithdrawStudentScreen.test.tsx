import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { brunoProfile, luciaProfile } from '../test/students'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'
import { busyImpact, noCancelled, scheduledImpact, withdrawalImpact } from './withdrawalFixtures'

const PROFILE = 'GET /api/v1/students/11'
const IMPACT = 'GET /api/v1/students/11/withdrawal-impact'
const WITHDRAW = 'POST /api/v1/students/11/withdraw'

afterEach(() => onlineManager.setOnline(true))

function renderWithdraw() {
  return renderApp({ role: 'LEAD_TEACHER', path: '/students/11/withdraw' })
}

const inactiveLucia = { ...luciaProfile, active: false }

function baseRoutes(impact: unknown = busyImpact()) {
  return {
    [PROFILE]: () => jsonResponse(200, luciaProfile),
    [IMPACT]: () => jsonResponse(200, impact),
  }
}

describe('WithdrawStudentScreen', () => {
  it('RF21_directWithdrawalSendsReasonConfirmsAndReturnsToTheFicha', async () => {
    const user = userEvent.setup()
    let withdrawn = false
    const fetchFn = stubApi({
      [PROFILE]: () => jsonResponse(200, withdrawn ? inactiveLucia : luciaProfile),
      [IMPACT]: () => jsonResponse(200, busyImpact()),
      [WITHDRAW]: () => {
        withdrawn = true
        return jsonResponse(200, {
          student: inactiveLucia,
          cancelled: { ...noCancelled, fixedBookings: 2, makeupBookings: 1, makeupRequests: 1 },
        })
      },
    })
    renderWithdraw()

    expect(await screen.findByRole('heading', { name: 'Dar de baja a Lucía Pérez', level: 1 })).toBeInTheDocument()
    await screen.findByRole('heading', { name: 'Qué se cancela' })
    await user.type(screen.getByLabelText('Motivo (opcional)'), '  Se muda  ')
    await user.click(screen.getByRole('button', { name: 'Dar de baja' }))

    const dialog = screen.getByRole('alertdialog', { name: '¿Dar de baja a Lucía Pérez?' })
    expect(dialog).toHaveTextContent(
      'Queda inactivo ahora: se libera su turno fijo, se cancelan sus próximas clases y se cancela su solicitud de recuperación. Para que vuelva, hay que reactivarlo.',
    )
    expect(within(dialog).getByRole('button', { name: 'Volver' })).toHaveFocus()
    expect(requestsTo(fetchFn, WITHDRAW)).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Sí, dar de baja' }))

    expect(await screen.findByRole('heading', { name: 'Lucía Pérez', level: 1 })).toBeInTheDocument()
    expect(screen.getByText('Lucía Pérez quedó inactivo.')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/students/11')
    expect(await requestsTo(fetchFn, WITHDRAW)[0]?.json()).toEqual({ reason: 'Se muda' })
  })

  it('RF21_withoutAReasonNothingIsSent', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi({
      ...baseRoutes(),
      [WITHDRAW]: () => jsonResponse(200, { student: inactiveLucia, cancelled: noCancelled }),
    })
    renderWithdraw()

    await screen.findByRole('heading', { name: 'Qué se cancela' })
    await user.click(screen.getByRole('button', { name: 'Dar de baja' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, dar de baja' }))

    await waitFor(() => expect(requestsTo(fetchFn, WITHDRAW)).toHaveLength(1))
    expect(await requestsTo(fetchFn, WITHDRAW)[0]?.json()).toEqual({})
  })

  it('DI177_reasonOver500IsRejected', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi({ ...baseRoutes(), [WITHDRAW]: () => jsonResponse(200, {}) })
    renderWithdraw()

    await screen.findByRole('heading', { name: 'Qué se cancela' })
    await user.click(screen.getByLabelText('Motivo (opcional)'))
    await user.paste('a'.repeat(501))
    await user.click(screen.getByRole('button', { name: 'Dar de baja' }))

    await waitFor(() => expect(screen.getByLabelText('Motivo (opcional)')).toHaveAttribute('aria-invalid', 'true'))
    expect(screen.getByLabelText('Motivo (opcional)')).toHaveAccessibleDescription(
      'Hasta 500 caracteres. Error: Hasta 500 caracteres.',
    )
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(requestsTo(fetchFn, WITHDRAW)).toHaveLength(0)
  })

  it('CU11_loadingShowsTheTextAndTheActionWaits', async () => {
    stubApi({ [PROFILE]: () => jsonResponse(200, luciaProfile), [IMPACT]: () => new Promise<Response>(() => {}) })
    renderWithdraw()

    expect(await screen.findByText('Calculando a quién afecta…')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dar de baja' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('CU11_readErrorOffersRetry', async () => {
    stubApi({
      [PROFILE]: () => jsonResponse(200, luciaProfile),
      [IMPACT]: () => errorResponse(500, 'internal_error', 'x'),
    })
    renderWithdraw()

    expect(await screen.findByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('Error: No pudimos calcular a quién afecta')
  })

  it('RF21_theImmediateNoticeIsNotShownWhileTheImpactLoads', async () => {
    stubApi({ [PROFILE]: () => jsonResponse(200, luciaProfile), [IMPACT]: () => new Promise<Response>(() => {}) })
    renderWithdraw()

    await screen.findByText('Calculando a quién afecta…')
    expect(screen.queryByText('La baja se aplica ahora.')).not.toBeInTheDocument()
  })

  it('RF21_theImmediateNoticeIsNotShownWhenTheImpactReadFails', async () => {
    stubApi({
      [PROFILE]: () => jsonResponse(200, luciaProfile),
      [IMPACT]: () => errorResponse(500, 'internal_error', 'x'),
    })
    renderWithdraw()

    await screen.findByRole('button', { name: 'Reintentar' })
    expect(screen.queryByText('La baja se aplica ahora.')).not.toBeInTheDocument()
  })

  it('RF21_theImmediateNoticeIsShownOnceTheImpactHasNoEffectiveDate', async () => {
    stubApi(baseRoutes(withdrawalImpact()))
    renderWithdraw()

    expect(await screen.findByText('La baja se aplica ahora.')).toBeInTheDocument()
  })

  it('RF21_pendingRequestIsMentioned', async () => {
    stubApi(baseRoutes(busyImpact({ pendingWithdrawalRequestId: 4 })))
    renderWithdraw()

    expect(
      await screen.findByText('Pidió la baja: al darlo de baja, su solicitud queda aplicada.'),
    ).toBeInTheDocument()
  })

  it('RF21_noPendingRequestHasNoMention', async () => {
    stubApi(baseRoutes(withdrawalImpact()))
    renderWithdraw()

    await screen.findByText('No tiene clases ni solicitudes pendientes.')
    expect(screen.queryByText(/Pidió la baja/)).not.toBeInTheDocument()
  })

  it('RF21_alreadyInactiveShowsTheReason', async () => {
    stubApi({
      [PROFILE]: () => jsonResponse(200, luciaProfile),
      [IMPACT]: () => errorResponse(409, 'status_conflict', 'El alumno ya está inactivo.'),
    })
    renderWithdraw()

    expect(await screen.findByText('El alumno ya está inactivo.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver a la ficha' })).toHaveAttribute('href', '/students/11')
    expect(screen.queryByRole('button', { name: 'Dar de baja' })).not.toBeInTheDocument()
  })

  it('RF21_aProfileThatIsAlreadyInactiveDoesNotAskForTheImpact', async () => {
    const fetchFn = stubApi({ 'GET /api/v1/students/14': () => jsonResponse(200, brunoProfile) })
    renderApp({ role: 'LEAD_TEACHER', path: '/students/14/withdraw' })

    expect(await screen.findByText('El alumno ya está inactivo.')).toBeInTheDocument()
    expect(requestsTo(fetchFn, 'GET /api/v1/students/14/withdrawal-impact')).toHaveLength(0)
  })

  it('RF21_aFailedActionShowsTheErrorKeepsTheReasonReadsTheImpactAndFocusesTheAlert', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi({
      ...baseRoutes(),
      [WITHDRAW]: () => errorResponse(500, 'internal_error', 'x'),
    })
    renderWithdraw()

    await screen.findByRole('heading', { name: 'Qué se cancela' })
    await user.type(screen.getByLabelText('Motivo (opcional)'), 'Se muda')
    await user.click(screen.getByRole('button', { name: 'Dar de baja' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, dar de baja' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Error: Algo falló en la API. Probá de nuevo en un rato.')
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(screen.getByLabelText('Motivo (opcional)')).toHaveValue('Se muda')
    await waitFor(() => expect(alert.parentElement).toHaveFocus())
    await waitFor(() => expect(requestsTo(fetchFn, IMPACT).length).toBeGreaterThanOrEqual(2))
  })

  it('CU11_theFixedSlotIsListedWithoutCountingItsFixedLessons', async () => {
    stubApi(baseRoutes())
    renderWithdraw()

    const card = await screen.findByRole('region', { name: 'Qué se cancela' })
    expect(card).toHaveTextContent('Su turno fijo (')
    expect(card).toHaveTextContent('se cancelan sus próximas clases.')
    expect(card).toHaveTextContent('Recuperaciones reservadas: 1.')
    expect(card).toHaveTextContent('Su solicitud de recuperación del')
    expect(screen.queryByText(/Clases fijas que se cancelan/)).not.toBeInTheDocument()
  })

  it('CU11_theCancelCardShowsOneLineWhenNothingApplies', async () => {
    stubApi(baseRoutes(withdrawalImpact()))
    renderWithdraw()

    const card = await screen.findByRole('region', { name: 'Qué se cancela' })
    expect(within(card).getAllByRole('listitem')).toHaveLength(1)
    expect(card).toHaveTextContent('No tiene clases ni solicitudes pendientes.')
  })

  it('CU11_theKeptCardListsPiecesAndDebt', async () => {
    stubApi(
      baseRoutes(
        withdrawalImpact({
          unfinishedPieces: [{ id: 1, name: 'Taza azul' }],
          owedMonths: ['2026-10'],
        }),
      ),
    )
    renderWithdraw()

    const card = await screen.findByRole('region', { name: 'Qué se conserva' })
    expect(card).toHaveTextContent('Sus piezas y sus pagos.')
    expect(card).toHaveTextContent('Piezas sin terminar: Taza azul. Las pueden seguir trabajando.')
    expect(card).toHaveTextContent('Adeuda')
    expect(card).toHaveTextContent('la deuda se mantiene.')
  })

  it('DI188_thereIsNoCancelLinkAndTheBackButtonLeaves', async () => {
    stubApi(baseRoutes())
    renderWithdraw()

    await screen.findByRole('heading', { name: 'Qué se cancela' })
    expect(screen.queryByRole('link', { name: 'Cancelar' })).not.toBeInTheDocument()
  })

  it('RF21_offlineDisablesTheAction', async () => {
    stubApi(baseRoutes())
    renderWithdraw()
    await screen.findByRole('heading', { name: 'Qué se cancela' })

    act(() => onlineManager.setOnline(false))

    const button = await screen.findByRole('button', { name: 'Dar de baja' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('Sin conexión: hace falta internet para dar de baja.')
  })

  it('DI187_aScheduledWithdrawalExplainsWhatStaysAndWhatIsCancelled', async () => {
    stubApi(baseRoutes(scheduledImpact()))
    renderWithdraw()

    expect(
      await screen.findByText(
        'Tiene el mes pago: la baja se programa para el 1 de dic de 2026. Viene a sus clases hasta el 30 de nov de 2026.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText('La baja se aplica ahora.')).not.toBeInTheDocument()
    const kept = within(screen.getByRole('region', { name: 'Sigue hasta el 30 de nov de 2026' }))
    expect(kept.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      'Mar 24 de nov · 18:00 · Fija',
      'Jue 26 de nov · 18:00 · Recuperación',
      'Su solicitud de recuperación del 27 de nov de 2026 sigue abierta.',
    ])
    const cancel = within(screen.getByRole('region', { name: 'Qué se cancela desde el 1 de dic de 2026' }))
    expect(
      cancel.getByText('Su turno fijo (Martes 18:00 a 20:00) se libera y se cancelan sus clases desde esa fecha.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Ya pagó/)).not.toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Dar de baja' })).toBeInTheDocument()
  })

  it('DI187_scheduledDialogAndSuccessNoticeCarryTheDate', async () => {
    const user = userEvent.setup()
    const scheduledLucia = { ...luciaProfile, withdrawalEffectiveDate: '2026-12-01' }
    let done = false
    stubApi({
      [PROFILE]: () => jsonResponse(200, done ? scheduledLucia : luciaProfile),
      [IMPACT]: () => jsonResponse(200, scheduledImpact()),
      [WITHDRAW]: () => {
        done = true
        return jsonResponse(200, { student: scheduledLucia, cancelled: noCancelled, effectiveDate: '2026-12-01' })
      },
    })
    renderWithdraw()

    await screen.findByRole('heading', { name: 'Qué se cancela desde el 1 de dic de 2026' })
    await user.click(screen.getByRole('button', { name: 'Dar de baja' }))
    const dialog = screen.getByRole('alertdialog', {
      name: '¿Programar la baja de Lucía Pérez para el 1 de dic de 2026?',
    })
    expect(dialog).toHaveTextContent(
      'Sigue activo y viene a sus clases hasta el 30 de nov de 2026. El 1 de dic de 2026 queda inactivo: se libera su turno fijo y se cancelan sus próximas clases. La podés cancelar desde su ficha.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Sí, programar la baja' }))

    expect(
      await screen.findByText('Lucía Pérez tiene la baja programada para el 1 de dic de 2026.'),
    ).toBeInTheDocument()
  })

  it('DI187_aProfileWithAScheduledWithdrawalShowsTheBlockedStateAndNoForm', async () => {
    const fetchFn = stubApi({
      [PROFILE]: () => jsonResponse(200, { ...luciaProfile, withdrawalEffectiveDate: '2026-12-01' }),
    })
    renderWithdraw()

    expect(await screen.findByText('Ya tiene la baja programada para el 1 de dic de 2026.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Volver a la ficha' })).toHaveAttribute('href', '/students/11')
    expect(screen.queryByRole('button', { name: 'Dar de baja' })).not.toBeInTheDocument()
    expect(requestsTo(fetchFn, IMPACT)).toHaveLength(0)
  })

  it('DI187_aScheduledConflictOnTheImpactReadsTheProfileAgain', async () => {
    let scheduled = false
    const fetchFn = stubApi({
      [PROFILE]: () =>
        jsonResponse(200, scheduled ? { ...luciaProfile, withdrawalEffectiveDate: '2026-12-01' } : luciaProfile),
      [IMPACT]: () => {
        scheduled = true
        return errorResponse(409, 'withdrawal_scheduled', 'Ya tiene la baja programada.')
      },
    })
    renderWithdraw()

    expect(await screen.findByText('Ya tiene la baja programada para el 1 de dic de 2026.')).toBeInTheDocument()
    expect(requestsTo(fetchFn, PROFILE).length).toBeGreaterThanOrEqual(2)
  })

  it('DI187_aScheduledConflictOnTheActionShowsItsTextAndTheBlockedState', async () => {
    const user = userEvent.setup()
    let scheduled = false
    stubApi({
      [PROFILE]: () =>
        jsonResponse(200, scheduled ? { ...luciaProfile, withdrawalEffectiveDate: '2026-12-01' } : luciaProfile),
      [IMPACT]: () => jsonResponse(200, busyImpact()),
      [WITHDRAW]: () => {
        scheduled = true
        return errorResponse(409, 'withdrawal_scheduled', 'otro texto')
      },
    })
    renderWithdraw()

    await screen.findByRole('heading', { name: 'Qué se cancela' })
    await user.click(screen.getByRole('button', { name: 'Dar de baja' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, dar de baja' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Error: Ya tiene la baja programada.')
    expect(await screen.findByText('Ya tiene la baja programada para el 1 de dic de 2026.')).toBeInTheDocument()
  })
})
