import { act, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi, stubTeacherHome } from '../test/utils'

const IMPACT = 'GET /api/v1/slots/3/deactivation-impact'
const DEACTIVATE = 'POST /api/v1/slots/3/deactivate'
const SLOTS = 'GET /api/v1/slots'

afterEach(() => onlineManager.setOnline(true))

const slot = { id: 3, dayOfWeek: 4, startTime: '18:00', endTime: '20:00', capacity: 12, active: true }
const ana = { id: 21, name: 'Ana Gil', phone: '11 5555-0201', pendingWithdrawalRequest: false }
const beto = { id: 22, name: 'Beto Paz', phone: '11 5555-0202', pendingWithdrawalRequest: false }
const carla = {
  id: 26,
  name: 'Carla Rey',
  phone: '11 5555-0206',
  pendingWithdrawalRequest: false,
  withdrawalEffectiveDate: '2027-01-01',
}

function impactOf(overrides: Record<string, unknown> = {}) {
  return {
    slot,
    fixedStudents: [ana, beto],
    fixedBookings: 6,
    makeupBookings: [{ lessonDate: '2026-12-03', student: { id: 23, name: 'Cata Ruiz', phone: '11 5555-0203' } }],
    openRequests: [{ lessonDate: '2026-12-10', student: { id: 24, name: 'Dani Sosa', phone: '11 5555-0204' } }],
    dropInBookings: [{ lessonDate: '2026-12-03', student: { id: 25, name: 'Eli Vega', phone: '11 5555-0205' } }],
    ...overrides,
  }
}

const emptyImpact = impactOf({
  fixedStudents: [],
  fixedBookings: 0,
  makeupBookings: [],
  openRequests: [],
  dropInBookings: [],
})

const deactivated = {
  slot: { ...slot, active: false },
  releasedStudents: 2,
  fixedBookings: 6,
  makeupBookings: 1,
  makeupRequests: 1,
  dropInBookings: 1,
}

function renderDeactivate() {
  return renderApp({ role: 'LEAD_TEACHER', path: '/slots/3/deactivate' })
}

describe('DeactivateSlotScreen', () => {
  it('RF06_impactListsFixedStudentsWithPhones', async () => {
    stubApi({ [IMPACT]: () => jsonResponse(200, impactOf()), [SLOTS]: () => jsonResponse(200, []) })
    renderDeactivate()

    expect(await screen.findByRole('heading', { name: 'Desactivar turno', level: 1 })).toBeInTheDocument()
    expect(await screen.findByText('Jueves 18:00 a 20:00')).toBeInTheDocument()
    const fixed = within(screen.getByRole('region', { name: 'Alumnos fijos que quedan sin turno' }))
    expect(fixed.getByRole('heading', { name: 'Alumnos fijos que quedan sin turno (2)' })).toBeInTheDocument()
    expect(fixed.getByRole('link', { name: 'Llamar a Ana Gil, 11 5555-0201' })).toHaveAttribute('href', 'tel:1155550201')
    expect(
      fixed.getByText(
        'Se cancelan sus clases de este turno que todavía no empezaron. Siguen siendo mensuales: asignales otro turno desde su ficha.',
      ),
    ).toBeInTheDocument()
    expect(screen.queryByText(/Clases fijas que se cancelan/)).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Cancelar' })).not.toBeInTheDocument()
    expect(screen.getByText('Cata Ruiz · Jue 3 de dic')).toBeInTheDocument()
    expect(screen.getByText('Dani Sosa · Jue 10 de dic')).toBeInTheDocument()
  })

  it('DI180_dropInsListedToCallWithTelLinks', async () => {
    stubApi({ [IMPACT]: () => jsonResponse(200, impactOf()) })
    renderDeactivate()

    const list = within(await screen.findByRole('region', { name: 'Avisales vos a estos alumnos' }))
    expect(list.getByRole('link', { name: 'Llamar a Eli Vega, 11 5555-0205' })).toHaveAttribute('href', 'tel:1155550205')
    expect(list.getByText(/Eli Vega · Jue 3 de dic/)).toBeInTheDocument()
    expect(list.getByText('La app no les escribe. Su pago no se modifica.')).toBeInTheDocument()
  })

  it('DI65_warningSaysItCannotBeUndoneAndTheDialogHasNoCounts', async () => {
    const user = userEvent.setup()
    stubApi({ [IMPACT]: () => jsonResponse(200, impactOf()) })
    renderDeactivate()

    const warning = await screen.findByText(
      'No se puede deshacer: para dar ese horario otra vez, creás un turno nuevo.',
    )
    expect(warning.parentElement).toHaveTextContent('Atención')
    await user.click(screen.getByRole('button', { name: 'Desactivar turno' }))
    const dialog = screen.getByRole('alertdialog', { name: '¿Desactivar el turno jueves 18:00 a 20:00?' })
    expect(dialog).toHaveTextContent(
      '2 alumnos quedan sin turno fijo; se cancelan las clases de este turno que no empezaron y se devuelve 1 recuperación. No se puede volver a activar.',
    )
    expect(dialog).not.toHaveTextContent(/\d+ clases/)
    expect(within(dialog).getByRole('button', { name: 'Volver' })).toHaveFocus()
  })

  it('RF06_confirmShowsDoneWithAssignButtons', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi({
      [IMPACT]: () => jsonResponse(200, impactOf()),
      [DEACTIVATE]: () => jsonResponse(200, deactivated),
      [SLOTS]: () => jsonResponse(200, []),
    })
    renderDeactivate()

    await screen.findByRole('region', { name: 'Alumnos fijos que quedan sin turno' })
    await user.click(screen.getByRole('button', { name: 'Desactivar turno' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, desactivar' }))

    const done = await screen.findByRole('heading', { name: 'Listo: Desactivamos el turno jueves 18:00 a 20:00.' })
    await waitFor(() => expect(done).toHaveFocus())
    expect(screen.getByRole('link', { name: 'Asignar turno a Ana Gil' })).toHaveAttribute('href', '/students/21/fixed-slot')
    expect(screen.getByRole('link', { name: 'Asignar turno a Beto Paz' })).toHaveAttribute('href', '/students/22/fixed-slot')
    expect(screen.getByRole('link', { name: 'Llamar a Eli Vega, 11 5555-0205' })).toBeInTheDocument()
    expect(screen.getAllByRole('link', { name: 'Volver a Turnos' }).length).toBeGreaterThan(0)
    expect(screen.queryByRole('button', { name: 'Desactivar turno' })).not.toBeInTheDocument()
    // The impact read before the action is kept: it is not asked for again.
    expect(requestsTo(fetchFn, IMPACT)).toHaveLength(1)
    expect(requestsTo(fetchFn, DEACTIVATE)).toHaveLength(1)
  })

  it('RF06_noOneAffectedShowsEmptyText', async () => {
    stubApi({ [IMPACT]: () => jsonResponse(200, emptyImpact) })
    renderDeactivate()

    expect(
      await screen.findByText('Nadie queda afectado: no tiene alumnos fijos, reservas ni solicitudes.'),
    ).toBeInTheDocument()
  })

  it('DI179_inactiveWithLeftoversOffersCompleteWithoutDialog', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi({
      [IMPACT]: () => jsonResponse(200, impactOf({ slot: { ...slot, active: false } })),
      [DEACTIVATE]: () => jsonResponse(200, deactivated),
      [SLOTS]: () => jsonResponse(200, []),
    })
    renderDeactivate()

    expect(await screen.findByText('El turno ya está desactivado, pero quedó trabajo sin terminar.')).toBeInTheDocument()
    expect(screen.queryByText(/no se vuelve a activar/)).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Completar la desactivación' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(await screen.findByRole('heading', { name: /Listo: Desactivamos el turno/ })).toBeInTheDocument()
    expect(requestsTo(fetchFn, DEACTIVATE)).toHaveLength(1)
  })

  it('DI179_failedPostRereadsAndOffersComplete', async () => {
    const user = userEvent.setup()
    let reads = 0
    const fetchFn = stubApi({
      [IMPACT]: () => {
        reads += 1
        return jsonResponse(200, impactOf(reads === 1 ? {} : { slot: { ...slot, active: false } }))
      },
      [DEACTIVATE]: () => errorResponse(500, 'internal_error', 'x'),
      [SLOTS]: () => jsonResponse(200, []),
    })
    renderDeactivate()

    await screen.findByRole('region', { name: 'Alumnos fijos que quedan sin turno' })
    await user.click(screen.getByRole('button', { name: 'Desactivar turno' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, desactivar' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Error: No pudimos terminar de desactivar el turno.')
    expect(await screen.findByRole('button', { name: 'Completar la desactivación' })).toBeInTheDocument()
    expect(requestsTo(fetchFn, IMPACT)).toHaveLength(2)
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
  })

  async function failDeactivation(failure: () => Promise<Response> | Response) {
    const user = userEvent.setup()
    const fetchFn = stubApi({
      [IMPACT]: () => jsonResponse(200, impactOf()),
      [DEACTIVATE]: failure,
      [SLOTS]: () => jsonResponse(200, []),
    })
    renderDeactivate()
    await screen.findByRole('region', { name: 'Alumnos fijos que quedan sin turno' })
    await user.click(screen.getByRole('button', { name: 'Desactivar turno' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, desactivar' }))
    return fetchFn
  }

  it('RF06_aCallThatNeverArrivedShowsTheConnectionTextNotAHalfDoneOne', async () => {
    const fetchFn = await failDeactivation(() => Promise.reject(new TypeError('offline')))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('No pudimos conectar. Revisá tu conexión e intentá de nuevo. No se guardó nada.')
    expect(alert).not.toHaveTextContent('No pudimos terminar de desactivar el turno.')
    expect(requestsTo(fetchFn, IMPACT)).toHaveLength(1)
  })

  it('RF06_aRejectedCallShowsTheApiMessage', async () => {
    await failDeactivation(() => errorResponse(403, 'forbidden', 'No tenés permiso para esto.'))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('Error: No tenés permiso para esto.')
    expect(alert).not.toHaveTextContent('No pudimos terminar de desactivar el turno.')
  })

  it('RF06_aServerFailureStillSaysTheDeactivationMayBeHalfDone', async () => {
    await failDeactivation(() => errorResponse(500, 'internal_error', 'x'))

    expect(await screen.findByRole('alert')).toHaveTextContent('No pudimos terminar de desactivar el turno.')
  })

  it('DI179_alreadyDeactivatedShowsMessage', async () => {
    stubApi({ [IMPACT]: () => errorResponse(409, 'status_conflict', 'x') })
    renderDeactivate()

    expect(await screen.findByText('Este turno ya está desactivado.')).toBeInTheDocument()
    for (const link of screen.getAllByRole('link', { name: 'Volver a Turnos' })) {
      expect(link).toHaveAttribute('href', '/slots')
    }
  })

  it('DI179_aConflictOnThePostShowsTheSameMessage', async () => {
    const user = userEvent.setup()
    stubApi({
      [IMPACT]: () => jsonResponse(200, impactOf()),
      [DEACTIVATE]: () => errorResponse(409, 'status_conflict', 'x'),
      [SLOTS]: () => jsonResponse(200, []),
    })
    renderDeactivate()

    await screen.findByRole('region', { name: 'Alumnos fijos que quedan sin turno' })
    await user.click(screen.getByRole('button', { name: 'Desactivar turno' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, desactivar' }))

    expect(await screen.findByText('Este turno ya está desactivado.')).toBeInTheDocument()
  })

  it('RF06_offlineDisablesTheAction', async () => {
    stubApi({ [IMPACT]: () => jsonResponse(200, impactOf()) })
    renderDeactivate()
    await screen.findByRole('region', { name: 'Alumnos fijos que quedan sin turno' })

    act(() => onlineManager.setOnline(false))

    const button = await screen.findByRole('button', { name: 'Desactivar turno' })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('Sin conexión: hace falta internet para desactivar el turno.')
  })

  it('RF06_aStudentCannotOpenTheScreen', async () => {
    stubApi({
      'GET /api/v1/students/me/makeup-requests': () => jsonResponse(200, []),
      'GET /api/v1/students/me/withdrawal-requests': () => jsonResponse(200, { canRequest: false, items: [] }),
    })
    renderApp({ role: 'STUDENT', path: '/slots/3/deactivate' })

    expect(await screen.findByRole('heading', { name: 'Inicio', level: 1 })).toBeInTheDocument()
  })

  it('RF06_anAssistantTeacherIsSentHome', async () => {
    stubTeacherHome()
    renderApp({ role: 'ASSISTANT_TEACHER', path: '/slots/3/deactivate' })

    expect(await screen.findByRole('heading', { name: 'Hoy' })).toBeInTheDocument()
  })
})

describe('DeactivateSlotScreen: scheduled withdrawals and withdrawal requests (DI-190, DI-191)', () => {
  const onlyDropIns = { fixedBookings: 0, makeupBookings: [], openRequests: [], dropInBookings: [] }

  it('DI191_aLeavingStudentHasItsOwnSectionAndIsNotListedAsLosingTheSlot', async () => {
    stubApi({ [IMPACT]: () => jsonResponse(200, impactOf({ fixedStudents: [ana, carla] })) })
    renderDeactivate()

    const staying = within(await screen.findByRole('region', { name: 'Alumnos fijos que quedan sin turno' }))
    expect(staying.getByRole('heading', { name: 'Alumnos fijos que quedan sin turno (1)' })).toBeInTheDocument()
    expect(staying.queryByText(/Carla Rey/)).not.toBeInTheDocument()
    const leaving = within(screen.getByRole('region', { name: 'Alumnos con baja programada que quedan inactivos' }))
    expect(leaving.getByRole('heading', { name: 'Alumnos con baja programada que quedan inactivos (1)' })).toBeInTheDocument()
    expect(leaving.getByText(/Carla Rey · baja programada para el 1 de ene de 2027/)).toBeInTheDocument()
    expect(leaving.getByRole('link', { name: 'Llamar a Carla Rey, 11 5555-0206' })).toHaveAttribute('href', 'tel:1155550206')
    expect(
      leaving.getByText(
        'Se les aplica la baja ahora, sin esperar a esa fecha: se cancelan todas sus clases que todavía no empezaron, también las de otros turnos, y su solicitud de recuperación abierta.',
      ),
    ).toBeInTheDocument()
  })

  it('DI191_theDialogHasBothClausesAndNoDigitsOtherThanStudentCounts', async () => {
    const user = userEvent.setup()
    stubApi({
      [IMPACT]: () => jsonResponse(200, impactOf({ fixedStudents: [ana, carla], makeupBookings: [], openRequests: [] })),
    })
    renderDeactivate()

    await user.click(await screen.findByRole('button', { name: 'Desactivar turno' }))
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent(
      '1 alumno queda sin turno fijo y 1 alumno con baja programada queda inactivo desde hoy; se cancelan las clases de este turno que no empezaron. No se puede volver a activar.',
    )
    expect(within(dialog).getByText(/queda sin turno fijo/).textContent?.replace(/\b1 alumno/g, '')).not.toMatch(/\d/)
  })

  it('DI191_onlyLeavingStudentsHaveNoStayingSectionOrClause', async () => {
    const user = userEvent.setup()
    stubApi({ [IMPACT]: () => jsonResponse(200, impactOf({ ...onlyDropIns, fixedStudents: [carla] })) })
    renderDeactivate()

    await screen.findByRole('region', { name: 'Alumnos con baja programada que quedan inactivos' })
    expect(screen.queryByRole('region', { name: 'Alumnos fijos que quedan sin turno' })).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Desactivar turno' }))
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent(
      '1 alumno con baja programada queda inactivo desde hoy; se cancelan las clases de este turno que no empezaron.',
    )
    expect(dialog).not.toHaveTextContent('sin turno fijo')
  })

  it('DI191_doneAssignsOnlyTheStayingStudentsAndNamesWhoLeft', async () => {
    const user = userEvent.setup()
    stubApi({
      [IMPACT]: () => jsonResponse(200, impactOf({ fixedStudents: [ana, carla] })),
      [DEACTIVATE]: () => jsonResponse(200, deactivated),
      [SLOTS]: () => jsonResponse(200, []),
    })
    renderDeactivate()

    await user.click(await screen.findByRole('button', { name: 'Desactivar turno' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, desactivar' }))

    await screen.findByRole('heading', { name: /^Listo/ })
    expect(screen.getByRole('link', { name: 'Asignar turno a Ana Gil' })).toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Asignar turno a Carla Rey' })).not.toBeInTheDocument()
    expect(screen.getByText('Se les aplicó la baja a Carla Rey.')).toBeInTheDocument()
  })

  it('DI191_doneWithOnlyLeavingStudentsHasNoAssignSection', async () => {
    const user = userEvent.setup()
    stubApi({
      [IMPACT]: () => jsonResponse(200, impactOf({ ...onlyDropIns, fixedStudents: [carla] })),
      [DEACTIVATE]: () => jsonResponse(200, deactivated),
      [SLOTS]: () => jsonResponse(200, []),
    })
    renderDeactivate()

    await user.click(await screen.findByRole('button', { name: 'Desactivar turno' }))
    await user.click(within(screen.getByRole('alertdialog')).getByRole('button', { name: 'Sí, desactivar' }))

    await screen.findByRole('heading', { name: /^Listo/ })
    expect(screen.queryByRole('heading', { name: 'Asignales otro turno' })).not.toBeInTheDocument()
  })

  it('DI191_aMissingDateBehavesAsTodayWithNoLeavingSection', async () => {
    stubApi({ [IMPACT]: () => jsonResponse(200, impactOf()) })
    renderDeactivate()

    await screen.findByRole('region', { name: 'Alumnos fijos que quedan sin turno' })
    expect(screen.queryByRole('region', { name: 'Alumnos con baja programada que quedan inactivos' })).not.toBeInTheDocument()
    expect(screen.queryByText(/solicitud de baja/)).not.toBeInTheDocument()
  })

  it('DI190_oneRequestIsNamedInTheReviewTheDialogAndDone', async () => {
    const user = userEvent.setup()
    stubApi({
      [IMPACT]: () =>
        jsonResponse(200, impactOf({ fixedStudents: [{ ...ana, pendingWithdrawalRequest: true }, beto], makeupBookings: [] })),
      [DEACTIVATE]: () => jsonResponse(200, deactivated),
      [SLOTS]: () => jsonResponse(200, []),
    })
    renderDeactivate()

    expect(
      await screen.findByText('La solicitud de baja de Ana Gil se cierra: sin turno fijo no la puede pedir.'),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Desactivar turno' }))
    const dialog = screen.getByRole('alertdialog')
    expect(dialog).toHaveTextContent(
      'se cancelan las clases de este turno que no empezaron, se cierra la solicitud de baja de Ana Gil. No se puede volver a activar.',
    )
    await user.click(within(dialog).getByRole('button', { name: 'Sí, desactivar' }))

    expect(await screen.findByText('Cerramos la solicitud de baja de Ana Gil.')).toBeInTheDocument()
  })

  it('DI190_twoRequestsUseThePluralWithNamesJoinedByY', async () => {
    const user = userEvent.setup()
    stubApi({
      [IMPACT]: () =>
        jsonResponse(
          200,
          impactOf({
            fixedStudents: [
              { ...ana, pendingWithdrawalRequest: true },
              { ...beto, pendingWithdrawalRequest: true },
            ],
          }),
        ),
    })
    renderDeactivate()

    expect(
      await screen.findByText(
        'Las solicitudes de baja de Ana Gil y Beto Paz se cierran: sin turno fijo no las pueden pedir.',
      ),
    ).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Desactivar turno' }))
    expect(screen.getByRole('alertdialog')).toHaveTextContent(
      'se cierran las solicitudes de baja de Ana Gil y Beto Paz.',
    )
  })

  it('DI190_noRequestsMeansNoLine', async () => {
    stubApi({ [IMPACT]: () => jsonResponse(200, impactOf()) })
    renderDeactivate()

    await screen.findByRole('region', { name: 'Alumnos fijos que quedan sin turno' })
    expect(screen.queryByText(/solicitud(es)? de baja/)).not.toBeInTheDocument()
  })

  it('DI190_aLeavingStudentIsNeverInTheRequestLine', async () => {
    stubApi({
      [IMPACT]: () =>
        jsonResponse(
          200,
          impactOf({
            fixedStudents: [{ ...ana, pendingWithdrawalRequest: true }, { ...carla, pendingWithdrawalRequest: true }],
          }),
        ),
    })
    renderDeactivate()

    expect(
      await screen.findByText('La solicitud de baja de Ana Gil se cierra: sin turno fijo no la puede pedir.'),
    ).toBeInTheDocument()
    expect(screen.queryByText(/solicitudes de baja de .*Carla/)).not.toBeInTheDocument()
  })
})
