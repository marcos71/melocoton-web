import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { errorResponse, expectNoScreenCalls, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'
import {
  brunoProfile,
  lesson,
  lucasProfile,
  luciaProfile,
  luisProfile,
  tuesdaySlot,
} from '../test/students'

const SLOTS = 'GET /api/v1/slots'

beforeEach(() => {
  // 12:00 in the workshop on Friday 20 November 2026.
  vi.useFakeTimers({ toFake: ['Date'] })
  vi.setSystemTime(new Date('2026-11-20T15:00:00Z'))
})

afterEach(() => {
  vi.useRealTimers()
})

function renderProfile(id: number, options: { state?: unknown } = {}) {
  return renderApp({ role: 'LEAD_TEACHER', path: `/students/${id}`, state: options.state })
}

function profileRoute(id: number, body: unknown) {
  return { [`GET /api/v1/students/${id}`]: () => jsonResponse(200, body) }
}

describe('StudentProfileScreen: monthly student', () => {
  it('RF04_showsALoadingTextWhileLoading', async () => {
    stubApi({ 'GET /api/v1/students/11': () => new Promise<Response>(() => {}) })
    renderProfile(11)

    expect(await screen.findByText('Cargando ficha…')).toBeInTheDocument()
  })

  it('RF04_showsTheDataTheFixedSlotAndTheUpcomingClasses', async () => {
    const fetchFn = stubApi(profileRoute(11, luciaProfile))
    renderProfile(11)

    const heading = await screen.findByRole('heading', { name: 'Lucía Pérez' })
    expect(heading).toHaveFocus()
    expect(screen.getByText('Activo')).toBeInTheDocument()
    const data = screen.getByRole('region', { name: 'Datos' })
    expect(within(data).getByText('Mensual')).toBeInTheDocument()
    expect(within(data).getByText('2 de nov de 2026')).toBeInTheDocument()
    expect(within(data).getByText('lucia@ejemplo.com')).toBeInTheDocument()
    expect(
      within(data).getByRole('link', { name: 'Llamar a Lucía Pérez, 11 5555-0101' }),
    ).toHaveAttribute('href', 'tel:1155550101')
    expect(within(data).getByRole('link', { name: 'Editar datos' })).toHaveAttribute(
      'href',
      '/students/11/edit',
    )
    const fixed = screen.getByRole('region', { name: 'Turno fijo' })
    expect(within(fixed).getByText('Martes 18:00 a 20:00')).toBeInTheDocument()
    expect(within(fixed).getByRole('link', { name: 'Cambiar turno fijo' })).toHaveAttribute(
      'href',
      '/students/11/fixed-slot',
    )
    const lessons = screen.getByRole('region', { name: 'Próximas clases' })
    const items = within(lessons).getAllByRole('listitem')
    expect(items).toHaveLength(2)
    expect(items[0]).toHaveTextContent('Mar 24 de nov · 18:00 a 20:00')
    expect(items[0]).toHaveTextContent('Fija')
    expect(items[1]).toHaveTextContent('Mar 1 de dic · 18:00 a 20:00')
    // A monthly student is not offered a drop-in class, and nothing can be cancelled.
    expect(screen.queryByRole('link', { name: 'Anotar clase suelta' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cancelar/ })).not.toBeInTheDocument()
    // It does not ask for the slots when the student already has one.
    expect(requestsTo(fetchFn, SLOTS)).toHaveLength(0)
  })

  it('RF08_withoutAFixedSlotTheNextThingToDoIsAssigningOne', async () => {
    stubApi({ ...profileRoute(12, luisProfile), [SLOTS]: () => jsonResponse(200, [tuesdaySlot]) })
    renderProfile(12)

    await screen.findByRole('heading', { name: 'Luis Gómez' })
    expect(screen.getByText('Todavía no tiene turno fijo.').tagName).toBe('STRONG')
    expect(await screen.findByRole('link', { name: 'Asignar turno fijo' })).toHaveAttribute(
      'href',
      '/students/12/fixed-slot',
    )
    expect(
      screen.getByText('No tiene clases próximas. Asignale un turno fijo para generarlas.'),
    ).toBeInTheDocument()
  })

  it('RF08_whenThereAreNoActiveSlotsAssigningIsUnavailableWithTheReasonAndALinkToSlots', async () => {
    stubApi({ ...profileRoute(12, luisProfile), [SLOTS]: () => jsonResponse(200, []) })
    renderProfile(12)

    const button = await screen.findByRole('button', { name: 'Asignar turno fijo' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('Todavía no hay turnos. Crealos en Turnos.')
    expect(screen.queryByRole('link', { name: 'Asignar turno fijo' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ir a Turnos' })).toHaveAttribute('href', '/slots')
  })

  it('RF08_withAFixedSlotButNoClassesItSaysSo', async () => {
    stubApi(profileRoute(11, { ...luciaProfile, upcomingLessons: [] }))
    renderProfile(11)

    expect(await screen.findByText('No tiene clases próximas.')).toBeInTheDocument()
  })

  it('RF46_anInactiveStudentWithoutAFixedSlotIsNotToldToAssignOne', async () => {
    stubApi(profileRoute(14, brunoProfile))
    renderProfile(14)

    expect(await screen.findByText('No tiene clases próximas.')).toBeInTheDocument()
    expect(screen.queryByText(/Asignale un turno fijo para generarlas/)).not.toBeInTheDocument()
  })

  it('RF05_anInactiveStudentShowsTheReasonInsteadOfTheActionsButCanBeEdited', async () => {
    stubApi(profileRoute(14, brunoProfile))
    renderProfile(14)

    await screen.findByRole('heading', { name: 'Bruno Ríos' })
    expect(screen.getByText('Inactivo')).toBeInTheDocument()
    const assign = screen.getByRole('button', { name: 'Asignar turno fijo' })
    expect(assign).toHaveAttribute('aria-disabled', 'true')
    expect(assign).toHaveAccessibleDescription(
      'El alumno está inactivo: no se le asignan turnos ni clases.',
    )
    expect(screen.getByRole('link', { name: 'Editar datos' })).toBeInTheDocument()
  })

  it('RF05_anInactiveMonthlyStudentWithASlotCannotChangeIt', async () => {
    stubApi(profileRoute(14, { ...brunoProfile, fixedSlot: luciaProfile.fixedSlot }))
    renderProfile(14)

    const change = await screen.findByRole('button', { name: 'Cambiar turno fijo' })
    expect(change).toHaveAttribute('aria-disabled', 'true')
    expect(screen.queryByRole('link', { name: 'Cambiar turno fijo' })).not.toBeInTheDocument()
  })

  it('RF04_showsOnlySixClassesAndUnfoldsTheRestWithTheButton', async () => {
    const eight = Array.from({ length: 8 }, (_, i) =>
      lesson(300 + i, `2026-12-${String(i + 1).padStart(2, '0')}`, 'FIXED'),
    )
    stubApi(profileRoute(11, { ...luciaProfile, upcomingLessons: eight }))
    renderProfile(11)
    const lessons = await screen.findByRole('region', { name: 'Próximas clases' })
    expect(within(lessons).getAllByRole('listitem')).toHaveLength(6)

    const toggle = screen.getByRole('button', { name: 'Ver las 8 clases' })
    expect(toggle).toHaveAttribute('aria-expanded', 'false')
    await userEvent.click(toggle)

    expect(within(lessons).getAllByRole('listitem')).toHaveLength(8)
    expect(screen.getByRole('button', { name: 'Ver menos clases' })).toHaveAttribute(
      'aria-expanded',
      'true',
    )
  })

  it('RF04_withSixClassesOrFewerThereIsNoUnfoldButton', async () => {
    stubApi(profileRoute(11, luciaProfile))
    renderProfile(11)
    await screen.findByRole('heading', { name: 'Lucía Pérez' })

    expect(screen.queryByRole('button', { name: /Ver las/ })).not.toBeInTheDocument()
  })

  it('DI57_seeTheirPiecesOpensPiecesFilteredByTheStudent', async () => {
    stubApi({
      ...profileRoute(11, luciaProfile),
      'GET /api/v1/pieces': () => jsonResponse(200, { items: [], nextCursor: null }),
      'GET /api/v1/students/directory': () => jsonResponse(200, []),
    })
    renderProfile(11)

    await userEvent.click(await screen.findByRole('link', { name: 'Ver sus piezas' }))

    expect(screen.getByTestId('location')).toHaveTextContent('/pieces?student=11')
  })
})

describe('StudentProfileScreen: make-up buttons (T-a)', () => {
  it('CU07_monthlyFileLinksToCalendarAndRequest', async () => {
    stubApi(profileRoute(11, luciaProfile))
    renderProfile(11)

    await screen.findByRole('heading', { name: 'Lucía Pérez' })
    const lessons = screen.getByRole('region', { name: 'Próximas clases' })
    expect(within(lessons).getByRole('link', { name: 'Ver calendario' })).toHaveAttribute(
      'href',
      '/students/11/calendar',
    )
    expect(within(lessons).getByRole('link', { name: 'Pedir recuperación' })).toHaveAttribute(
      'href',
      '/students/11/makeup',
    )
  })

  it('CU07_inactiveStudentRequestIsInactiveWithReason', async () => {
    stubApi(profileRoute(14, brunoProfile))
    renderProfile(14)

    await screen.findByRole('heading', { name: 'Bruno Ríos' })
    const request = screen.getByRole('button', { name: 'Pedir recuperación' })
    expect(request).toHaveAttribute('aria-disabled', 'true')
    expect(request).toHaveAccessibleDescription(
      'El alumno está inactivo: no se le asignan turnos ni clases.',
    )
    expect(screen.queryByRole('link', { name: 'Pedir recuperación' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver calendario' })).toHaveAttribute('href', '/students/14/calendar')
  })

  it('CU07_dropInFileHasNoMakeupButtons', async () => {
    stubApi(profileRoute(13, lucasProfile))
    renderProfile(13)

    await screen.findByRole('heading', { name: 'Lucas Díaz' })
    expect(screen.queryByText('Pedir recuperación')).not.toBeInTheDocument()
    expect(screen.queryByText('Ver calendario')).not.toBeInTheDocument()
  })
})

describe('StudentProfileScreen: drop-in student', () => {
  it('RF09_showsNoFixedSlotSectionAndOffersToBookADropInClass', async () => {
    stubApi(profileRoute(13, lucasProfile))
    renderProfile(13)

    await screen.findByRole('heading', { name: 'Lucas Díaz' })
    expect(screen.queryByRole('region', { name: 'Turno fijo' })).not.toBeInTheDocument()
    expect(screen.queryByText('Ingreso')).not.toBeInTheDocument()
    expect(screen.getByText('Clase suelta', { selector: 'dd' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Anotar clase suelta' })).toHaveAttribute(
      'href',
      '/students/13/drop-in/new',
    )
    const item = within(screen.getByRole('region', { name: 'Próximas clases' })).getByRole('listitem')
    expect(item).toHaveTextContent('Jue 26 de nov · 10:00 a 12:00')
    expect(item).toHaveTextContent('Suelta')
    expect(
      within(item).getByRole('button', {
        name: 'Cancelar la clase suelta del jueves 26 de noviembre, 10:00',
      }),
    ).toBeInTheDocument()
  })

  it('RF09_withoutBookedClassesItSaysSo', async () => {
    stubApi(profileRoute(13, { ...lucasProfile, upcomingLessons: [] }))
    renderProfile(13)

    expect(await screen.findByText('No tiene clases sueltas anotadas.')).toBeInTheDocument()
  })

  it('RF09_anInactiveDropInStudentCannotBookAndHasNoCancelButtons', async () => {
    stubApi(profileRoute(13, { ...lucasProfile, active: false }))
    renderProfile(13)

    const book = await screen.findByRole('button', { name: 'Anotar clase suelta' })
    expect(book).toHaveAttribute('aria-disabled', 'true')
    expect(book).toHaveAccessibleDescription(
      'El alumno está inactivo: no se le asignan turnos ni clases.',
    )
    expect(screen.queryByRole('link', { name: 'Anotar clase suelta' })).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cancelar la clase suelta/ })).not.toBeInTheDocument()
  })

  it('RF11_aDropInClassThatAlreadyStartedCannotBeCancelledAndSaysSo', async () => {
    // 14:00 in the workshop on the 26th: the 10:00 class started.
    vi.setSystemTime(new Date('2026-11-26T17:00:00Z'))
    stubApi(profileRoute(13, lucasProfile))
    renderProfile(13)

    expect(await screen.findByText('Ya empezó: no se puede cancelar.')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Cancelar la clase suelta/ })).not.toBeInTheDocument()
  })
})

describe('StudentProfileScreen: cancel a drop-in class', () => {
  const CANCEL = 'POST /api/v1/students/13/drop-in-bookings/201/cancel'
  const PROFILE = 'GET /api/v1/students/13'

  async function openDialog() {
    await userEvent.click(
      await screen.findByRole('button', {
        name: 'Cancelar la clase suelta del jueves 26 de noviembre, 10:00',
      }),
    )
    return screen.getByRole('alertdialog')
  }

  it('CU04_C1_askForConfirmationWithASpecificSafeOptionAndSendsNothingOnVolver', async () => {
    const fetchFn = stubApi(profileRoute(13, lucasProfile))
    renderProfile(13)

    const dialog = await openDialog()

    expect(dialog).toHaveAccessibleName('¿Cancelar la clase suelta del jueves 26 de noviembre, 10:00?')
    expect(dialog).toHaveAccessibleDescription(
      'Se libera el lugar. No genera recuperación y, si la pagó, el pago no cambia.',
    )
    expect(within(dialog).getByRole('button', { name: 'Volver' })).toHaveFocus()
    const labels = within(dialog).getAllByRole('button').map((b) => b.textContent)
    expect(labels).toEqual(['Volver', 'Cancelar clase'])

    await userEvent.click(within(dialog).getByRole('button', { name: 'Volver' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(requestsTo(fetchFn, CANCEL)).toHaveLength(0)
  })

  it('CU04_C1_confirmingCancelsTheClassRefreshesTheProfileAndShowsTheNotice', async () => {
    let cancelled = false
    const fetchFn = stubApi({
      [PROFILE]: () =>
        jsonResponse(200, cancelled ? { ...lucasProfile, upcomingLessons: [] } : lucasProfile),
      [CANCEL]: () => {
        cancelled = true
        return jsonResponse(200, {
          id: 201,
          lessonDate: '2026-11-26',
          slotId: 5,
          status: 'CANCELLED',
          type: 'DROP_IN',
        })
      },
    })
    renderProfile(13)
    const dialog = await openDialog()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar clase' }))

    expect(await screen.findByRole('status')).toHaveTextContent(
      'Listo: Cancelamos la clase del Jue 26 de nov.',
    )
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(await screen.findByText('No tiene clases sueltas anotadas.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Próximas clases' })).toHaveFocus()
    expect(requestsTo(fetchFn, CANCEL)).toHaveLength(1)
    expect(requestsTo(fetchFn, PROFILE)).toHaveLength(2)
  })

  it('CU04_C1_theConfirmButtonSaysCancelandoWhileSending', async () => {
    stubApi({ ...profileRoute(13, lucasProfile), [CANCEL]: () => new Promise<Response>(() => {}) })
    renderProfile(13)
    const dialog = await openDialog()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar clase' }))

    expect(await within(dialog).findByRole('button', { name: 'Cancelando…' })).toBeDisabled()
  })

  it.each([
    ['lesson_already_started', 409, 'La clase ya empezó, así que no se puede cancelar.'],
    ['status_conflict', 409, 'La clase ya no está prevista, así que no se puede cancelar.'],
    ['not_found', 404, 'No encontramos esa clase. Actualizamos la lista.'],
  ])('CU04_C1_%sShowsItsTextAboveTheClassesAndRefreshesTheProfile', async (code, status, text) => {
    const fetchFn = stubApi({
      ...profileRoute(13, lucasProfile),
      [CANCEL]: () => errorResponse(status, code, 'Mensaje de la API.'),
    })
    renderProfile(13)
    const dialog = await openDialog()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar clase' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(`Error: ${text}`)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    // The alert comes before the "Próximas clases" title.
    const title = screen.getByRole('heading', { name: 'Próximas clases' })
    expect(alert.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    await waitFor(() => expect(requestsTo(fetchFn, PROFILE)).toHaveLength(2))
  })

  it('CU04_C1_withoutConnectionTheErrorSaysNothingChangedAndIsNotRetried', async () => {
    const fetchFn = stubApi({
      ...profileRoute(13, lucasProfile),
      [CANCEL]: () => Promise.reject(new TypeError('offline')),
    })
    renderProfile(13)
    const dialog = await openDialog()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar clase' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'No pudimos conectar. Revisá tu conexión e intentá de nuevo. No se guardó nada.',
    )
    expect(requestsTo(fetchFn, CANCEL)).toHaveLength(1)
  })

  it('CU04_C1_aServerFailureShowsTheGenericText', async () => {
    stubApi({
      ...profileRoute(13, lucasProfile),
      [CANCEL]: () => errorResponse(500, 'internal_error', 'boom'),
    })
    renderProfile(13)
    const dialog = await openDialog()

    await userEvent.click(within(dialog).getByRole('button', { name: 'Cancelar clase' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Algo falló en la API. Probá de nuevo en un rato.',
    )
  })
})

describe('StudentProfileScreen: states', () => {
  it('RF04_aMissingStudentShowsTheErrorWithoutRetryAndALinkBack', async () => {
    const fetchFn = stubApi({
      'GET /api/v1/students/99': () => errorResponse(404, 'not_found', 'No existe ese alumno.'),
    })
    renderProfile(99)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Error: No encontramos a este alumno.')
    expect(screen.queryByRole('button', { name: 'Reintentar' })).not.toBeInTheDocument()
    expect(within(screen.getByRole('main')).getByRole('link', { name: 'Volver a Alumnos' })).toHaveAttribute('href', '/students')
    expect(requestsTo(fetchFn, 'GET /api/v1/students/99')).toHaveLength(1)
  })

  it('RF04_anIdThatIsNotANumberIsNotFoundWithoutAskingTheApi', async () => {
    const fetchFn = stubApi({})
    renderApp({ role: 'LEAD_TEACHER', path: '/students/abc' })

    expect(await screen.findByRole('alert')).toHaveTextContent('No encontramos a este alumno.')
    expectNoScreenCalls(fetchFn)
  })

  it('RF04_aFailedReadShowsTheErrorAndRecoversOnRetry', async () => {
    let up = false
    const fetchFn = stubApi({
      'GET /api/v1/students/11': () =>
        up ? jsonResponse(200, luciaProfile) : errorResponse(503, 'unavailable', 'Caída.'),
    })
    renderProfile(11)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('No se pudo cargar la ficha.')
    expect(alert).toHaveTextContent('Algo falló en la API. Probá de nuevo en un rato.')
    expect(requestsTo(fetchFn, 'GET /api/v1/students/11')).toHaveLength(2)

    up = true
    await userEvent.click(screen.getByRole('button', { name: 'Reintentar' }))

    expect(await screen.findByRole('heading', { name: 'Lucía Pérez' })).toBeInTheDocument()
  })

  it('RF04_aNoticeFromThePreviousScreenIsShownAndCanBeClosed', async () => {
    stubApi(profileRoute(11, luciaProfile))
    renderProfile(11, { state: { notice: { kind: 'success', text: 'Guardamos los cambios.' } } })

    await screen.findByRole('heading', { name: 'Lucía Pérez' })
    expect(screen.getByRole('status')).toHaveTextContent('Listo: Guardamos los cambios.')

    await userEvent.click(screen.getByRole('button', { name: 'Cerrar aviso' }))

    expect(screen.queryByText(/Guardamos los cambios/)).not.toBeInTheDocument()
  })

  it('RF04_theBackLinkReturnsToTheListWithItsFilters', async () => {
    stubApi(profileRoute(11, luciaProfile))
    renderProfile(11, { state: { from: '/students?status=all&q=lu' } })

    await screen.findByRole('heading', { name: 'Lucía Pérez' })
    const back = screen.getByRole('link', { name: 'Volver a Alumnos' })
    expect(back).toHaveAttribute('href', '/students?status=all&q=lu')
  })

  it('RF04_withoutASavedListTheBackLinkGoesToTheList', async () => {
    stubApi(profileRoute(11, luciaProfile))
    renderProfile(11)

    await screen.findByRole('heading', { name: 'Lucía Pérez' })
    expect(screen.getByRole('link', { name: 'Volver a Alumnos' })).toHaveAttribute(
      'href',
      '/students',
    )
  })

  it('RF04_theSubscreensKeepTheListUrlInTheirLinks', async () => {
    stubApi(profileRoute(11, luciaProfile))
    renderProfile(11, { state: { from: '/students?q=lu' } })

    await screen.findByRole('heading', { name: 'Lucía Pérez' })
    await userEvent.click(screen.getByRole('link', { name: 'Editar datos' }))

    expect(await screen.findByRole('heading', { name: 'Editar datos' })).toBeInTheDocument()
    await userEvent.click(screen.getByRole('link', { name: 'Volver a Ficha' }))

    await screen.findByRole('heading', { name: 'Lucía Pérez' })
    expect(screen.getByRole('link', { name: 'Volver a Alumnos' })).toHaveAttribute(
      'href',
      '/students?q=lu',
    )
  })
})

describe('StudentProfileScreen: Pagos section (DI-131)', () => {
  it('DI131_aMonthlyStudentInArrearsShowsTheBadgeAndTheOwedMonthsInOneLine', async () => {
    stubApi(
      profileRoute(11, { ...luciaProfile, paymentStanding: 'IN_ARREARS', owedMonths: ['2026-10', '2026-11'] }),
    )
    renderProfile(11)

    const payments = within(await screen.findByRole('region', { name: 'Pagos' }))
    expect(payments.getByText('Adeuda')).toBeInTheDocument()
    expect(payments.getByText('octubre 2026 y noviembre 2026')).toBeInTheDocument()
    expect(payments.getByRole('link', { name: 'Registrar pago' })).toHaveAttribute(
      'href',
      '/payments/new?student=11',
    )
    expect(payments.getByRole('link', { name: 'Ver sus pagos' })).toHaveAttribute(
      'href',
      '/payments/students/11',
    )
  })

  it('DI131_aMonthlyStudentUpToDateShowsAlDiaWithoutMonths', async () => {
    stubApi(profileRoute(11, luciaProfile))
    renderProfile(11)

    const payments = within(await screen.findByRole('region', { name: 'Pagos' }))
    expect(payments.getByText('Al día')).toBeInTheDocument()
    expect(payments.queryByText(/2026/)).not.toBeInTheDocument()
  })

  it('DI131_theButtonsPassTheFichaAsWhereTheyCameFrom', async () => {
    stubApi({
      ...profileRoute(11, luciaProfile),
      'GET /api/v1/students/11/payments': () =>
        jsonResponse(200, {
          enrollmentType: 'MONTHLY',
          paymentStanding: 'UP_TO_DATE',
          owedMonths: [],
          dropInBookings: [],
          payments: [],
        }),
      'GET /api/v1/pending-items': () =>
        jsonResponse(200, { total: 0, unrecordedBookings: { count: 0, items: [] } }),
    })
    renderProfile(11)

    await userEvent.click(await screen.findByRole('link', { name: 'Ver sus pagos' }))

    expect(await screen.findByRole('link', { name: 'Volver a Ficha de Lucía Pérez' })).toHaveAttribute(
      'href',
      '/students/11',
    )
  })

  it('DI131_aDropInStudentGetsOneShortLine', async () => {
    stubApi(profileRoute(13, lucasProfile))
    renderProfile(13)

    const payments = within(await screen.findByRole('region', { name: 'Pagos' }))
    expect(payments.getByText('Cada clase suelta figura con o sin pago previo.')).toBeInTheDocument()
    expect(payments.queryByText('Adeuda')).not.toBeInTheDocument()
    expect(payments.getByRole('link', { name: 'Registrar pago' })).toBeInTheDocument()
  })

  it('DI175_fixedSlotDisabledWithMonthsAndPayLink', async () => {
    stubApi({
      ...profileRoute(12, { ...luisProfile, paymentStanding: 'IN_ARREARS', owedMonths: ['2026-09'] }),
      [SLOTS]: () => jsonResponse(200, [tuesdaySlot]),
    })
    renderProfile(12)

    const fixed = within(await screen.findByRole('region', { name: 'Turno fijo' }))
    const button = fixed.getByRole('button', { name: 'Asignar turno fijo' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription(
      'Adeuda septiembre 2026 de cuando era mensual: registrá ese pago para asignarle turno fijo.',
    )
    expect(fixed.getByRole('link', { name: 'Registrar pago' })).toHaveAttribute(
      'href',
      '/payments/new?student=12',
    )
    expect(fixed.queryByRole('link', { name: 'Asignar turno fijo' })).not.toBeInTheDocument()
  })

  it('DI175_dropInBookingDisabledWithMonthsAndPayLink', async () => {
    stubApi(
      profileRoute(13, { ...lucasProfile, paymentStanding: 'IN_ARREARS', owedMonths: ['2026-10'] }),
    )
    renderProfile(13)

    const lessons = within(await screen.findByRole('region', { name: 'Próximas clases' }))
    const button = lessons.getByRole('button', { name: 'Anotar clase suelta' })
    expect(button).toHaveAccessibleDescription(
      'Adeuda octubre 2026 de cuando era mensual: registrá ese pago para anotarle clases sueltas.',
    )
    expect(lessons.getByRole('link', { name: 'Registrar pago' })).toHaveAttribute(
      'href',
      '/payments/new?student=13',
    )
    expect(lessons.queryByRole('link', { name: 'Anotar clase suelta' })).not.toBeInTheDocument()
  })

  it('DI175_currentSpanDebtDoesNotBlockTheAssignment', async () => {
    stubApi({
      ...profileRoute(12, { ...luisProfile, paymentStanding: 'IN_ARREARS', owedMonths: ['2026-11'] }),
      [SLOTS]: () => jsonResponse(200, [tuesdaySlot]),
    })
    renderProfile(12)

    expect(await screen.findByRole('link', { name: 'Asignar turno fijo' })).toBeInTheDocument()
  })

  it('DI174_inactiveStudentShowsItsStanding', async () => {
    stubApi(
      profileRoute(14, { ...brunoProfile, paymentStanding: 'IN_ARREARS', owedMonths: ['2026-09'] }),
    )
    renderProfile(14)

    const payments = within(await screen.findByRole('region', { name: 'Pagos' }))
    expect(payments.getByText('Adeuda', { selector: 'span' })).toBeInTheDocument()
    expect(payments.getByText('septiembre 2026')).toBeInTheDocument()
    expect(payments.queryByText(/nunca fue mensual/)).not.toBeInTheDocument()
  })

  it('DI174_inactiveNeverMonthlyExplainsWhy', async () => {
    stubApi(profileRoute(14, brunoProfile))
    renderProfile(14)

    const payments = within(await screen.findByRole('region', { name: 'Pagos' }))
    expect(payments.getByText('No tiene Al día / Adeuda: nunca fue mensual.')).toBeInTheDocument()
  })

  it('DI112_anInactiveStudentHasRecordPaymentInactiveWithTheReason', async () => {
    stubApi(profileRoute(14, brunoProfile))
    renderProfile(14)

    const payments = within(await screen.findByRole('region', { name: 'Pagos' }))
    expect(payments.getByText('No tiene Al día / Adeuda: nunca fue mensual.')).toBeInTheDocument()
    const button = payments.getByRole('button', { name: 'Registrar pago' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('El alumno está inactivo: no se le registran pagos.')
    expect(payments.getByRole('link', { name: 'Ver sus pagos' })).toBeInTheDocument()
  })
})

describe('StudentProfileScreen: account actions (iteration 7a)', () => {
  it('CU11_activeProfileOffersEnrollmentChangeAndWithdraw', async () => {
    stubApi({ ...profileRoute(11, luciaProfile), ...profileRoute(13, lucasProfile) })
    const { unmount } = renderProfile(11)

    const account = within(await screen.findByRole('region', { name: 'Cuenta' }))
    expect(account.getByRole('link', { name: 'Pasar a clase suelta' })).toHaveAttribute(
      'href',
      '/students/11/enrollment',
    )
    expect(account.getByRole('link', { name: 'Dar de baja' })).toHaveAttribute('href', '/students/11/withdraw')
    expect(screen.queryByRole('link', { name: 'Reactivar' })).not.toBeInTheDocument()
    unmount()

    renderProfile(13)
    const dropInAccount = within(await screen.findByRole('region', { name: 'Cuenta' }))
    expect(dropInAccount.getByRole('link', { name: 'Pasar a mensual' })).toHaveAttribute(
      'href',
      '/students/13/enrollment',
    )
  })

  it('RF46_inactiveProfileOffersReactivateFirst', async () => {
    stubApi(profileRoute(14, brunoProfile))
    renderProfile(14)

    const reactivate = await screen.findByRole('link', { name: 'Reactivar' })
    expect(reactivate).toHaveAttribute('href', '/students/14/reactivate')
    expect(screen.getByText('Está inactivo: no inicia sesión ni se le asignan clases.')).toBeInTheDocument()
    // It comes right after the title, before the data.
    const heading = screen.getByRole('heading', { name: 'Bruno Ríos', level: 1 })
    const data = screen.getByRole('region', { name: 'Datos' })
    expect(heading.compareDocumentPosition(reactivate) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(reactivate.compareDocumentPosition(data) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy()
    expect(screen.queryByRole('region', { name: 'Cuenta' })).not.toBeInTheDocument()
  })
})

describe('StudentProfileScreen: scheduled withdrawal (DI-187, RF-21)', () => {
  const CANCEL = 'POST /api/v1/students/11/scheduled-withdrawal/cancel'
  const scheduledLucia = { ...luciaProfile, withdrawalEffectiveDate: '2026-12-01' }

  afterEach(() => onlineManager.setOnline(true))

  it('DI187_showsTheBadgeAndTheLineWithTheDates', async () => {
    stubApi(profileRoute(11, scheduledLucia))
    renderProfile(11)

    await screen.findByRole('heading', { name: 'Lucía Pérez', level: 1 })
    expect(screen.getByText('Activo')).toBeInTheDocument()
    expect(screen.getByText('Baja programada')).toBeInTheDocument()
    expect(
      screen.getByText('Se da de baja el 1 de dic de 2026. Viene a sus clases hasta el 30 de nov de 2026.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Cancelar baja programada' })).toBeEnabled()
  })

  it('DI187_aProfileWithoutItHasNeitherTheBadgeNorTheBlock', async () => {
    stubApi(profileRoute(11, luciaProfile))
    renderProfile(11)

    await screen.findByRole('heading', { name: 'Lucía Pérez', level: 1 })
    expect(screen.queryByText('Baja programada')).not.toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar baja programada' })).not.toBeInTheDocument()
  })

  it('RF21_cancellingAsksConfirmationMentionsTheMakeupsAndShowsTheNotice', async () => {
    const user = userEvent.setup()
    let cancelled = false
    const fetchFn = stubApi({
      'GET /api/v1/students/11': () => jsonResponse(200, cancelled ? luciaProfile : scheduledLucia),
      [CANCEL]: () => {
        cancelled = true
        return jsonResponse(200, luciaProfile)
      },
    })
    renderProfile(11)

    await user.click(await screen.findByRole('button', { name: 'Cancelar baja programada' }))
    const dialog = screen.getByRole('alertdialog', { name: '¿Cancelar la baja programada de Lucía Pérez?' })
    expect(dialog).toHaveTextContent(
      'Sigue en el taller y se le vuelven a generar sus clases fijas. Las recuperaciones y solicitudes que se cancelaron no vuelven: si las quiere, hay que pedirlas de nuevo.',
    )
    expect(within(dialog).getByRole('button', { name: 'Volver' })).toHaveFocus()
    expect(requestsTo(fetchFn, CANCEL)).toHaveLength(0)
    await user.click(within(dialog).getByRole('button', { name: 'Sí, cancelar la baja' }))

    expect(await screen.findByText('Cancelamos la baja programada de Lucía Pérez.')).toBeInTheDocument()
    expect(requestsTo(fetchFn, CANCEL)).toHaveLength(1)
    expect(screen.getByRole('heading', { name: 'Lucía Pérez', level: 1 })).toHaveFocus()
    await waitFor(() => expect(screen.queryByText('Baja programada')).not.toBeInTheDocument())
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('RF21_aConflictShowsTheErrorAndReadsTheProfileAgain', async () => {
    const user = userEvent.setup()
    let cancelled = false
    stubApi({
      'GET /api/v1/students/11': () => jsonResponse(200, cancelled ? { ...luciaProfile, active: false } : scheduledLucia),
      [CANCEL]: () => {
        cancelled = true
        return errorResponse(409, 'status_conflict', 'otro texto')
      },
    })
    renderProfile(11)

    await user.click(await screen.findByRole('button', { name: 'Cancelar baja programada' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, cancelar la baja' }))

    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Error: La baja ya no está programada: puede que ya se haya aplicado.',
    )
    expect(await screen.findByText('Inactivo')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  it('DI193_fromTheEffectiveDateTheCancelIsDisabledWithTheReason', async () => {
    // 00:30 of 1 January in Buenos Aires.
    vi.setSystemTime(new Date('2027-01-01T03:30:00Z'))
    stubApi(profileRoute(11, { ...luciaProfile, withdrawalEffectiveDate: '2027-01-01' }))
    renderProfile(11)

    const button = await screen.findByRole('button', { name: 'Cancelar baja programada' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('La baja se aplica hoy: ya no se puede cancelar.')
    expect(
      screen.getByText('Se da de baja el 1 de ene de 2027. Viene a sus clases hasta el 31 de dic de 2026.'),
    ).toBeInTheDocument()
  })

  it('DI193_theDayBeforeTheCancelIsStillEnabled', async () => {
    vi.setSystemTime(new Date('2027-01-01T02:30:00Z'))
    stubApi(profileRoute(11, { ...luciaProfile, withdrawalEffectiveDate: '2027-01-01' }))
    renderProfile(11)

    expect(await screen.findByRole('button', { name: 'Cancelar baja programada' })).not.toHaveAttribute(
      'aria-disabled',
    )
  })

  it('DI193_offlineReasonComesBeforeTheAppliesTodayOne', async () => {
    vi.setSystemTime(new Date('2027-01-01T03:30:00Z'))
    stubApi(profileRoute(11, { ...luciaProfile, withdrawalEffectiveDate: '2027-01-01' }))
    renderProfile(11)
    await screen.findByRole('button', { name: 'Cancelar baja programada' })

    act(() => onlineManager.setOnline(false))

    expect(await screen.findByRole('button', { name: 'Cancelar baja programada' })).toHaveAccessibleDescription(
      'Sin conexión: hace falta internet para cancelar la baja programada.',
    )
  })

  it('RF21_offlineShowsTheCancelDisabledWithTheReason', async () => {
    stubApi(profileRoute(11, scheduledLucia))
    renderProfile(11)
    await screen.findByRole('button', { name: 'Cancelar baja programada' })

    act(() => onlineManager.setOnline(false))

    const button = await screen.findByRole('button', { name: 'Cancelar baja programada' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription(
      'Sin conexión: hace falta internet para cancelar la baja programada.',
    )
  })

  it('DI187_theBlockedActionsAreDisabledWithTheirReasonAndTheOthersStayOn', async () => {
    stubApi(profileRoute(11, scheduledLucia))
    renderProfile(11)

    const change = await screen.findByRole('button', { name: 'Cambiar turno fijo' })
    expect(change).toHaveAttribute('aria-disabled', 'true')
    expect(change).toHaveAccessibleDescription(
      'Tiene la baja programada para el 1 de dic de 2026: no se le cambia el turno fijo.',
    )
    expect(screen.getByRole('button', { name: 'Pasar a clase suelta' })).toHaveAccessibleDescription(
      'Tiene la baja programada para el 1 de dic de 2026: no se le cambia la modalidad.',
    )
    expect(screen.getByRole('button', { name: 'Dar de baja' })).toHaveAccessibleDescription(
      'Ya tiene la baja programada para el 1 de dic de 2026.',
    )
    expect(screen.queryByRole('link', { name: 'Cambiar turno fijo' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Dar de baja' })).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Pedir recuperación' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Registrar pago' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Editar datos' })).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Ver calendario' })).toBeInTheDocument()
  })

  it('DI187_assignFixedSlotIsDisabledToo', async () => {
    stubApi({ ...profileRoute(12, { ...luisProfile, withdrawalEffectiveDate: '2026-12-01' }), [SLOTS]: () => jsonResponse(200, [tuesdaySlot]) })
    renderProfile(12)

    const assign = await screen.findByRole('button', { name: 'Asignar turno fijo' })
    expect(assign).toHaveAccessibleDescription(
      'Tiene la baja programada para el 1 de dic de 2026: no se le asigna turno fijo.',
    )
  })

  it('DI187_theScheduledReasonComesBeforeTheDebtOne', async () => {
    stubApi(
      profileRoute(11, {
        ...scheduledLucia,
        paymentStanding: 'IN_ARREARS',
        owedMonths: ['2026-09'],
      }),
    )
    renderProfile(11)

    const change = await screen.findByRole('button', { name: 'Cambiar turno fijo' })
    expect(change).toHaveAccessibleDescription(/Tiene la baja programada/)
    expect(screen.queryByText(/de cuando era mensual/)).not.toBeInTheDocument()
  })
})
