import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'
import { emptyPendingItems, requestDetail } from './makeupRequestFixtures'

const DETAIL = 'GET /api/v1/makeup-requests/7'
const REJECT = 'POST /api/v1/makeup-requests/7/reject'
const PENDING = 'GET /api/v1/pending-items'

function renderReject() {
  return renderApp({ role: 'LEAD_TEACHER', path: '/pending/makeup-requests/7/reject' })
}

const routes = {
  [DETAIL]: () => jsonResponse(200, requestDetail()),
  [REJECT]: () => jsonResponse(200, requestDetail({ request: { status: 'REJECTED' } }).request),
  [PENDING]: emptyPendingItems,
}

async function reasonField() {
  return screen.findByRole('textbox', { name: 'Motivo (obligatorio)' })
}

describe('RejectMakeupRequestScreen', () => {
  it('RF16_rejectSendsTheReason', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi(routes)
    renderReject()

    expect(await screen.findByRole('heading', { name: 'Rechazar solicitud', level: 1 })).toBeInTheDocument()
    const field = await reasonField()
    expect(field).toHaveAttribute('placeholder', 'Escribí el motivo…')
    expect(screen.getByText('El alumno lo va a ver en Mis solicitudes.')).toBeInTheDocument()
    await user.type(field, 'No hay lugar esa semana')
    await user.click(screen.getByRole('button', { name: 'Rechazar solicitud' }))

    expect(await screen.findByRole('heading', { name: /Pendientes/, level: 1 })).toBeInTheDocument()
    expect(screen.getByText(/Rechazada\. Lucía P\. va a ver el motivo en Mis solicitudes\./)).toBeInTheDocument()
    expect(await (requestsTo(fetchFn, REJECT)[0] as Request).clone().json()).toEqual({
      reason: 'No hay lugar esa semana',
    })
  })

  it('RF16_rejectStillNavigatesWhenTheDetailChangesBeforeOtherRefreshesEnd', async () => {
    const user = userEvent.setup()
    let sent = false
    stubApi({
      ...routes,
      [REJECT]: () => {
        sent = true
        return routes[REJECT]()
      },
      // Once sent, the detail already says REJECTED (the form unmounts) and Pendientes never answers.
      [DETAIL]: () => jsonResponse(200, requestDetail(sent ? { request: { status: 'REJECTED' } } : {})),
      [PENDING]: () => (sent ? new Promise<Response>(() => {}) : emptyPendingItems()),
    })
    renderReject()

    await user.type(await reasonField(), 'Sin lugar')
    await user.click(screen.getByRole('button', { name: 'Rechazar solicitud' }))

    expect(await screen.findByRole('heading', { name: /Pendientes/, level: 1 })).toBeInTheDocument()
    expect(screen.getByText(/Rechazada\. Lucía P\. va a ver el motivo en Mis solicitudes\./)).toBeInTheDocument()
  })

  it('DI153_reasonIsRequired', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi(routes)
    renderReject()

    await user.type(await reasonField(), '   ')
    await user.click(screen.getByRole('button', { name: 'Rechazar solicitud' }))

    expect(await screen.findByText('Escribí el motivo.')).toBeInTheDocument()
    expect(screen.getByText('Error:')).toBeInTheDocument()
    expect(requestsTo(fetchFn, REJECT)).toHaveLength(0)
  })

  it('DI153_reasonIsTrimmedAndCappedAt500', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi(routes)
    renderReject()

    const field = await reasonField()
    await user.click(field)
    await user.paste('a'.repeat(501))
    await user.click(screen.getByRole('button', { name: 'Rechazar solicitud' }))
    expect(await screen.findByText('Hasta 500 caracteres.')).toBeInTheDocument()
    expect(requestsTo(fetchFn, REJECT)).toHaveLength(0)

    await user.clear(field)
    await user.type(field, '  Sin lugar  ')
    await user.click(screen.getByRole('button', { name: 'Rechazar solicitud' }))
    await screen.findByRole('heading', { name: /Pendientes/, level: 1 })
    expect(await (requestsTo(fetchFn, REJECT)[0] as Request).clone().json()).toEqual({ reason: 'Sin lugar' })
  })

  it('RF16_rejectStatusConflictIsShownInPlace', async () => {
    const user = userEvent.setup()
    stubApi({ ...routes, [REJECT]: () => errorResponse(409, 'status_conflict', 'x') })
    renderReject()

    await user.type(await reasonField(), 'Motivo')
    await user.click(screen.getByRole('button', { name: 'Rechazar solicitud' }))

    expect(
      await screen.findByText('La solicitud ya no está pendiente: venció o ya se resolvió.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a Pendientes' })).toHaveAttribute('href', '/pending')
    expect(screen.getByRole('textbox', { name: 'Motivo (obligatorio)' })).toHaveValue('Motivo')
  })

  it('RF16_rejectCancelGoesBackToTheDetail', async () => {
    stubApi(routes)
    renderReject()

    await reasonField()
    expect(screen.getByRole('link', { name: 'Cancelar' })).toHaveAttribute('href', '/pending/makeup-requests/7')
  })

  it('RF16_rejectNotPendingShowsNoForm', async () => {
    stubApi({ ...routes, [DETAIL]: () => jsonResponse(200, requestDetail({ request: { status: 'APPROVED' } })) })
    renderReject()

    expect(await screen.findByText('Esta solicitud ya no está pendiente.')).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
  })
})
