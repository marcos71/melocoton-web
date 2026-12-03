import { act, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'
import { emptyPendingItems, requestDetail } from './makeupRequestFixtures'

const DETAIL = 'GET /api/v1/makeup-requests/7'
const OPTIONS = 'GET /api/v1/makeup-requests/7/target-options'
const PROPOSE = 'POST /api/v1/makeup-requests/7/counter-propose'
const PENDING = 'GET /api/v1/pending-items'

afterEach(() => onlineManager.setOnline(true))

function lesson(slotId: number, lessonDate: string, freeSpots = 3) {
  return { slotId, lessonDate, startTime: '18:00', endTime: '20:00', freeSpots }
}

const routes = {
  [DETAIL]: () => jsonResponse(200, requestDetail()),
  [OPTIONS]: () =>
    jsonResponse(200, { horizonEnd: '2027-01-19', lessons: [lesson(3, '2026-11-17'), lesson(3, '2026-11-24', 1)] }),
  [PROPOSE]: () => jsonResponse(200, requestDetail({ request: { status: 'COUNTER_PROPOSED' } }).request),
  [PENDING]: emptyPendingItems,
}

function renderPropose() {
  return renderApp({ role: 'LEAD_TEACHER', path: '/pending/makeup-requests/7/counter-propose' })
}

describe('CounterProposeScreen', () => {
  it('DI156_counterProposeListsTheOptions', async () => {
    stubApi(routes)
    renderPropose()

    expect(await screen.findByRole('heading', { name: 'Proponer otra fecha', level: 1 })).toBeInTheDocument()
    expect(await screen.findByText('Elegí otra fecha y turno para Lucía P.')).toBeInTheDocument()
    const group = await screen.findByRole('group', { name: 'Fecha propuesta' })
    expect(within(group).getByText('Clases con lugar hasta el martes 19 de enero')).toBeInTheDocument()
    expect(within(group).getByRole('radio', { name: /Mar 17 de nov · 18:00 a 20:00/ })).toBeInTheDocument()
    expect(within(group).getByText('Quedan 3 lugares')).toBeInTheDocument()
    expect(within(group).getByText('Queda 1 lugar')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Enviar contrapropuesta' })).toHaveAttribute('aria-disabled', 'true')
    expect(screen.getByText('Elegí una fecha.')).toBeInTheDocument()
    expect(screen.getByText(/Lucía no ocupa lugar hasta que acepte/)).toBeInTheDocument()
  })

  it('DI156_showsTenAndThenMore', async () => {
    const many = Array.from({ length: 12 }, (_, index) => lesson(3, `2026-12-${String(index + 1).padStart(2, '0')}`))
    stubApi({ ...routes, [OPTIONS]: () => jsonResponse(200, { horizonEnd: '2027-01-19', lessons: many }) })
    renderPropose()

    expect(await screen.findAllByRole('radio')).toHaveLength(10)
    await userEvent.click(screen.getByRole('button', { name: 'Ver más fechas' }))
    expect(screen.getAllByRole('radio')).toHaveLength(12)
    expect(screen.queryByRole('button', { name: 'Ver más fechas' })).not.toBeInTheDocument()
  })

  it('RF57_counterProposeSuccessSaysTheEmail', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi(routes)
    renderPropose()

    await user.click(await screen.findByRole('radio', { name: /Mar 24 de nov/ }))
    await user.click(screen.getByRole('button', { name: 'Enviar contrapropuesta' }))

    expect(await screen.findByRole('heading', { name: /Pendientes/, level: 1 })).toBeInTheDocument()
    expect(screen.getByText(/Contrapropuesta enviada\. Se le avisa por email a Lucía P\./)).toBeInTheDocument()
    expect(await (requestsTo(fetchFn, PROPOSE)[0] as Request).clone().json()).toEqual({
      proposedSlotId: 3,
      proposedDate: '2026-11-24',
    })
  })

  it('RF16_counterProposeStillNavigatesWhenTheDetailChangesBeforeOtherRefreshesEnd', async () => {
    const user = userEvent.setup()
    let sent = false
    stubApi({
      ...routes,
      [PROPOSE]: () => {
        sent = true
        return routes[PROPOSE]()
      },
      // Once sent, the detail already says COUNTER_PROPOSED (the form unmounts) and the options never come back.
      [DETAIL]: () =>
        jsonResponse(200, requestDetail(sent ? { request: { status: 'COUNTER_PROPOSED' } } : {})),
      [OPTIONS]: () => (sent ? new Promise<Response>(() => {}) : routes[OPTIONS]()),
    })
    renderPropose()

    await user.click(await screen.findByRole('radio', { name: /Mar 24 de nov/ }))
    await user.click(screen.getByRole('button', { name: 'Enviar contrapropuesta' }))

    expect(await screen.findByRole('heading', { name: /Pendientes/, level: 1 })).toBeInTheDocument()
    expect(screen.getByText(/Contrapropuesta enviada\. Se le avisa por email a Lucía P\./)).toBeInTheDocument()
  })

  it('RF16_counterProposeCapacityFullClearsTheChoice', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi({ ...routes, [PROPOSE]: () => errorResponse(409, 'capacity_full', 'x') })
    renderPropose()

    await user.click(await screen.findByRole('radio', { name: /Mar 17 de nov/ }))
    await user.click(screen.getByRole('button', { name: 'Enviar contrapropuesta' }))

    expect(await screen.findByText('Esa clase se llenó mientras elegías. Elegí otra fecha.')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: /Mar 17 de nov/ })).not.toBeChecked()
    expect(screen.getByRole('button', { name: 'Enviar contrapropuesta' })).toHaveAttribute('aria-disabled', 'true')
    // The options are read again after a failed action.
    expect(requestsTo(fetchFn, OPTIONS).length).toBeGreaterThanOrEqual(2)
  })

  it('RF16_counterProposeStatusConflictOffersPendientes', async () => {
    const user = userEvent.setup()
    stubApi({ ...routes, [PROPOSE]: () => errorResponse(409, 'status_conflict', 'x') })
    renderPropose()

    await user.click(await screen.findByRole('radio', { name: /Mar 17 de nov/ }))
    await user.click(screen.getByRole('button', { name: 'Enviar contrapropuesta' }))

    expect(
      await screen.findByText('La solicitud ya no está pendiente: venció o ya se resolvió.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a Pendientes' })).toBeInTheDocument()
  })

  it('RF16_counterProposeEmptyText', async () => {
    stubApi({ ...routes, [OPTIONS]: () => jsonResponse(200, { horizonEnd: '2027-01-19', lessons: [] }) })
    renderPropose()

    expect(await screen.findByText('No hay clases con lugar en los próximos 60 días.')).toBeInTheDocument()
  })

  it('RF16_counterProposeOptionsErrorCanRetry', async () => {
    const user = userEvent.setup()
    let fail = true
    stubApi({
      ...routes,
      [OPTIONS]: () =>
        fail ? errorResponse(500, 'internal_error', 'x') : jsonResponse(200, { horizonEnd: '2027-01-19', lessons: [lesson(3, '2026-11-17')] }),
    })
    renderPropose()

    expect(await screen.findByText('No pudimos cargar las fechas')).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('radio', { name: /Mar 17 de nov/ })).toBeInTheDocument()
  })

  it('RF16_counterProposeOfflineDisablesSendWithTheReason', async () => {
    stubApi(routes)
    renderPropose()
    await screen.findByRole('radio', { name: /Mar 17 de nov/ })

    act(() => onlineManager.setOnline(false))
    expect(await screen.findByText(/Sin conexión: conectate para enviar la contrapropuesta/)).toBeInTheDocument()
  })

  it('RF16_counterProposeNotPendingShowsNoOptions', async () => {
    stubApi({ ...routes, [DETAIL]: () => jsonResponse(200, requestDetail({ request: { status: 'REJECTED', closeReason: 'REJECTION', reason: 'Sin lugar' } })) })
    renderPropose()

    expect(await screen.findByText('Esta solicitud ya no está pendiente.')).toBeInTheDocument()
    expect(screen.getByText(/Rechazada · Motivo: Sin lugar/)).toBeInTheDocument()
    expect(screen.queryByRole('radio')).not.toBeInTheDocument()
  })
})
