import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import userEvent from '@testing-library/user-event'
import { errorResponse, jsonResponse, renderApp, requestsTo, stubApi } from '../test/utils'
import {
  IDEAS,
  SEED,
  USAGE,
  hangUntilAborted,
  ideasBody,
  ideasRoutes,
  seedBody,
  usageBody,
} from './ideasFixtures'

const ASK = 'Pedirle ideas al asistente'

function renderIdeas() {
  return renderApp({ role: 'STUDENT', path: '/pieces/ideas' })
}

async function ask(user: ReturnType<typeof userEvent.setup>) {
  await waitFor(() =>
    expect(screen.getByRole('button', { name: ASK })).not.toHaveAttribute('aria-disabled'),
  )
  await user.click(screen.getByRole('button', { name: ASK }))
}

afterEach(() => {
  onlineManager.setOnline(true)
  vi.useRealTimers()
  vi.restoreAllMocks()
})

describe('IdeasScreen', () => {
  it('DI52_counterText', async () => {
    stubApi(ideasRoutes())
    renderIdeas()

    expect(await screen.findByText('Usaste 4 de 10 consultas de noviembre')).toBeInTheDocument()
    expect(screen.getByText('Se renuevan el 1 de diciembre.')).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 1, name: 'Ideas' })).toHaveFocus()
    expect(screen.getByText('Hasta 300 caracteres · 0 / 300')).toBeInTheDocument()
    expect(screen.getByRole('radio', { name: '3' })).toBeChecked()
    expect(screen.getByText('Qué se envía')).toBeInTheDocument()
  })

  it('RF65_showsAiIdeasWithLabelAndRemaining', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi(ideasRoutes({ [IDEAS]: () => jsonResponse(200, ideasBody()) }))
    renderIdeas()
    await screen.findByText('Usaste 4 de 10 consultas de noviembre')
    await user.type(screen.getByRole('textbox', { name: /Qué te gustaría hacer/ }), '  algo con textura ')
    await user.click(screen.getByRole('radio', { name: '2' }))

    await ask(user)

    expect(await screen.findByText(/Sugerencia generada por IA/)).toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Ideas sugeridas' })).toHaveFocus()
    expect(screen.getByRole('heading', { level: 3, name: 'Taza con asa de chorizo' })).toBeInTheDocument()
    expect(screen.getByText('Chorizitos')).toBeInTheDocument()
    expect(screen.getByText('Te quedan 5 consultas este mes.')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Nueva pieza' })).toHaveAttribute('href', '/pieces/new')
    expect(screen.getByRole('button', { name: 'Hacer otra consulta' })).toBeInTheDocument()
    expect(await requestsTo(fetchFn, IDEAS)[0]?.json()).toEqual({ query: 'algo con textura', count: 2 })
  })

  it('RF65_aDoubleTapSendsOneRequest', async () => {
    const fetchFn = stubApi(ideasRoutes({ [IDEAS]: hangUntilAborted }))
    renderIdeas()
    await waitFor(() =>
      expect(screen.getByRole('button', { name: ASK })).not.toHaveAttribute('aria-disabled'),
    )
    const form = screen.getByRole('button', { name: ASK }).closest('form')
    expect(form).not.toBeNull()

    fireEvent.submit(form as HTMLFormElement)
    fireEvent.submit(form as HTMLFormElement)

    await screen.findByText('Buscando ideas a partir de tus piezas…')
    expect(requestsTo(fetchFn, IDEAS)).toHaveLength(1)
  })

  it('RF65_askingAgainKeepsTheValues', async () => {
    const user = userEvent.setup()
    stubApi(ideasRoutes({ [IDEAS]: () => jsonResponse(200, ideasBody()) }))
    renderIdeas()
    await user.type(await screen.findByRole('textbox', { name: /Qué te gustaría hacer/ }), 'algo')
    await user.click(screen.getByRole('radio', { name: '5' }))
    await ask(user)

    await user.click(await screen.findByRole('button', { name: 'Hacer otra consulta' }))

    expect(screen.getByRole('textbox', { name: /Qué te gustaría hacer/ })).toHaveValue('algo')
    expect(screen.getByRole('radio', { name: '5' })).toBeChecked()
  })

  it('RF67_seedAnswerShowsWarningWithoutAiLabel', async () => {
    const user = userEvent.setup()
    stubApi(
      ideasRoutes({
        [IDEAS]: () =>
          jsonResponse(200, ideasBody({ source: 'SEED', degradationReason: 'PROVIDER_UNAVAILABLE' })),
      }),
    )
    renderIdeas()

    await ask(user)

    expect(await screen.findByText(/El asistente no está disponible ahora/)).toBeInTheDocument()
    expect(screen.getByText('Te mostramos ideas del taller. Esta consulta no se descontó.')).toBeInTheDocument()
    expect(screen.queryByText(/Sugerencia generada por IA/)).not.toBeInTheDocument()
    expect(screen.getByRole('heading', { level: 2, name: 'Ideas del taller' })).toHaveFocus()
    expect(screen.queryByText(/Te quedan/)).not.toBeInTheDocument()
  })

  it('RF67_theSeedIdeasCanBeShownAndHidden', async () => {
    const user = userEvent.setup()
    stubApi(ideasRoutes())
    renderIdeas()

    await user.click(await screen.findByRole('button', { name: 'Ver ideas del taller' }))

    expect(await screen.findByRole('heading', { level: 2, name: 'Ideas del taller' })).toHaveFocus()
    expect(screen.getByRole('heading', { level: 3, name: 'Maceta con textura' })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Ocultar ideas del taller' }))
    expect(screen.queryByRole('heading', { name: 'Ideas del taller' })).not.toBeInTheDocument()
  })

  it('CP25_quotaUsedShowsDisabledButtonAndSeedIdeas', async () => {
    const fetchFn = stubApi(
      ideasRoutes({ [USAGE]: () => jsonResponse(200, usageBody({ used: 10 })) }),
    )
    renderIdeas()

    expect(await screen.findByText(/Usaste las 10 consultas de noviembre/)).toBeInTheDocument()
    expect(screen.getByText(/Se renuevan el 1 de diciembre\. Mientras tanto/)).toBeInTheDocument()
    const button = screen.getByRole('button', { name: ASK })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('Ya usaste las consultas de este mes.')
    expect(await screen.findByRole('heading', { level: 3, name: 'Maceta con textura' })).toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()
    expect(requestsTo(fetchFn, IDEAS)).toHaveLength(0)
  })

  it('CP25_monthlyLimit429ShowsRenewalDate', async () => {
    const user = userEvent.setup()
    stubApi(
      ideasRoutes({
        [IDEAS]: () =>
          jsonResponse(429, {
            error: {
              code: 'monthly_limit_reached',
              message: 'Llegaste al tope.',
              details: { renewsOn: '2027-01-01' },
            },
          }),
      }),
    )
    renderIdeas()

    await ask(user)

    expect(await screen.findByText(/Llegaste al límite de consultas de diciembre/)).toBeInTheDocument()
    expect(screen.getByText(/Se renuevan el 1 de enero\./)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: ASK })).toHaveAttribute('aria-disabled', 'true')
    expect(await screen.findByRole('heading', { level: 3, name: 'Maceta con textura' })).toBeInTheDocument()
  })

  it('CP27_assistantUnavailableDisablesWithReason', async () => {
    stubApi(
      ideasRoutes({ [USAGE]: () => jsonResponse(200, usageBody({ assistantAvailable: false })) }),
    )
    renderIdeas()

    expect(await screen.findByText('El asistente no está disponible ahora')).toBeInTheDocument()
    const button = screen.getByRole('button', { name: ASK })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('El asistente no está disponible ahora.')
    expect(await screen.findByRole('heading', { name: 'Maceta con textura' })).toBeInTheDocument()
  })

  it('CP24_queryInProgressShowsWaitNotice', async () => {
    const user = userEvent.setup()
    stubApi(
      ideasRoutes({ [IDEAS]: () => errorResponse(409, 'query_in_progress', 'Ya hay una consulta en curso.') }),
    )
    renderIdeas()

    await ask(user)

    expect(
      await screen.findByText(/Todavía estamos respondiendo tu consulta anterior/),
    ).toBeInTheDocument()
    expect(screen.getByRole('button', { name: ASK })).not.toHaveAttribute('aria-disabled')
  })

  it('RF65_invalidQueryFromTheApiMarksTheField', async () => {
    const user = userEvent.setup()
    stubApi(ideasRoutes({ [IDEAS]: () => errorResponse(400, 'invalid_query', 'La consulta no es válida.') }))
    renderIdeas()

    await ask(user)

    expect(await screen.findByText('La consulta no es válida.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /Qué te gustaría hacer/ })).toBeInvalid()
  })

  it('RF65_queryOver300ShowsErrorAndDisables', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi(ideasRoutes())
    renderIdeas()
    await user.click(await screen.findByRole('textbox', { name: /Qué te gustaría hacer/ }))

    await user.paste('a'.repeat(301))

    expect(screen.getByText('La consulta tiene 301 caracteres; el máximo es 300.')).toBeInTheDocument()
    const button = screen.getByRole('button', { name: ASK })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('Acortá la consulta a 300 caracteres o menos.')
    await user.click(button)
    expect(requestsTo(fetchFn, IDEAS)).toHaveLength(0)
  })

  it('RNF22_cancelAbortsKeepsValuesAndRefetchesUsage', async () => {
    const user = userEvent.setup()
    const fetchFn = stubApi(ideasRoutes({ [IDEAS]: hangUntilAborted }))
    renderIdeas()
    await user.type(await screen.findByRole('textbox', { name: /Qué te gustaría hacer/ }), 'algo')

    await ask(user)

    expect(await screen.findByText('Buscando ideas a partir de tus piezas…')).toBeInTheDocument()
    expect(screen.getByText('Puede tardar hasta medio minuto.')).toBeInTheDocument()
    const cancel = screen.getByRole('button', { name: 'Cancelar' })
    expect(cancel).toHaveFocus()
    expect(screen.getByRole('button', { name: ASK })).toBeDisabled()
    const usageReads = requestsTo(fetchFn, USAGE).length

    await user.click(cancel)

    expect(await screen.findByText(/Cancelaste la consulta/)).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /Qué te gustaría hacer/ })).toHaveValue('algo')
    expect(screen.getByRole('heading', { level: 1, name: 'Ideas' })).toHaveFocus()
    expect(screen.queryByText(/Error/)).not.toBeInTheDocument()
    await waitFor(() => expect(requestsTo(fetchFn, USAGE).length).toBeGreaterThan(usageReads))
    expect(screen.getByRole('button', { name: ASK })).toHaveAccessibleDescription(
      'Estamos cerrando la consulta que cancelaste. Vas a poder pedir otra en unos segundos.',
    )
  })

  it('RNF22_askingIsOfferedAgainAfterTheCancelWait', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    stubApi(ideasRoutes({ [IDEAS]: hangUntilAborted }))
    renderIdeas()
    await ask(user)
    await user.click(await screen.findByRole('button', { name: 'Cancelar' }))
    expect(await screen.findByText(/Estamos cerrando la consulta/)).toBeInTheDocument()

    await act(() => vi.advanceTimersByTimeAsync(26_000))

    expect(screen.getByRole('button', { name: ASK })).not.toHaveAttribute('aria-disabled')
  })

  it('RNF22_cooldownSurvivesLeavingAndComingBack', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true })
    const user = userEvent.setup({ advanceTimers: vi.advanceTimersByTime })
    stubApi(
      ideasRoutes({
        [IDEAS]: hangUntilAborted,
        'GET /api/v1/students/me/pieces': () => jsonResponse(200, []),
      }),
    )
    renderIdeas()
    await ask(user)
    await user.click(await screen.findByRole('button', { name: 'Cancelar' }))
    await screen.findByText(/Estamos cerrando la consulta/)

    await user.click(screen.getByRole('link', { name: 'Volver a Mis piezas' }))
    await act(() => vi.advanceTimersByTimeAsync(10_000))
    await user.click(await screen.findByRole('link', { name: 'Pedir ideas' }))

    const button = await screen.findByRole('button', { name: ASK })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription(/Estamos cerrando la consulta/)

    await act(() => vi.advanceTimersByTimeAsync(17_000))

    expect(screen.getByRole('button', { name: ASK })).not.toHaveAttribute('aria-disabled')
  })

  it('RNF22_cutAt30sShowsSeedFallback', async () => {
    const user = userEvent.setup()
    const timers: { ms: number; controller: AbortController }[] = []
    const realTimeout = AbortSignal.timeout.bind(AbortSignal)
    vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
      if (ms !== 30_000) return realTimeout(ms)
      const controller = new AbortController()
      timers.push({ ms, controller })
      return controller.signal
    })
    stubApi(ideasRoutes({ [IDEAS]: hangUntilAborted }))
    renderIdeas()
    await ask(user)
    await screen.findByText('Buscando ideas a partir de tus piezas…')

    await waitFor(() => expect(timers).toHaveLength(1))
    act(() => timers[0]?.controller.abort(new DOMException('The operation timed out.', 'TimeoutError')))

    expect(
      await screen.findByText(/No pudimos traer las ideas del asistente\. Te mostramos ideas del taller\./),
    ).toBeInTheDocument()
    expect(
      screen.getByText('Si el asistente llegó a responder, la consulta se descontó.'),
    ).toBeInTheDocument()
    expect(await screen.findByRole('heading', { level: 3, name: 'Maceta con textura' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Hacer otra consulta' })).toBeInTheDocument()
  })

  it('RNF22_aFailureThatNeverArrivedSaysTheQueryWasNotCounted', async () => {
    const user = userEvent.setup()
    stubApi(ideasRoutes({ [IDEAS]: () => Promise.reject(new TypeError('Failed to fetch')) }))
    renderIdeas()

    await ask(user)

    expect(await screen.findByText('Esta consulta no se descontó.')).toBeInTheDocument()
  })

  it('RNF22_whileTheSeedLoadsAFailureShowsTheFallbackNotTheFormError', async () => {
    const user = userEvent.setup()
    let seedArrives: (response: Response) => void = () => {}
    stubApi(
      ideasRoutes({
        [SEED]: () => new Promise<Response>((resolve) => (seedArrives = resolve)),
        [IDEAS]: () => errorResponse(503, 'service_busy', 'Ocupado'),
      }),
    )
    renderIdeas()

    await ask(user)

    expect(await screen.findByText(/No pudimos traer las ideas del asistente/)).toBeInTheDocument()
    expect(screen.getByText('Cargando las ideas del taller…')).toBeInTheDocument()
    expect(screen.queryByText('Algo falló en la API. Probá de nuevo en un rato.')).not.toBeInTheDocument()
    expect(screen.queryByRole('textbox')).not.toBeInTheDocument()

    await act(async () => seedArrives(jsonResponse(200, seedBody())))

    expect(await screen.findByRole('heading', { level: 3, name: 'Maceta con textura' })).toBeInTheDocument()
    expect(screen.getByText(/No pudimos traer las ideas del asistente/)).toBeInTheDocument()
  })

  it('RNF22_withoutSeedIdeasAFailureKeepsTheFormWithAnError', async () => {
    const user = userEvent.setup()
    stubApi(
      ideasRoutes({
        [SEED]: () => errorResponse(500, 'internal_error', 'Falló'),
        [IDEAS]: () => errorResponse(503, 'service_busy', 'Ocupado'),
      }),
    )
    renderIdeas()

    await ask(user)

    expect(await screen.findByText('Algo falló en la API. Probá de nuevo en un rato.')).toBeInTheDocument()
    expect(screen.getByRole('textbox', { name: /Qué te gustaría hacer/ })).toBeInTheDocument()
  })

  it('offlineDisablesWithReason', async () => {
    stubApi(ideasRoutes())
    renderIdeas()
    await screen.findByText('Usaste 4 de 10 consultas de noviembre')

    act(() => onlineManager.setOnline(false))

    const button = screen.getByRole('button', { name: ASK })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('Sin conexión: hace falta internet para pedir ideas.')
  })

  it('usageErrorKeepsFormUsable', async () => {
    const user = userEvent.setup()
    stubApi(
      ideasRoutes({
        [USAGE]: () => errorResponse(500, 'internal_error', 'Falló'),
        [IDEAS]: () => jsonResponse(200, ideasBody()),
      }),
    )
    renderIdeas()

    expect(await screen.findByText('No pudimos cargar tus consultas')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reintentar' })).toBeInTheDocument()
    await ask(user)

    expect(await screen.findByText(/Sugerencia generada por IA/)).toBeInTheDocument()
  })

  it('usageLoadingDisablesWithReason', async () => {
    stubApi(ideasRoutes({ [USAGE]: () => new Promise<Response>(() => {}) }))
    renderIdeas()

    const button = await screen.findByRole('button', { name: ASK })
    expect(button).toHaveAttribute('aria-disabled', 'true')
    expect(button).toHaveAccessibleDescription('Cargando tus consultas…')
    expect(screen.getAllByText('Cargando tus consultas…', { selector: '[role=status]' })).toHaveLength(1)
  })

  it('abortsOnLeave', async () => {
    const user = userEvent.setup()
    let signal: AbortSignal | null | undefined
    stubApi(
      ideasRoutes({
        [IDEAS]: (request, init) => {
          signal = init?.signal
          return hangUntilAborted(request, init)
        },
      }),
    )
    const { unmount } = renderIdeas()
    await ask(user)
    await screen.findByText('Buscando ideas a partir de tus piezas…')
    expect(signal?.aborted).toBe(false)

    unmount()

    expect(signal?.aborted).toBe(true)
  })

  it('CP29_plainTextOnScreen', async () => {
    const user = userEvent.setup()
    stubApi(
      ideasRoutes({
        [IDEAS]: () =>
          jsonResponse(
            200,
            ideasBody({
              ideas: [
                {
                  title: '<img src=x onerror=alert(1)>',
                  description: '**negrita** <script>alert(1)</script>',
                  technique: 'MOLD',
                },
              ],
            }),
          ),
      }),
    )
    const { container } = renderIdeas()

    await ask(user)

    const card = (await screen.findByRole('heading', { level: 3 })).closest('li')
    expect(card).not.toBeNull()
    expect(within(card as HTMLElement).getByText('**negrita** <script>alert(1)</script>')).toBeInTheDocument()
    expect(container.querySelector('script, img')).toBeNull()
  })

  it('RF65_theWholeSeedListCanBeReadWithoutAskingAnything', async () => {
    const user = userEvent.setup()
    stubApi(ideasRoutes())
    renderIdeas()

    await user.click(await screen.findByRole('button', { name: 'Ver ideas del taller' }))

    expect(await screen.findAllByRole('listitem')).toHaveLength(seedBody().ideas.length)
  })
})
