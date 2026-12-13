import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubStudentHome } from '../test/utils'
import { CANNOT_REQUEST_REASON } from '../lib/withdrawals'

const MAKEUPS = 'GET /api/v1/students/me/makeup-requests'
const LIST = 'GET /api/v1/students/me/withdrawal-requests'
const REQUEST = 'POST /api/v1/students/me/withdrawal-requests'
const CANCEL = 'POST /api/v1/students/me/withdrawal-requests/5/cancel'

afterEach(() => onlineManager.setOnline(true))

const pendingItem = { id: 5, status: 'PENDING', reason: 'Me mudo', createdAt: '2026-11-18T15:00:00Z' }
const appliedItem = { id: 4, status: 'APPLIED', createdAt: '2026-05-18T15:00:00Z', resolvedAt: '2026-05-19T15:00:00Z' }
const cancelledItem = { id: 3, status: 'CANCELLED', closeReason: 'CANCELLATION', createdAt: '2026-03-18T15:00:00Z' }

function renderProfile() {
  return renderApp({ role: 'STUDENT', path: '/home/profile' })
}

const section = () => screen.findByRole('region', { name: 'Baja del taller' })

describe('MyWithdrawal (Mi perfil, DI-246)', () => {
  it('DI187_aScheduledWithdrawalShowsTheBadgeAndTheDatesWithNoAction', async () => {
    stubStudentHome({
      [MAKEUPS]: () => jsonResponse(200, []),
      [LIST]: () =>
        jsonResponse(200, {
          canRequest: false,
          items: [pendingItem],
          withdrawalEffectiveDate: '2026-12-01',
        }),
    })
    renderProfile()

    const baja = within(await section())
    expect(await baja.findByText('Baja programada')).toBeInTheDocument()
    expect(
      baja.getByText(
        'Tu baja se aplica el 1 de dic de 2026. Hasta el 30 de nov de 2026 seguís viniendo a tus clases.',
      ),
    ).toBeInTheDocument()
    expect(baja.queryByText('Pendiente')).not.toBeInTheDocument()
    expect(baja.queryByRole('link', { name: 'Solicitar baja' })).not.toBeInTheDocument()
    expect(baja.queryByRole('button')).not.toBeInTheDocument()
    expect(baja.queryByText(/hablá con la docente/)).not.toBeInTheDocument()
  })

  it('RF20_pendingRequestShowsStatusAndCancel', async () => {
    const user = userEvent.setup()
    let cancelled = false
    const fetchFn = stubStudentHome({
      [MAKEUPS]: () => jsonResponse(200, []),
      [LIST]: () =>
        jsonResponse(200, {
          canRequest: cancelled,
          items: cancelled ? [{ ...pendingItem, status: 'CANCELLED' }] : [pendingItem],
        }),
      [CANCEL]: () => {
        cancelled = true
        return jsonResponse(200, { ...pendingItem, status: 'CANCELLED' })
      },
    })
    renderProfile()

    const baja = within(await section())
    expect(await baja.findByText('Pendiente')).toBeInTheDocument()
    expect(
      baja.getByText('Pediste la baja el 18 de nov de 2026. Hasta que la docente la aplique, seguís viniendo a tu turno y podés cancelarla.'),
    ).toBeInTheDocument()
    await user.click(baja.getByRole('button', { name: 'Cancelar la solicitud de baja' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, cancelar' }))

    expect(await screen.findByText('Cancelaste la solicitud de baja.')).toBeInTheDocument()
    expect(requestsTo(fetchFn, CANCEL)).toHaveLength(1)
    expect(await baja.findByRole('link', { name: 'Solicitar baja' })).toBeInTheDocument()
  })

  it('RF20_cancelAsksConfirmationWithSafeOptionLeft', async () => {
    const user = userEvent.setup()
    const fetchFn = stubStudentHome({
      [MAKEUPS]: () => jsonResponse(200, []),
      [LIST]: () => jsonResponse(200, { canRequest: false, items: [pendingItem] }),
    })
    renderProfile()

    await user.click(await screen.findByRole('button', { name: 'Cancelar la solicitud de baja' }))

    const dialog = screen.getByRole('alertdialog', { name: '¿Cancelar la solicitud de baja?' })
    expect(dialog).toHaveTextContent('Seguís en el taller con tu turno fijo.')
    const buttons = within(dialog).getAllByRole('button')
    expect(buttons.map((button) => button.textContent)).toEqual(['Volver', 'Sí, cancelar'])
    expect(buttons[0]).toHaveFocus()
    expect(requestsTo(fetchFn, CANCEL)).toHaveLength(0)
  })

  it('DI176_onlyThePendingRequestIsShown', async () => {
    stubStudentHome({
      [MAKEUPS]: () => jsonResponse(200, []),
      [LIST]: () => jsonResponse(200, { canRequest: true, items: [appliedItem, cancelledItem] }),
    })
    renderProfile()

    const baja = within(await section())
    expect(await baja.findByRole('link', { name: 'Solicitar baja' })).toHaveAttribute('href', '/home/withdrawal')
    expect(baja.queryByText('Pendiente')).not.toBeInTheDocument()
    expect(baja.queryByText(/Pediste la baja/)).not.toBeInTheDocument()
    expect(baja.queryByText(/Anteriores/)).not.toBeInTheDocument()
  })

  it('RF20_cannotRequestShowsReason', async () => {
    stubStudentHome({
      [MAKEUPS]: () => jsonResponse(200, []),
      [LIST]: () => jsonResponse(200, { canRequest: false, items: [] }),
    })
    renderProfile()

    const button = await within(await section()).findByRole('button', { name: 'Solicitar baja' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription(CANNOT_REQUEST_REASON)
  })

  it('RF20_loadingAndReadErrorStayInsideTheSection', async () => {
    stubStudentHome({ [MAKEUPS]: () => jsonResponse(200, []), [LIST]: () => errorResponse(500, 'internal_error', 'x') })
    renderProfile()

    const baja = within(await section())
    expect(await baja.findByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
    expect(baja.getByRole('alert')).toHaveTextContent('Error: No pudimos cargar tu baja')
    expect(await screen.findByText('ana@example.com')).toBeInTheDocument()
  })

  it('RF20_aCancelConflictShowsTheMessage', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [MAKEUPS]: () => jsonResponse(200, []),
      [LIST]: () => jsonResponse(200, { canRequest: false, items: [pendingItem] }),
      [CANCEL]: () => errorResponse(409, 'status_conflict', 'La solicitud ya fue resuelta.'),
    })
    renderProfile()

    await user.click(await screen.findByRole('button', { name: 'Cancelar la solicitud de baja' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, cancelar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Error: La solicitud ya fue resuelta.')
  })

  it('RF20_offlineDisablesCancel', async () => {
    stubStudentHome({
      [MAKEUPS]: () => jsonResponse(200, []),
      [LIST]: () => jsonResponse(200, { canRequest: false, items: [pendingItem] }),
    })
    renderProfile()
    await screen.findByRole('button', { name: 'Cancelar la solicitud de baja' })

    act(() => onlineManager.setOnline(false))

    const button = await screen.findByRole('button', { name: 'Cancelar la solicitud de baja' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
  })
})

describe('RequestWithdrawalScreen', () => {
  function renderRequest() {
    return renderApp({ role: 'STUDENT', path: '/home/withdrawal' })
  }
  const canRequest = () => jsonResponse(200, { canRequest: true, items: [] })

  it('RF20_requestSendsTrimmedOptionalReason', async () => {
    const user = userEvent.setup()
    const fetchFn = stubStudentHome({
      [LIST]: canRequest,
      [REQUEST]: () => jsonResponse(201, pendingItem),
      [MAKEUPS]: () => jsonResponse(200, []),
    })
    renderRequest()

    expect(await screen.findByRole('heading', { name: 'Solicitar baja', level: 1 })).toBeInTheDocument()
    expect(await screen.findByText('Tus piezas y tus pagos se conservan.')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Motivo (opcional)'), '  Me mudo  ')
    await user.click(screen.getByRole('button', { name: 'Solicitar baja' }))

    expect(await screen.findByText('Pediste la baja. Mientras esté pendiente, podés cancelarla.')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/home/profile')
    expect(await requestsTo(fetchFn, REQUEST)[0]?.json()).toEqual({ reason: 'Me mudo' })
  })

  it('DI246_requestingTheWithdrawalReturnsToMiPerfilWithTheNotice', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [LIST]: canRequest,
      [REQUEST]: () => jsonResponse(201, pendingItem),
    })
    renderRequest()

    await user.click(await screen.findByRole('button', { name: 'Solicitar baja' }))

    expect(await screen.findByRole('heading', { name: 'Mi perfil', level: 1 })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent(/^\/home\/profile$/)
    expect(screen.getByText('Pediste la baja. Mientras esté pendiente, podés cancelarla.')).toBeInTheDocument()
  })

  it('RF20_requestWithoutReasonSendsNone', async () => {
    const user = userEvent.setup()
    const fetchFn = stubStudentHome({
      [LIST]: canRequest,
      [REQUEST]: () => jsonResponse(201, pendingItem),
      [MAKEUPS]: () => jsonResponse(200, []),
    })
    renderRequest()

    await user.click(await screen.findByRole('button', { name: 'Solicitar baja' }))

    await screen.findByText(/Pediste la baja\./)
    expect(await requestsTo(fetchFn, REQUEST)[0]?.json()).toEqual({})
  })

  it('DI177_reasonOver500IsRejected', async () => {
    const user = userEvent.setup()
    const fetchFn = stubStudentHome({ [LIST]: canRequest, [REQUEST]: () => jsonResponse(201, pendingItem) })
    renderRequest()

    await user.click(await screen.findByLabelText('Motivo (opcional)'))
    await user.paste('a'.repeat(501))
    await user.click(screen.getByRole('button', { name: 'Solicitar baja' }))

    expect(await screen.findByLabelText('Motivo (opcional)')).toHaveAccessibleDescription(
      'Hasta 500 caracteres. Error: Hasta 500 caracteres.',
    )
    expect(requestsTo(fetchFn, REQUEST)).toHaveLength(0)
  })

  it('RF20_alreadyRequestedReturnsHomeWithInfo', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [LIST]: canRequest,
      [REQUEST]: () => errorResponse(409, 'withdrawal_already_requested', 'x'),
      [MAKEUPS]: () => jsonResponse(200, []),
    })
    renderRequest()

    await user.click(await screen.findByRole('button', { name: 'Solicitar baja' }))

    expect(await screen.findByText('Ya tenías una solicitud de baja pendiente.')).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/home/profile')
  })

  it('RF20_otherConflictsShowTheApiMessageInPlace', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [LIST]: canRequest,
      [REQUEST]: () => errorResponse(409, 'student_inactive', 'Tu cuenta está inactiva.'),
    })
    renderRequest()

    await user.click(await screen.findByRole('button', { name: 'Solicitar baja' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Error: Tu cuenta está inactiva.')
  })

  it('RF20_cannotRequestShowsReasonInsteadOfTheForm', async () => {
    stubStudentHome({ [LIST]: () => jsonResponse(200, { canRequest: false, items: [] }) })
    renderRequest()

    const button = await screen.findByRole('button', { name: 'Solicitar baja' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription(CANNOT_REQUEST_REASON)
    expect(screen.queryByLabelText('Motivo (opcional)')).not.toBeInTheDocument()
  })

  it('RF20_aTeacherCannotOpenTheScreen', async () => {
    stubStudentHome({
      'GET /api/v1/today': () => jsonResponse(200, { items: [] }),
      'GET /api/v1/pending-items': () => jsonResponse(200, { total: 0 }),
    })
    renderApp({ role: 'LEAD_TEACHER', path: '/home/withdrawal' })

    await screen.findByRole('heading', { name: 'Hoy' })
    expect(screen.getByTestId('location')).toHaveTextContent('/today')
  })
})
