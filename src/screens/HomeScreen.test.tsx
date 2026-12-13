import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager, QueryObserver } from '@tanstack/react-query'
import { makeupsKey } from '../api/makeups'
import { studentHome } from './homeFixtures'
import {
  createTestQueryClient,
  errorResponse,
  jsonResponse,
  renderApp,
  requestsTo,
  stubStudentHome,
} from '../test/utils'

const LIST = 'GET /api/v1/students/me/makeup-requests'
const ACCEPT = 'POST /api/v1/students/me/makeup-requests/7/accept'
const REJECT = 'POST /api/v1/students/me/makeup-requests/7/reject'
const WITHDRAWALS = 'GET /api/v1/students/me/withdrawal-requests'
const noWithdrawals = () => jsonResponse(200, { canRequest: false, items: [] })
const CANCEL = 'POST /api/v1/students/me/makeup-requests/7/cancel'

type Overrides = Record<string, unknown>

function makeupRequest(overrides: Overrides = {}) {
  return {
    id: 7,
    studentId: 1,
    status: 'PENDING',
    createdAt: '2026-10-30T12:00:00Z',
    original: { bookingId: 50, kind: 'ABSENCE', lessonDate: '2026-10-29' },
    target: { slotId: 3, lessonDate: '2026-11-10', startTime: '18:00' },
    proposed: null,
    expiresAt: null,
    closeReason: null,
    reason: null,
    makeupBookingId: null,
    ...overrides,
  }
}

function counterProposed(overrides: Overrides = {}) {
  return makeupRequest({
    status: 'COUNTER_PROPOSED',
    proposed: { slotId: 4, lessonDate: '2026-11-10', startTime: '18:00' },
    expiresAt: new Date(Date.now() + (23 * 60 + 12) * 60_000 + 30_000).toISOString(),
    ...overrides,
  })
}

afterEach(() => onlineManager.setOnline(true))

/** Another active make-up query that answers once and then never again: the refresh after an action cannot end. */
function clientWithARefreshThatNeverEnds() {
  const queryClient = createTestQueryClient()
  let reads = 0
  new QueryObserver(queryClient, {
    queryKey: [...makeupsKey, 'other-active-read'],
    queryFn: () => (reads++ === 0 ? Promise.resolve('ok') : new Promise<string>(() => {})),
  }).subscribe(() => {})
  return queryClient
}

describe('HomeScreen: Mis solicitudes', () => {
  it('RF47_cancelPendingAsksConfirmationAndCancels', async () => {
    const user = userEvent.setup()
    let cancelled = false
    const fetchFn = stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => jsonResponse(200, cancelled ? [makeupRequest({ status: 'CANCELLED', closeReason: 'CANCELLATION' })] : [makeupRequest()]),
      [CANCEL]: () => {
        cancelled = true
        return jsonResponse(200, makeupRequest({ status: 'CANCELLED', closeReason: 'CANCELLATION' }))
      },
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    expect(await screen.findByText('Pendiente')).toBeInTheDocument()
    expect(screen.getByText('Recuperación del jue 29 de oct')).toBeInTheDocument()
    expect(screen.getByText('Pedida para el mar 10 de nov, 18:00')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Cancelar solicitud' }))
    const dialog = screen.getByRole('alertdialog', { name: '¿Cancelar la solicitud?' })
    expect(requestsTo(fetchFn, CANCEL)).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Sí, cancelar' }))

    expect(await screen.findByText(/Solicitud cancelada/)).toBeInTheDocument()
    expect(requestsTo(fetchFn, CANCEL)).toHaveLength(1)
    expect(await screen.findByText('No tenés solicitudes abiertas.')).toBeInTheDocument()
  })

  it('DI48_rejectingACounterProposalAsksConfirmation', async () => {
    const user = userEvent.setup()
    const fetchFn = stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => jsonResponse(200, [counterProposed()]),
      [REJECT]: () => jsonResponse(200, makeupRequest({ status: 'REJECTED' })),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await user.click(await screen.findByRole('button', { name: 'Rechazar' }))
    expect(requestsTo(fetchFn, REJECT)).toHaveLength(0)
    const dialog = screen.getByRole('alertdialog', { name: '¿Rechazar la fecha propuesta?' })
    await user.click(within(dialog).getByRole('button', { name: 'Rechazar fecha' }))

    expect(await screen.findByText(/Solicitud rechazada/)).toBeInTheDocument()
    expect(requestsTo(fetchFn, REJECT)).toHaveLength(1)
  })

  it('RF44_acceptShowsApproved', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => jsonResponse(200, [counterProposed()]),
      [ACCEPT]: () =>
        jsonResponse(200, counterProposed({ status: 'APPROVED', expiresAt: null })),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await user.click(await screen.findByRole('button', { name: 'Aceptar' }))
    const dialog = screen.getByRole('alertdialog', { name: '¿Aceptás esta fecha?' })
    expect(dialog).toHaveTextContent('Recuperás tu clase del jueves 29 de octubre.')
    await user.click(within(dialog).getByRole('button', { name: 'Aceptar fecha' }))

    expect(
      await screen.findByText(/Recuperación aprobada. Te reservamos lugar el martes 10 de noviembre, 18:00./),
    ).toBeInTheDocument()
  })

  it('RF44_acceptShowsTheNoticeEvenIfTheListChangesBeforeOtherRefreshesEnd', async () => {
    const user = userEvent.setup()
    let accepted = false
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () =>
        jsonResponse(200, [accepted ? counterProposed({ status: 'APPROVED', expiresAt: null }) : counterProposed()]),
      [ACCEPT]: () => {
        accepted = true
        return jsonResponse(200, counterProposed({ status: 'APPROVED', expiresAt: null }))
      },
    })
    const queryClient = clientWithARefreshThatNeverEnds()
    renderApp({ role: 'STUDENT', path: '/home', queryClient })

    await user.click(await screen.findByRole('button', { name: 'Aceptar' }))
    await user.click(screen.getByRole('button', { name: 'Aceptar fecha' }))

    expect(await screen.findByText(/Recuperación aprobada. Te reservamos lugar/)).toBeInTheDocument()
  })

  it('RF44_statusConflictShowsTheNoticeEvenIfTheListChangesBeforeOtherRefreshesEnd', async () => {
    const user = userEvent.setup()
    let conflicted = false
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => jsonResponse(200, conflicted ? [] : [counterProposed()]),
      [ACCEPT]: () => {
        conflicted = true
        return errorResponse(409, 'status_conflict', 'x')
      },
    })
    const queryClient = clientWithARefreshThatNeverEnds()
    renderApp({ role: 'STUDENT', path: '/home', queryClient })

    await user.click(await screen.findByRole('button', { name: 'Aceptar' }))
    await user.click(screen.getByRole('button', { name: 'Aceptar fecha' }))

    expect(await screen.findByText('La solicitud cambió. Mirá su estado actual.')).toBeInTheDocument()
  })

  it('DI142_acceptOnAFullLessonShowsApproved', async () => {
    // The API books the student anyway when the lesson filled up (DI-142): the screen only reads the status.
    const user = userEvent.setup()
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => jsonResponse(200, [counterProposed()]),
      [ACCEPT]: () => jsonResponse(200, counterProposed({ status: 'APPROVED' })),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await user.click(await screen.findByRole('button', { name: 'Aceptar' }))
    await user.click(screen.getByRole('button', { name: 'Aceptar fecha' }))

    expect(await screen.findByText(/Recuperación aprobada/)).toBeInTheDocument()
    expect(screen.queryByText(/Error/)).not.toBeInTheDocument()
  })

  it('DI142_targetUnavailableShowsTheErrorAndCalendarioButton', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => jsonResponse(200, [counterProposed()]),
      [ACCEPT]: () =>
        jsonResponse(200, counterProposed({ status: 'CANCELLED', closeReason: 'TARGET_UNAVAILABLE' })),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await user.click(await screen.findByRole('button', { name: 'Aceptar' }))
    await user.click(screen.getByRole('button', { name: 'Aceptar fecha' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Error: Esa fecha ya no está disponible.')
    expect(within(alert).getByRole('link', { name: 'Ir a Calendario' })).toHaveAttribute('href', '/calendar?view=recuperar')
  })

  it('RN19_showsTheTimeLeftAndTheDeadline', async () => {
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals, [LIST]: () => jsonResponse(200, [counterProposed()]) })
    renderApp({ role: 'STUDENT', path: '/home' })

    expect(await screen.findByText('La docente propone: martes 10 de noviembre · 18:00')).toBeInTheDocument()
    expect(screen.getByText('Quedan 23 h 12 min para responder')).toBeInTheDocument()
    expect(screen.getByText(/^Vence (hoy|mañana|el .+) a las \d\d:\d\d$/)).toBeInTheDocument()
  })

  it('RN19_expiredOnTheClientHidesTheButtons', async () => {
    const fetchFn = stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => jsonResponse(200, [counterProposed({ expiresAt: new Date(Date.now() - 60_000).toISOString() })]),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    expect(await screen.findByText('Venció el plazo para responder.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Aceptar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Rechazar' })).not.toBeInTheDocument()
    await waitFor(() => expect(requestsTo(fetchFn, LIST).length).toBeGreaterThan(1))
  })

  it('RF44_counterProposalExpiredShowsItsText', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => jsonResponse(200, [counterProposed()]),
      [ACCEPT]: () => errorResponse(409, 'counter_proposal_expired', 'Venció.'),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await user.click(await screen.findByRole('button', { name: 'Aceptar' }))
    await user.click(screen.getByRole('button', { name: 'Aceptar fecha' }))

    expect(
      await screen.findByText(
        'Venció el plazo para responder. La solicitud se canceló sin usar tu recuperación del mes.',
      ),
    ).toBeInTheDocument()
  })

  it('DI52_acceptComesBeforeRejectInTheDom', async () => {
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals, [LIST]: () => jsonResponse(200, [counterProposed()]) })
    renderApp({ role: 'STUDENT', path: '/home' })

    await screen.findByRole('button', { name: 'Aceptar' })
    const names = screen.getAllByRole('button').map((button) => button.textContent)
    expect(names.indexOf('Aceptar')).toBeLessThan(names.indexOf('Rechazar'))
  })

  it('CP09_previousShowsVencio', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () =>
        jsonResponse(200, [makeupRequest({ id: 8, status: 'CANCELLED', closeReason: 'EXPIRED' })]),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await user.click(await screen.findByRole('button', { name: 'Anteriores (1)' }))
    expect(screen.getByText('Cancelada')).toBeInTheDocument()
    expect(screen.getByText('Motivo: venció. No usaste tu recuperación del mes.')).toBeInTheDocument()
  })

  it('DI153_previousShowsTheTeacherReasonAsPlainText', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () =>
        jsonResponse(200, [
          makeupRequest({ id: 8, status: 'REJECTED', closeReason: 'REJECTION', reason: '<b>Sin lugar</b>' }),
        ]),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await user.click(await screen.findByRole('button', { name: 'Anteriores (1)' }))
    expect(screen.getByText('Motivo: <b>Sin lugar</b>')).toBeInTheDocument()
  })

  it('RF44_previousApprovedShowsTheDateNewestFirst', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () =>
        jsonResponse(200, [
          makeupRequest({ id: 8, status: 'CANCELLED', closeReason: 'EXPIRED', createdAt: '2026-09-01T10:00:00Z' }),
          makeupRequest({ id: 9, status: 'APPROVED', createdAt: '2026-10-01T10:00:00Z' }),
        ]),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await user.click(await screen.findByRole('button', { name: 'Anteriores (2)' }))
    const items = screen.getAllByRole('listitem')
    expect(items[0]).toHaveTextContent('Aprobada')
    expect(items[0]).toHaveTextContent('Para el mar 10 de nov, 18:00')
    expect(items[1]).toHaveTextContent('Cancelada')
  })

  const CANDIDATES = 'GET /api/v1/students/me/makeup-candidates'
  const candidate = (bookingId: number) => ({
    bookingId,
    lessonDate: '2026-10-29',
    kind: 'ABSENCE',
    requestDeadline: '2026-11-30',
  })

  it('DI244_withoutOpenRequestAndWithAbsencesShowsTheRecoverHint', async () => {
    stubStudentHome({ [CANDIDATES]: () => jsonResponse(200, [candidate(50), candidate(51)]) })
    const { unmount } = renderApp({ role: 'STUDENT', path: '/home' })

    const link = await screen.findByRole('link', { name: /Tenés 2 clases para recuperar/ })
    expect(link).toHaveAttribute('href', '/calendar?view=recuperar')
    expect(screen.queryByText('No tenés solicitudes abiertas.')).not.toBeInTheDocument()
    unmount()

    stubStudentHome({ [CANDIDATES]: () => jsonResponse(200, [candidate(50)]) })
    renderApp({ role: 'STUDENT', path: '/home' })
    expect(await screen.findByRole('link', { name: /Tenés 1 clase para recuperar/ })).toBeInTheDocument()
  })

  it('DI244_hintSkipsAReservedRecovery', async () => {
    stubStudentHome({
      [CANDIDATES]: () =>
        jsonResponse(200, [candidate(50), { ...candidate(51), entitlementStatus: 'RESERVED' }]),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    expect(await screen.findByRole('link', { name: /Tenés 1 clase para recuperar/ })).toBeInTheDocument()
  })

  it('DI244_anOpenRequestHidesTheRecoverHint', async () => {
    stubStudentHome({
      [LIST]: () => jsonResponse(200, [makeupRequest()]),
      [CANDIDATES]: () => jsonResponse(200, [candidate(50)]),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await screen.findByText('Pendiente')
    expect(screen.queryByRole('link', { name: /para recuperar/ })).not.toBeInTheDocument()
  })

  it('DI244_withoutAbsencesKeepsTheEmptyText', async () => {
    stubStudentHome()
    renderApp({ role: 'STUDENT', path: '/home' })

    expect(await screen.findByText('No tenés solicitudes abiertas.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /para recuperar/ })).not.toBeInTheDocument()
  })

  it('DI244_whileTheCandidatesLoadNeitherTheEmptyTextNorTheRecoverRowShows', async () => {
    let arrive: (response: Response) => void = () => {}
    stubStudentHome({ [CANDIDATES]: () => new Promise<Response>((resolve) => (arrive = resolve)) })
    renderApp({ role: 'STUDENT', path: '/home' })

    await screen.findByRole('heading', { name: 'Mis solicitudes' })
    await waitFor(() => expect(screen.queryByText('Cargando tus solicitudes…')).not.toBeInTheDocument())
    expect(screen.queryByText('No tenés solicitudes abiertas.')).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /para recuperar/ })).not.toBeInTheDocument()

    arrive(jsonResponse(200, [candidate(50)]))
    expect(await screen.findByRole('link', { name: /Tenés 1 clase para recuperar/ })).toBeInTheDocument()
  })

  it('DI248_inArrearsHidesTheRecoverHint', async () => {
    stubStudentHome({
      'GET /api/v1/students/me/home': () =>
        jsonResponse(200, studentHome({ paymentStanding: 'IN_ARREARS', owedMonths: ['2026-10'] })),
      [CANDIDATES]: () => jsonResponse(200, [candidate(50), candidate(51)]),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    expect(await screen.findByText('No tenés solicitudes abiertas.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: /para recuperar/ })).not.toBeInTheDocument()
    expect(screen.getByRole('region', { name: 'Adeudás octubre 2026' })).toBeInTheDocument()
  })

  const WITHDRAWALS_ROUTE ='GET /api/v1/students/me/withdrawal-requests'

  it('DI246_aPendingWithdrawalShowsARowToMiPerfil', async () => {
    stubStudentHome({
      [WITHDRAWALS_ROUTE]: () =>
        jsonResponse(200, {
          canRequest: false,
          items: [{ id: 5, status: 'PENDING', createdAt: '2026-11-18T15:00:00Z' }],
        }),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    const row = await screen.findByRole('link', { name: /Pediste la baja\. Está pendiente\./ })
    expect(row).toHaveAttribute('href', '/home/profile')
    expect(row).toHaveTextContent('Mi perfil')
  })

  it('DI246_aScheduledWithdrawalShowsItsDateAndLinksToMiPerfil', async () => {
    stubStudentHome({
      [WITHDRAWALS_ROUTE]: () =>
        jsonResponse(200, { canRequest: false, items: [], withdrawalEffectiveDate: '2026-12-01' }),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    const row = await screen.findByRole('link', { name: /Baja programada para el 1 de dic de 2026/ })
    expect(row).toHaveAttribute('href', '/home/profile')
  })

  it('DI246_withoutWithdrawalThereIsNoRow', async () => {
    stubStudentHome()
    renderApp({ role: 'STUDENT', path: '/home' })

    await screen.findByText('No tenés solicitudes abiertas.')
    expect(screen.queryByRole('link', { name: /Baja|Pediste la baja/ })).not.toBeInTheDocument()
  })

  it('CU21_emptyText', async () => {
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals, [LIST]: () => jsonResponse(200, []) })
    renderApp({ role: 'STUDENT', path: '/home' })

    expect(await screen.findByRole('heading', { name: 'Mis solicitudes', level: 2 })).toBeInTheDocument()
    expect(await screen.findByText('No tenés solicitudes abiertas.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Anteriores/ })).not.toBeInTheDocument()
  })

  it('RF44_loadingShowsTextFirst', async () => {
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals, [LIST]: () => new Promise<Response>(() => {}) })
    renderApp({ role: 'STUDENT', path: '/home' })

    expect(await screen.findByText('Cargando tus solicitudes…')).toBeInTheDocument()
  })

  it('RF44_errorShowsTheWordErrorAndReintentarReads', async () => {
    const user = userEvent.setup()
    let fail = true
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => (fail ? errorResponse(500, 'internal', 'x') : jsonResponse(200, [])),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    expect(await screen.findByText('No pudimos cargar tus solicitudes')).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('No tenés solicitudes abiertas.')).toBeInTheDocument()
  })

  it('RF47_offlineShowsTheReasonInsteadOfTheButton', async () => {
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals, [LIST]: () => jsonResponse(200, [makeupRequest()]) })
    renderApp({ role: 'STUDENT', path: '/home' })

    await screen.findByText('Pendiente')
    act(() => onlineManager.setOnline(false))

    expect(await screen.findByText('Sin conexión: conectate para cancelar la solicitud.')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancelar solicitud' })).toHaveAttribute('aria-disabled', 'true')
  })
})


describe('HomeScreen: Mis solicitudes of an exceptional make-up (DI-218, DI-242)', () => {
  const original = { bookingId: 50, kind: 'EXCEPTIONAL', lessonDate: '2026-10-29' }
  const exceptional = (overrides: Overrides = {}) => makeupRequest({ original, ...overrides })
  const exceptionalCounter = (overrides: Overrides = {}) => counterProposed({ original, ...overrides })

  it('DI218_theTitleNamesTheExceptionalMakeup', async () => {
    stubStudentHome({ [WITHDRAWALS]: noWithdrawals, [LIST]: () => jsonResponse(200, [exceptional()]) })
    renderApp({ role: 'STUDENT', path: '/home' })

    expect(await screen.findByText('Recuperación excepcional del jue 29 de oct')).toBeInTheDocument()
  })

  it('DI242_cancellingSaysNothingAboutTheMonthlyRight', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => jsonResponse(200, [exceptional()]),
      [CANCEL]: () => jsonResponse(200, exceptional({ status: 'CANCELLED', closeReason: 'CANCELLATION' })),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await user.click(await screen.findByRole('button', { name: 'Cancelar solicitud' }))
    const dialog = screen.getByRole('alertdialog', { name: '¿Cancelar la solicitud?' })
    expect(dialog).toHaveTextContent('Podés pedir otra cuando quieras.')
    expect(dialog).not.toHaveTextContent('recuperación del mes')
    await user.click(within(dialog).getByRole('button', { name: 'Sí, cancelar' }))

    expect(await screen.findByText('Solicitud cancelada.')).toBeInTheDocument()
  })

  it('DI242_rejectingTheCounterProposalSaysNothingAboutTheMonthlyRight', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => jsonResponse(200, [exceptionalCounter()]),
      [REJECT]: () => jsonResponse(200, exceptional({ status: 'REJECTED' })),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await user.click(await screen.findByRole('button', { name: 'Rechazar' }))
    const dialog = screen.getByRole('alertdialog', { name: '¿Rechazar la fecha propuesta?' })
    expect(dialog).toHaveTextContent('La solicitud queda Rechazada. Podés pedir otra desde Calendario.')
    expect(dialog).not.toHaveTextContent('recuperación del mes')
    await user.click(within(dialog).getByRole('button', { name: 'Rechazar fecha' }))

    expect(await screen.findByText('Solicitud rechazada.')).toBeInTheDocument()
  })

  it('DI242_aTargetThatIsNoLongerAvailableSaysNothingAboutTheMonthlyRight', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => jsonResponse(200, [exceptionalCounter()]),
      [ACCEPT]: () =>
        jsonResponse(200, exceptionalCounter({ status: 'CANCELLED', closeReason: 'TARGET_UNAVAILABLE' })),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await user.click(await screen.findByRole('button', { name: 'Aceptar' }))
    await user.click(screen.getByRole('button', { name: 'Aceptar fecha' }))

    expect(
      await screen.findByText(
        'Esa fecha ya no está disponible. La clase propuesta ya no se puede usar. La solicitud se canceló. Pedí otra desde Calendario.',
      ),
    ).toBeInTheDocument()
  })

  it('DI242_anExpiredCounterProposalSaysNothingAboutTheMonthlyRight', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => jsonResponse(200, [exceptionalCounter()]),
      [ACCEPT]: () => errorResponse(409, 'counter_proposal_expired', 'Venció.'),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await user.click(await screen.findByRole('button', { name: 'Aceptar' }))
    await user.click(screen.getByRole('button', { name: 'Aceptar fecha' }))

    expect(
      await screen.findByText('Venció el plazo para responder. La solicitud se canceló.'),
    ).toBeInTheDocument()
  })

  it('DI242_aPreviousExpiredRequestJustSaysItExpired', async () => {
    const user = userEvent.setup()
    stubStudentHome({
      [WITHDRAWALS]: noWithdrawals,
      [LIST]: () => jsonResponse(200, [exceptional({ id: 8, status: 'CANCELLED', closeReason: 'EXPIRED' })]),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    await user.click(await screen.findByRole('button', { name: 'Anteriores (1)' }))
    expect(screen.getByText('Recuperación excepcional del jue 29 de oct')).toBeInTheDocument()
    expect(screen.getByText('Motivo: venció.')).toBeInTheDocument()
  })
})


describe('HomeScreen: the student Inicio (CU-21, DI-244, DI-245)', () => {
  const homeRoute = (body: ReturnType<typeof studentHome>) => ({
    'GET /api/v1/students/me/home': () => jsonResponse(200, body),
  })

  it('CU21_showsTheNextLesson', async () => {
    stubStudentHome()
    renderApp({ role: 'STUDENT', path: '/home' })

    const lesson = within(await screen.findByRole('region', { name: 'Próxima clase' }))
    expect(await lesson.findByText('Jueves 5 de noviembre')).toBeInTheDocument()
    expect(lesson.getByText('18:00 a 20:00 · Fija · Prevista')).toBeInTheDocument()
    expect(lesson.queryByRole('button')).not.toBeInTheDocument()
    expect(lesson.getByRole('link', { name: 'Ver calendario' })).toHaveAttribute('href', '/calendar')
  })

  it('CU21_2a_withoutNextLessonSaysSo', async () => {
    stubStudentHome(homeRoute(studentHome({ nextLesson: null })))
    renderApp({ role: 'STUDENT', path: '/home' })

    expect(await screen.findByText('Todavía no tenés clases asignadas.')).toBeInTheDocument()
    expect(screen.getByText('Consultá con el taller.')).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Ver calendario' })).not.toBeInTheDocument()
  })

  it('DI245_inArrearsShowsTheBannerWithTheMonthsAndVerMisPagos', async () => {
    stubStudentHome(
      homeRoute(studentHome({ paymentStanding: 'IN_ARREARS', owedMonths: ['2026-09', '2026-10'] })),
    )
    renderApp({ role: 'STUDENT', path: '/home' })

    const debt = within(await screen.findByRole('region', { name: 'Adeudás septiembre 2026 y octubre 2026' }))
    expect(debt.getByText('Mientras adeudes no podés pedir recuperaciones.')).toBeInTheDocument()
    expect(debt.getByRole('link', { name: 'Ver mis pagos' })).toHaveAttribute('href', '/payments')
  })

  it('DI245_upToDateShowsNoPaymentBlock', async () => {
    stubStudentHome()
    renderApp({ role: 'STUDENT', path: '/home' })

    await screen.findByText('Jueves 5 de noviembre')
    expect(screen.queryByText('Al día')).not.toBeInTheDocument()
    expect(screen.queryByText(/Adeudás/)).not.toBeInTheDocument()
  })

  it('DI174_withoutStandingThereIsNoPaymentBlock', async () => {
    stubStudentHome(homeRoute(studentHome({ paymentStanding: null })))
    renderApp({ role: 'STUDENT', path: '/home' })

    await screen.findByText('Jueves 5 de noviembre')
    expect(screen.queryByText(/Adeudás/)).not.toBeInTheDocument()
    expect(screen.queryByText('Al día')).not.toBeInTheDocument()
  })

  it('DI244_inicioHasNoPiecesNorWithdrawal', async () => {
    stubStudentHome()
    renderApp({ role: 'STUDENT', path: '/home' })

    await screen.findByText('Jueves 5 de noviembre')
    await screen.findByText('No tenés solicitudes abiertas.')
    expect(screen.queryByRole('heading', { name: 'Mis piezas' })).not.toBeInTheDocument()
    expect(screen.queryByText('Baja del taller')).not.toBeInTheDocument()
    expect(screen.queryByText('Solicitar baja')).not.toBeInTheDocument()
  })

  it('DI244_blocksFollowTheOrder', async () => {
    stubStudentHome()
    renderApp({ role: 'STUDENT', path: '/home' })

    await screen.findByText('Jueves 5 de noviembre')
    await screen.findByText('No tenés solicitudes abiertas.')
    const names = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    expect(names).toEqual(['Próxima clase', 'Mis solicitudes'])
  })

  it('DI244_blocksFollowTheOrderWithArrears', async () => {
    stubStudentHome(homeRoute(studentHome({ paymentStanding: 'IN_ARREARS', owedMonths: ['2026-10'] })))
    renderApp({ role: 'STUDENT', path: '/home' })

    await screen.findByText('Jueves 5 de noviembre')
    await screen.findByText('No tenés solicitudes abiertas.')
    const names = screen.getAllByRole('heading', { level: 2 }).map((heading) => heading.textContent)
    expect(names).toEqual(['Adeudás octubre 2026', 'Próxima clase', 'Mis solicitudes'])
  })

  it('CU21_loadingShowsTextFirst', async () => {
    stubStudentHome({ 'GET /api/v1/students/me/home': () => new Promise<Response>(() => {}) })
    renderApp({ role: 'STUDENT', path: '/home' })

    expect(await screen.findByText('Cargando tu inicio…')).toBeInTheDocument()
    expect(screen.queryByText(/Adeudás/)).not.toBeInTheDocument()
  })

  it('CU21_homeErrorKeepsMisSolicitudes', async () => {
    const user = userEvent.setup()
    let fail = true
    stubStudentHome({
      'GET /api/v1/students/me/home': () =>
        fail ? errorResponse(500, 'internal_error', 'x') : jsonResponse(200, studentHome()),
    })
    renderApp({ role: 'STUDENT', path: '/home' })

    expect(await screen.findByText('No pudimos cargar tu inicio')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Mis solicitudes', level: 2 })).toBeInTheDocument()
    fail = false
    await user.click(screen.getByRole('button', { name: 'Reintentar' }))
    expect(await screen.findByText('Jueves 5 de noviembre')).toBeInTheDocument()
  })
})
