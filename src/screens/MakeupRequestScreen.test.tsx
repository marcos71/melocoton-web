import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'
import { emptyPendingItems, requestDetail } from './makeupRequestFixtures'

const DETAIL = 'GET /api/v1/makeup-requests/7'
const APPROVE = 'POST /api/v1/makeup-requests/7/approve'
const PENDING = 'GET /api/v1/pending-items'
const PATH = '/pending/makeup-requests/7'

afterEach(() => onlineManager.setOnline(true))

function renderResolve() {
  return renderApp({ role: 'LEAD_TEACHER', path: PATH })
}

describe('MakeupRequestScreen (resolve)', () => {
  it('RF16_approveAsksConfirmationAndReturnsToPendientes', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi({
      [DETAIL]: () => jsonResponse(200, requestDetail()),
      [APPROVE]: () => jsonResponse(200, requestDetail().request),
      [PENDING]: emptyPendingItems,
    })
    renderResolve()

    expect(await screen.findByRole('heading', { name: 'Resolver solicitud', level: 1 })).toBeInTheDocument()
    const card = (await screen.findByRole('heading', { name: 'Lucía P.' })).parentElement as HTMLElement
    expect(within(card).getByText('Jue 29 de oct')).toBeInTheDocument()
    expect(within(card).getByText('Mar 10 de nov · 18:00')).toBeInTheDocument()
    expect(within(card).getByText('Quedan 5 lugares')).toBeInTheDocument()
    expect(within(card).getByText('Cuando empieza esa clase')).toBeInTheDocument()
    expect(within(card).getByText('02/11')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Aprobar' }))
    const dialog = screen.getByRole('alertdialog', { name: '¿Aprobar la recuperación?' })
    expect(dialog).toHaveTextContent(
      'Reservás lugar a Lucía P. el martes 10 de nov, 18:00. Si se cancela con menos de 24 horas, el derecho no se devuelve.',
    )
    expect(requestsTo(fetchFn, APPROVE)).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Aprobar' }))

    expect(await screen.findByRole('heading', { name: /Pendientes/, level: 1 })).toBeInTheDocument()
    expect(screen.getByText(/Aprobada\. Reservamos lugar a Lucía P\. el martes 10 de nov, 18:00\./)).toBeInTheDocument()
    expect(requestsTo(fetchFn, APPROVE)).toHaveLength(1)
  })

  it('DI202_approvingAnExceptionalRequestSaysItDoesNotUseTheMonthlyRight', async () => {
    stubApi({
      [DETAIL]: () =>
        jsonResponse(
          200,
          requestDetail({ request: { original: { bookingId: 50, kind: 'EXCEPTIONAL', lessonDate: '2026-10-29' } } }),
        ),
      [PENDING]: emptyPendingItems,
    })
    renderResolve()

    await userEvent.click(await screen.findByRole('button', { name: 'Aprobar' }))
    expect(screen.getByRole('alertdialog', { name: '¿Aprobar la recuperación?' })).toHaveTextContent(
      'Reservás lugar a Lucía P. el martes 10 de nov, 18:00. Es una recuperación excepcional: no usa su recuperación del mes. Si se cancela con menos de 24 horas, no se le devuelve.',
    )
  })

  it('DI218_theDetailOfAnExceptionalRequestNamesTheClosedLessonAndItsKind', async () => {
    stubApi({
      [DETAIL]: () =>
        jsonResponse(
          200,
          requestDetail({ request: { original: { bookingId: 50, kind: 'EXCEPTIONAL', lessonDate: '2026-10-29' } } }),
        ),
      [PENDING]: emptyPendingItems,
    })
    renderResolve()

    const card = (await screen.findByRole('heading', { name: 'Lucía P.' })).parentElement as HTMLElement
    expect(within(card).getByText('Clase cerrada por el taller')).toBeInTheDocument()
    expect(within(card).getByText('Jue 29 de oct')).toBeInTheDocument()
    expect(within(card).getByText('Tipo')).toBeInTheDocument()
    expect(within(card).getByText('Recuperación excepcional')).toBeInTheDocument()
    expect(within(card).queryByText('Ausencia')).not.toBeInTheDocument()
  })

  it('RF16_fullLessonDisablesApproveWithTheReason', async () => {
    stubApi({ [DETAIL]: () => jsonResponse(200, requestDetail({ freeSpots: 0 })), [PENDING]: emptyPendingItems })
    renderResolve()

    const approve = await screen.findByRole('button', { name: 'Aprobar' })
    expect(approve).toHaveAttribute('aria-disabled', 'true')
    expect(
      screen.getByText('La clase está llena: no se puede aprobar. Podés proponer otra fecha o rechazar.'),
    ).toBeInTheDocument()
    expect(screen.getByText('No quedan lugares')).toBeInTheDocument()
    await userEvent.click(approve)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('RF16_capacityFullOnApproveShowsTheErrorAndRefetches', async () => {
    const user = userEvent.setup()
    let full = false
    const fetchFn = stubApi({
      [DETAIL]: () => jsonResponse(200, requestDetail({ freeSpots: full ? 0 : 1 })),
      [APPROVE]: () => {
        full = true
        return errorResponse(409, 'capacity_full', 'Sin cupo.')
      },
      [PENDING]: emptyPendingItems,
    })
    renderResolve()

    await user.click(await screen.findByRole('button', { name: 'Aprobar' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Aprobar' }))

    expect(
      await screen.findByText(
        'Ya no hay lugar en esa clase. Alguien ocupó el último. Podés rechazar o proponer otra fecha.',
      ),
    ).toBeInTheDocument()
    expect(screen.getByText('Error:')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    await waitFor(() => expect(requestsTo(fetchFn, DETAIL)).toHaveLength(2))
    expect(await screen.findByText('No quedan lugares')).toBeInTheDocument()
  })

  it('RF16_invalidTargetAndStatusConflictOnApproveHaveTheirTexts', async () => {
    const user = userEvent.setup()
    let code = 'invalid_target'
    stubApi({
      [DETAIL]: () => jsonResponse(200, requestDetail()),
      [APPROVE]: () => errorResponse(409, code, 'x'),
      [PENDING]: emptyPendingItems,
    })
    renderResolve()

    await user.click(await screen.findByRole('button', { name: 'Aprobar' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Aprobar' }))
    expect(await screen.findByText(/Esa clase ya no se puede usar \(turno desactivado/)).toBeInTheDocument()

    code = 'status_conflict'
    await user.click(screen.getByRole('button', { name: 'Aprobar' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Aprobar' }))
    expect(
      await screen.findByText('La solicitud ya no está pendiente: venció o ya se resolvió.'),
    ).toBeInTheDocument()
  })

  it('RN13_inArrearsIsInformationOnly', async () => {
    stubApi({
      [DETAIL]: () =>
        jsonResponse(200, requestDetail({ standing: { standing: 'IN_ARREARS', owedMonths: ['2026-10'] } })),
      [PENDING]: emptyPendingItems,
    })
    renderResolve()

    expect(await screen.findByText('Adeuda')).toBeInTheDocument()
    expect(screen.getByText('octubre 2026')).toBeInTheDocument()
    expect(screen.getByText('Solo para que lo tengas en cuenta. No impide aprobar.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Aprobar' })).not.toHaveAttribute('aria-disabled')
  })

  it('RN13_upToDateAndUnknownStanding', async () => {
    stubApi({ [DETAIL]: () => jsonResponse(200, requestDetail()), [PENDING]: emptyPendingItems })
    const { unmount } = renderResolve()
    expect(await screen.findByRole('heading', { name: 'Estado de pago' })).toBeInTheDocument()
    expect(screen.getByText('Al día')).toBeInTheDocument()
    unmount()

    stubApi({ [DETAIL]: () => jsonResponse(200, requestDetail({ standing: null })), [PENDING]: emptyPendingItems })
    renderResolve()
    await screen.findByRole('button', { name: 'Aprobar' })
    expect(screen.queryByRole('heading', { name: 'Estado de pago' })).not.toBeInTheDocument()
  })

  it('RF16_notPendingShowsNoActions', async () => {
    stubApi({
      [DETAIL]: () =>
        jsonResponse(
          200,
          requestDetail({ request: { status: 'CANCELLED', closeReason: 'EXPIRED' } }),
        ),
      [PENDING]: emptyPendingItems,
    })
    renderResolve()

    expect(await screen.findByText('Esta solicitud ya no está pendiente.')).toBeInTheDocument()
    expect(screen.getByText(/Cancelada · Motivo: venció/)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aprobar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Rechazar' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a Pendientes' })).toHaveAttribute('href', '/pending')
  })

  it('RF16_notFound', async () => {
    const fetchFn = stubApi({
      [DETAIL]: () => errorResponse(404, 'not_found', 'No existe.'),
      [PENDING]: emptyPendingItems,
    })
    renderResolve()

    expect(await screen.findByText('No encontramos esa solicitud.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a Pendientes' })).toBeInTheDocument()
    expect(requestsTo(fetchFn, DETAIL)).toHaveLength(1)
  })

  it('RF16_loadingAndRetryableError', async () => {
    const user = userEvent.setup()
    let fail = true
    stubApi({
      [DETAIL]: () => (fail ? errorResponse(500, 'internal_error', 'x') : jsonResponse(200, requestDetail())),
      [PENDING]: emptyPendingItems,
    })
    renderResolve()

    expect(await screen.findByText('Cargando la solicitud…')).toBeInTheDocument()
    expect(await screen.findByText('No pudimos cargar la solicitud')).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByRole('button', { name: 'Aprobar' })).toBeInTheDocument()
  })

  it('RF16_offlineDisablesApproveWithTheReason', async () => {
    stubApi({ [DETAIL]: () => jsonResponse(200, requestDetail()), [PENDING]: emptyPendingItems })
    renderResolve()
    await screen.findByRole('button', { name: 'Aprobar' })

    act(() => onlineManager.setOnline(false))
    expect(await screen.findByText(/Sin conexión: conectate para aprobar/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Aprobar' })).toHaveAttribute('aria-disabled', 'true')
  })

  it('DI52_actionsAreStackedWithApproveFirst', async () => {
    stubApi({ [DETAIL]: () => jsonResponse(200, requestDetail()), [PENDING]: emptyPendingItems })
    renderResolve()

    await screen.findByRole('button', { name: 'Aprobar' })
    const names = ['Aprobar', 'Proponer otra fecha', 'Rechazar']
    const actions = [...screen.getAllByRole('button'), ...screen.getAllByRole('link')]
      .filter((element) => names.includes(element.textContent ?? ''))
      .sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
      .map((element) => element.textContent)
    expect(actions).toEqual(names)
    expect(screen.queryByRole('button', { name: 'Cancelar a pedido del alumno' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Proponer otra fecha' })).toHaveAttribute(
      'href',
      '/pending/makeup-requests/7/counter-propose',
    )
    expect(screen.getByRole('link', { name: 'Rechazar' })).toHaveAttribute(
      'href',
      '/pending/makeup-requests/7/reject',
    )
  })
})
