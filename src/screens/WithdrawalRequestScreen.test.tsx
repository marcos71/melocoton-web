import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import {
  errorResponse,
  expectNoScreenCalls,
  jsonResponse,
  renderApp,
  requestsTo,
  stubApi,
  stubStudentHome,
  stubTeacherHome,
} from '../test/utils'
import { emptyPendingItems } from './makeupRequestFixtures'
import { busyImpact, noCancelled, scheduledImpact, withdrawalImpact, withdrawalRequestDetail } from './withdrawalFixtures'

const DETAIL = 'GET /api/v1/withdrawal-requests/7'
const APPLY = 'POST /api/v1/withdrawal-requests/7/apply'
const PENDING = 'GET /api/v1/pending-items'
const PATH = '/pending/withdrawal-requests/7'

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T15:00:00Z'))
})
afterEach(() => {
  vi.useRealTimers()
  onlineManager.setOnline(true)
})

function renderRequest() {
  return renderApp({ role: 'LEAD_TEACHER', path: PATH })
}

describe('WithdrawalRequestScreen', () => {
  it('CU11_cancelCardShowsOnlyLinesWithSomething', async () => {
    stubApi({
      [DETAIL]: () =>
        jsonResponse(200, withdrawalRequestDetail({ impact: withdrawalImpact({ dropInBookings: [{ bookingId: 5 }] }) })),
      [PENDING]: emptyPendingItems,
    })
    renderRequest()

    const card = within(await screen.findByRole('region', { name: 'Qué se cancela' }))
    expect(card.getAllByRole('listitem').map((row) => row.textContent)).toEqual(['Clases sueltas reservadas: 1.'])
  })

  it('CU11_nothingToCancelSaysSo', async () => {
    stubApi({
      [DETAIL]: () => jsonResponse(200, withdrawalRequestDetail({ impact: withdrawalImpact() })),
      [PENDING]: emptyPendingItems,
    })
    renderRequest()

    expect(await screen.findByText('No tiene clases ni solicitudes pendientes.')).toBeInTheDocument()
  })

  it('CU11_2a2b2cCancelAndKeepCardsWithoutFixedLessonCounts', async () => {
    stubApi({
      [DETAIL]: () =>
        jsonResponse(
          200,
          withdrawalRequestDetail({
            impact: busyImpact({
              unfinishedPieces: [
                { id: 1, name: 'Taza', status: 'IN_PROGRESS' },
                { id: 2, name: 'Plato', status: 'GLAZED' },
              ],
              owedMonths: ['2026-10'],
              currentMonthPaid: true,
            }),
          }),
        ),
      [PENDING]: emptyPendingItems,
    })
    renderRequest()

    const cancel = within(await screen.findByRole('region', { name: 'Qué se cancela' }))
    expect(
      cancel.getByText('Su turno fijo (Martes 18:00 a 20:00) se libera y se cancelan sus próximas clases.'),
    ).toBeInTheDocument()
    expect(cancel.getByText('Recuperaciones reservadas: 1.')).toBeInTheDocument()
    expect(cancel.getByText('Su solicitud de recuperación del Jue 3 de dic.')).toBeInTheDocument()
    expect(screen.queryByText(/Clases fijas que se cancelan/)).not.toBeInTheDocument()

    const kept = within(screen.getByRole('region', { name: 'Qué se conserva' }))
    expect(kept.getByText('Sus piezas y sus pagos.')).toBeInTheDocument()
    expect(kept.getByText('Piezas sin terminar: Taza, Plato. Las pueden seguir trabajando.')).toBeInTheDocument()
    expect(kept.getByText('Adeuda octubre 2026: la deuda se mantiene.')).toBeInTheDocument()
    expect(kept.queryByText(/Ya pagó/)).not.toBeInTheDocument()
  })

  it('DI188_noCancelLinkAndTheNoticeComesBeforeTheAction', async () => {
    stubApi({ [DETAIL]: () => jsonResponse(200, withdrawalRequestDetail()), [PENDING]: emptyPendingItems })
    renderRequest()

    const button = await screen.findByRole('button', { name: 'Aplicar baja' })
    const notice = screen.getByText('Una baja no se rechaza: mientras esté pendiente, el alumno puede cancelarla.')
    expect(screen.queryByRole('link', { name: 'Cancelar' })).not.toBeInTheDocument()
    expect(notice.compareDocumentPosition(button) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
  })

  it('DI51_phoneIsATelLink', async () => {
    stubApi({ [DETAIL]: () => jsonResponse(200, withdrawalRequestDetail()), [PENDING]: emptyPendingItems })
    renderRequest()

    expect(await screen.findByRole('link', { name: 'Llamar a Lucía Pérez, 11 5555-0101' })).toHaveAttribute(
      'href',
      'tel:1155550101',
    )
    expect(screen.getByText('Pedida el 18 de nov de 2026')).toBeInTheDocument()
    expect(screen.getByText('Motivo: Me mudo de ciudad.')).toBeInTheDocument()
  })

  it('CU11_noReasonSaysSo', async () => {
    stubApi({
      [DETAIL]: () => jsonResponse(200, withdrawalRequestDetail({ reason: null })),
      [PENDING]: emptyPendingItems,
    })
    renderRequest()

    expect(await screen.findByText('No dejó un motivo.')).toBeInTheDocument()
  })

  it('RF21_applyAsksConfirmationThenReturnsToPendingWithNotice', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi({
      [DETAIL]: () => jsonResponse(200, withdrawalRequestDetail()),
      [APPLY]: () =>
        jsonResponse(200, {
          request: { id: 7, status: 'APPLIED', createdAt: '2026-11-18T15:00:00Z' },
          cancelled: { ...noCancelled, fixedBookings: 2, makeupBookings: 1, makeupRequests: 1 },
        }),
      [PENDING]: emptyPendingItems,
    })
    renderRequest()

    await user.click(await screen.findByRole('button', { name: 'Aplicar baja' }))
    const dialog = screen.getByRole('alertdialog', { name: '¿Aplicar la baja de Lucía Pérez?' })
    expect(dialog).toHaveTextContent(
      'Queda inactivo ahora: se libera su turno fijo, se cancelan sus próximas clases y se cancela su solicitud de recuperación. Para que vuelva, hay que reactivarlo.',
    )
    expect(requestsTo(fetchFn, APPLY)).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Sí, aplicar la baja' }))

    expect(await screen.findByRole('heading', { name: /Pendientes/, level: 1 })).toBeInTheDocument()
    expect(
      screen.getByText('Aplicamos la baja de Lucía Pérez.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver su ficha' })).toHaveAttribute('href', '/students/11')
    expect(requestsTo(fetchFn, APPLY)).toHaveLength(1)
  })

  it('RF21_statusConflictShownInPlace', async () => {
    const user = userEvent.setup()
    let applied = false
    stubApi({
      [DETAIL]: () =>
        jsonResponse(
          200,
          applied
            ? withdrawalRequestDetail({ status: 'CANCELLED', impact: null, resolvedAt: '2026-11-20T14:00:00Z' })
            : withdrawalRequestDetail(),
        ),
      [APPLY]: () => {
        applied = true
        return errorResponse(409, 'status_conflict', 'La solicitud de baja ya fue resuelta.')
      },
      [PENDING]: emptyPendingItems,
    })
    renderRequest()

    await user.click(await screen.findByRole('button', { name: 'Aplicar baja' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, aplicar la baja' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Error: La solicitud de baja ya fue resuelta.')
    await waitFor(() => expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument())
    expect(
      await screen.findByText('Esta solicitud ya no está pendiente: el alumno la canceló el 20 de nov de 2026.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent('La solicitud de baja ya fue resuelta.')
  })

  it('RN07_thereIsNoRejectButton', async () => {
    stubApi({ [DETAIL]: () => jsonResponse(200, withdrawalRequestDetail()), [PENDING]: emptyPendingItems })
    renderRequest()

    await screen.findByRole('button', { name: 'Aplicar baja' })
    expect(screen.queryByRole('button', { name: /Rechazar/ })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /Rechazar/ })).not.toBeInTheDocument()
    expect(
      screen.getByText('Una baja no se rechaza: mientras esté pendiente, el alumno puede cancelarla.'),
    ).toBeInTheDocument()
  })

  it.each([
    ['APPLIED', 'Esta solicitud ya no está pendiente: se aplicó el 20 de nov de 2026.'],
    ['CANCELLED', 'Esta solicitud ya no está pendiente: el alumno la canceló el 20 de nov de 2026.'],
  ])('DI169_notPendingShowsHowItEnded_%s', async (status, text) => {
    stubApi({
      [DETAIL]: () =>
        jsonResponse(200, withdrawalRequestDetail({ status, impact: null, resolvedAt: '2026-11-20T14:00:00Z' })),
      [PENDING]: emptyPendingItems,
    })
    renderRequest()

    expect(await screen.findByText(text)).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aplicar baja' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a Pendientes' })).toHaveAttribute('href', '/pending')
  })

  it('DI169_unknownRequestSaysSo', async () => {
    stubApi({ [DETAIL]: () => errorResponse(404, 'not_found', 'x'), [PENDING]: emptyPendingItems })
    renderRequest()

    expect(await screen.findByText('No encontramos esa solicitud.')).toBeInTheDocument()
  })

  it('RF21_offlineDisablesApplyWithTheReason', async () => {
    stubApi({ [DETAIL]: () => jsonResponse(200, withdrawalRequestDetail()), [PENDING]: emptyPendingItems })
    renderRequest()
    await screen.findByRole('button', { name: 'Aplicar baja' })

    act(() => onlineManager.setOnline(false))

    const button = await screen.findByRole('button', { name: 'Aplicar baja' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('Sin conexión: hace falta internet para aplicar la baja.')
  })
})

describe('WithdrawalRequestScreen: scheduled withdrawal (DI-187)', () => {
  it('DI187_listsWhatStaysAndSchedulesWithTheDateInTheNotice', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi({
      [DETAIL]: () => jsonResponse(200, withdrawalRequestDetail({ impact: scheduledImpact() })),
      [APPLY]: () =>
        jsonResponse(200, {
          request: { id: 7, status: 'APPLIED', createdAt: '2026-11-18T15:00:00Z' },
          cancelled: noCancelled,
          effectiveDate: '2026-12-01',
        }),
      [PENDING]: emptyPendingItems,
    })
    renderRequest()

    const kept = within(await screen.findByRole('region', { name: 'Sigue hasta el 30 de nov de 2026' }))
    expect(kept.getByText('Su solicitud de recuperación del 27 de nov de 2026 sigue abierta.')).toBeInTheDocument()
    expect(kept.getByText('Mar 24 de nov · 18:00 · Fija')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Aplicar baja' }))
    const dialog = screen.getByRole('alertdialog', {
      name: '¿Programar la baja de Lucía Pérez para el 1 de dic de 2026?',
    })
    await user.click(within(dialog).getByRole('button', { name: 'Sí, programar la baja' }))

    expect(
      await screen.findByText('Programamos la baja de Lucía Pérez para el 1 de dic de 2026.'),
    ).toBeInTheDocument()
    expect(requestsTo(fetchFn, APPLY)).toHaveLength(1)
  })

  it('DI187_aScheduledConflictOnApplyShowsItsText', async () => {
    const user = userEvent.setup()
    stubApi({
      [DETAIL]: () => jsonResponse(200, withdrawalRequestDetail()),
      [APPLY]: () => errorResponse(409, 'withdrawal_scheduled', 'otro texto'),
      [PENDING]: emptyPendingItems,
    })
    renderRequest()

    await user.click(await screen.findByRole('button', { name: 'Aplicar baja' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, aplicar la baja' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Error: Ya tiene la baja programada.')
  })
})

describe('withdrawal request route', () => {
  it('RF21_aStudentCannotOpenTheScreen', async () => {
    const fetchFn = stubStudentHome({
      'GET /api/v1/students/me/withdrawal-requests': () => jsonResponse(200, { canRequest: false, items: [] }),
    })
    renderApp({ role: 'STUDENT', path: PATH })

    expect(await screen.findByRole('heading', { name: 'Inicio', level: 1 })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/home')
    expectNoScreenCalls(fetchFn, [
      'GET /api/v1/students/me/home',
      'GET /api/v1/students/me/makeup-requests',
      'GET /api/v1/students/me/makeup-candidates',
      'GET /api/v1/students/me/withdrawal-requests',
    ])
  })

  it('RF21_anAssistantTeacherIsSentHome', async () => {
    stubTeacherHome()
    renderApp({ role: 'ASSISTANT_TEACHER', path: PATH })

    expect(await screen.findByRole('heading', { name: 'Hoy' })).toBeInTheDocument()
    expect(screen.getByTestId('location')).toHaveTextContent('/today')
  })
})
