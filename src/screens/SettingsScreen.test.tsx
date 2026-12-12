import { act, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { onlineManager } from '@tanstack/react-query'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'

const SETTINGS = 'GET /api/v1/settings'
const PATCH = 'PATCH /api/v1/settings'

const stored = {
  paymentDueDay: 10,
  absenceMaxAgeMonths: 3,
  counterProposalTtlHours: 48,
  makeupHorizonDays: 60,
  timeZone: 'America/Argentina/Buenos_Aires',
}

const SHELL = {
  'GET /api/v1/pending-items': () =>
    jsonResponse(200, {
      total: 0,
      withdrawalRequests: { count: 0, items: [] },
      unrecordedBookings: { count: 0, items: [] },
    }),
}

function settingsApi(overrides: Record<string, () => Response> = {}) {
  return stubApi({
    ...SHELL,
    [SETTINGS]: () => jsonResponse(200, stored),
    [PATCH]: () => jsonResponse(200, stored),
    ...overrides,
  })
}

const renderSettings = () => renderApp({ role: 'LEAD_TEACHER', path: '/admin/settings' })
const saveButton = () => screen.getByRole('button', { name: 'Guardar cambios' })
const field = (name: RegExp) => screen.getByLabelText(name)

async function type(label: RegExp, text: string) {
  const input = field(label)
  await userEvent.clear(input)
  if (text) await userEvent.type(input, text)
}

async function patchBody(fetchFn: ReturnType<typeof stubApi>) {
  return requestsTo(fetchFn, PATCH)[0]?.clone().json()
}

afterEach(() => onlineManager.setOnline(true))

describe('SettingsScreen', () => {
  it('CU20_showsTheFourParametersAndTheTimeZoneReadOnly', async () => {
    settingsApi()
    renderSettings()

    await screen.findByLabelText(/Día de vencimiento/)
    expect(screen.getByRole('heading', { name: 'Parámetros' })).toHaveFocus()
    expect(field(/Día de vencimiento del pago \(1 a 31\)/)).toHaveValue('10')
    expect(field(/Antigüedad máxima de una ausencia para recuperarla \(1 a 12 meses\)/)).toHaveValue('3')
    expect(field(/Plazo para responder una contrapropuesta \(1 a 7 días\)/)).toHaveValue('2')
    expect(field(/Días hacia adelante para elegir la fecha de una recuperación \(1 a 180\)/)).toHaveValue('60')
    expect(field(/Día de vencimiento/)).toHaveAttribute('inputmode', 'numeric')
    expect(field(/Día de vencimiento/)).toHaveAttribute('type', 'text')
    expect(screen.getByText('Zona horaria: Buenos Aires (no se cambia)')).toBeInTheDocument()
    expect(screen.queryByLabelText(/Zona horaria/)).not.toBeInTheDocument()
    expect(
      screen.getByText('Los cambios valen desde ahora; no se recalcula lo ya generado.'),
    ).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Cancelar' })).not.toBeInTheDocument()
    expect(screen.queryByRole('link', { name: 'Cancelar' })).not.toBeInTheDocument()
  })

  it('CU20_loadingAndReadErrorWithRetry', async () => {
    let fail = true
    stubApi({
      ...SHELL,
      [SETTINGS]: () => (fail ? errorResponse(500, 'internal_error', 'boom') : jsonResponse(200, stored)),
    })
    renderSettings()

    expect(await screen.findByText('Cargando parámetros…')).toBeInTheDocument()
    expect(await screen.findByText('No se pudieron cargar los parámetros.')).toBeInTheDocument()

    fail = false
    await userEvent.click(screen.getByRole('button', { name: /Reintentar/ }))

    expect(await screen.findByLabelText(/Día de vencimiento/)).toHaveValue('10')
  })

  it('RF54_aDeadlineThatIsNotWholeDaysIsRoundedAndExplained', async () => {
    settingsApi({ [SETTINGS]: () => jsonResponse(200, { ...stored, counterProposalTtlHours: 36 }) })
    renderSettings()

    const input = await screen.findByLabelText(/Plazo para responder/)
    expect(input).toHaveValue('2')
    expect(input).toHaveAccessibleDescription('Ahora es de 36 horas. Si lo cambiás, queda en días enteros.')
    expect(saveButton()).toHaveAttribute('aria-disabled', 'true')
  })

  it('RF54_withoutChangesSaveIsUnavailableWithItsReason', async () => {
    const fetchFn = settingsApi()
    renderSettings()

    await screen.findByLabelText(/Día de vencimiento/)
    expect(saveButton()).toHaveAttribute('aria-disabled', 'true')
    expect(saveButton()).toHaveAccessibleDescription('No hay cambios para guardar.')
    await userEvent.click(saveButton())
    expect(requestsTo(fetchFn, PATCH)).toHaveLength(0)
  })

  it('RF54_offlineSaveIsUnavailableWithItsReason', async () => {
    const fetchFn = settingsApi()
    renderSettings()
    await screen.findByLabelText(/Día de vencimiento/)
    await type(/Días hacia adelante/, '90')

    act(() => onlineManager.setOnline(false))

    expect(saveButton()).toHaveAttribute('aria-disabled', 'true')
    expect(saveButton()).toHaveAccessibleDescription(
      'Sin conexión: hace falta internet para guardar los parámetros.',
    )
    await userEvent.click(saveButton())
    expect(requestsTo(fetchFn, PATCH)).toHaveLength(0)
  })

  it('CU20_3a_invalidValueShowsTheErrorUnderTheFieldAndSendsNothing', async () => {
    const fetchFn = settingsApi()
    renderSettings()
    await screen.findByLabelText(/Día de vencimiento/)
    await type(/Plazo para responder/, '8')
    await type(/Día de vencimiento/, '')

    await userEvent.click(saveButton())

    const due = field(/Día de vencimiento/)
    expect(due).toHaveAccessibleDescription('Error: Ingresá un valor.')
    expect(due).toHaveFocus()
    expect(field(/Plazo para responder/)).toHaveAccessibleDescription(
      'Error: Tiene que ser un número entero del 1 al 7.',
    )
    expect(requestsTo(fetchFn, PATCH)).toHaveLength(0)
  })

  it('RF54_changingTheHorizonSavesInOneTapSendingOnlyThatField', async () => {
    let current = stored
    const fetchFn = stubApi({
      ...SHELL,
      [SETTINGS]: () => jsonResponse(200, current),
      [PATCH]: () => {
        current = { ...stored, makeupHorizonDays: 90 }
        return jsonResponse(200, current)
      },
    })
    renderSettings()
    await screen.findByLabelText(/Día de vencimiento/)
    await type(/Días hacia adelante/, '90')

    await userEvent.click(saveButton())

    expect(await screen.findByText('Parámetros guardados.')).toBeInTheDocument()
    expect(screen.getByText('Listo:')).toBeInTheDocument()
    expect(screen.getByText('Parámetros guardados.').closest('[tabindex="-1"]')).toHaveFocus()
    expect(await patchBody(fetchFn)).toEqual({ makeupHorizonDays: 90 })
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(field(/Días hacia adelante/)).toHaveValue('90')
    await waitFor(() => expect(saveButton()).toHaveAttribute('aria-disabled', 'true'))
    expect(saveButton()).toHaveAccessibleDescription('No hay cambios para guardar.')
  })

  it('RF54_theDeadlineIsSentInHours', async () => {
    const fetchFn = stubApi({
      ...SHELL,
      [SETTINGS]: () => jsonResponse(200, stored),
      [PATCH]: () => jsonResponse(200, { ...stored, counterProposalTtlHours: 72 }),
    })
    renderSettings()
    await screen.findByLabelText(/Día de vencimiento/)
    await type(/Plazo para responder/, '3')

    await userEvent.click(saveButton())

    await screen.findByText('Parámetros guardados.')
    expect(await patchBody(fetchFn)).toEqual({ counterProposalTtlHours: 72 })
  })

  it('DI197_changingTheAbsenceAgeAsksForConfirmationWithItsWarning', async () => {
    const fetchFn = stubApi({
      ...SHELL,
      [SETTINGS]: () => jsonResponse(200, stored),
      [PATCH]: () => jsonResponse(200, { ...stored, absenceMaxAgeMonths: 6 }),
    })
    renderSettings()
    await screen.findByLabelText(/Día de vencimiento/)
    await type(/Antigüedad máxima/, '6')

    await userEvent.click(saveButton())

    const dialog = await screen.findByRole('alertdialog', { name: '¿Guardar los cambios?' })
    expect(dialog).toHaveTextContent('Atención: el plazo nuevo también vale para las ausencias')
    expect(dialog).not.toHaveTextContent('si el día nuevo ya pasó')
    expect(requestsTo(fetchFn, PATCH)).toHaveLength(0)

    await userEvent.click(screen.getByRole('button', { name: 'Volver' }))

    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(saveButton()).toHaveFocus()
    expect(field(/Antigüedad máxima/)).toHaveValue('6')
    expect(requestsTo(fetchFn, PATCH)).toHaveLength(0)

    await userEvent.click(saveButton())
    await userEvent.click(await screen.findByRole('button', { name: 'Sí, guardar' }))

    expect(await screen.findByText('Parámetros guardados.')).toBeInTheDocument()
    expect(await patchBody(fetchFn)).toEqual({ absenceMaxAgeMonths: 6 })
  })

  it('DI211_loweringTheDueDayAsksForConfirmation', async () => {
    const fetchFn = settingsApi()
    renderSettings()
    await screen.findByLabelText(/Día de vencimiento/)
    await type(/Día de vencimiento/, '5')

    await userEvent.click(saveButton())

    const dialog = await screen.findByRole('alertdialog')
    expect(dialog).toHaveTextContent('Atención: si el día nuevo ya pasó este mes, quien no pagó el mes pasa a Adeuda ahora.')
    expect(dialog).not.toHaveTextContent('el plazo nuevo')
    expect(requestsTo(fetchFn, PATCH)).toHaveLength(0)
  })

  it('DI211_raisingTheDueDayDoesNot', async () => {
    const fetchFn = stubApi({
      ...SHELL,
      [SETTINGS]: () => jsonResponse(200, stored),
      [PATCH]: () => jsonResponse(200, { ...stored, paymentDueDay: 15 }),
    })
    renderSettings()
    await screen.findByLabelText(/Día de vencimiento/)
    await type(/Día de vencimiento/, '15')

    await userEvent.click(saveButton())

    expect(await screen.findByText('Parámetros guardados.')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(await patchBody(fetchFn)).toEqual({ paymentDueDay: 15 })
  })

  it('DI197_DI211_bothWarningsInOneDialog', async () => {
    settingsApi()
    renderSettings()
    await screen.findByLabelText(/Día de vencimiento/)
    await type(/Día de vencimiento/, '5')
    await type(/Antigüedad máxima/, '1')

    await userEvent.click(saveButton())

    const dialog = await screen.findByRole('alertdialog')
    const text = dialog.textContent ?? ''
    expect(text.indexOf('el plazo nuevo')).toBeGreaterThan(-1)
    expect(text.indexOf('si el día nuevo')).toBeGreaterThan(text.indexOf('el plazo nuevo'))
  })

  it('RF54_aRejectedSaveShowsTheApiMessage', async () => {
    stubApi({
      ...SHELL,
      [SETTINGS]: () => jsonResponse(200, stored),
      [PATCH]: () => errorResponse(400, 'validation_error', 'El horizonte tiene que estar entre 1 y 180.'),
    })
    renderSettings()
    await screen.findByLabelText(/Día de vencimiento/)
    await type(/Días hacia adelante/, '90')

    await userEvent.click(saveButton())

    expect(await screen.findByText('El horizonte tiene que estar entre 1 y 180.')).toBeInTheDocument()
    expect(screen.getByText('Error:')).toBeInTheDocument()
    expect(field(/Días hacia adelante/)).toHaveValue('90')
  })

  it('RF54_aSaveThatNeverLeftTheDeviceDoesNotReadTheParametersAgain', async () => {
    const fetchFn = settingsApi({
      [PATCH]: () => {
        throw new TypeError('Failed to fetch')
      },
    })
    renderSettings()
    await screen.findByLabelText(/Día de vencimiento/)
    await type(/Días hacia adelante/, '90')

    await userEvent.click(saveButton())

    expect(await screen.findByText(/No pudimos conectar/)).toBeInTheDocument()
    await new Promise((resolve) => setTimeout(resolve, 100))
    expect(requestsTo(fetchFn, SETTINGS)).toHaveLength(1)
  })

  it('RF54_aServerFailureShowsTheGenericTextAndClosesTheDialog', async () => {
    stubApi({
      ...SHELL,
      [SETTINGS]: () => jsonResponse(200, stored),
      [PATCH]: () => errorResponse(500, 'internal_error', 'boom'),
    })
    renderSettings()
    await screen.findByLabelText(/Día de vencimiento/)
    await type(/Antigüedad máxima/, '6')

    await userEvent.click(saveButton())
    await userEvent.click(await screen.findByRole('button', { name: 'Sí, guardar' }))

    expect(await screen.findByText('Algo falló en la API. Probá de nuevo en un rato.')).toBeInTheDocument()
    expect(screen.queryByRole('alertdialog')).not.toBeInTheDocument()
    expect(field(/Antigüedad máxima/)).toHaveValue('6')
  })
})
