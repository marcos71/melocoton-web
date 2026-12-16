import type { AssistantUsage, IdeasResponse } from '../api/assistant'
import { jsonResponse, type RouteHandler } from '../test/utils'

/** Responses of the Ideas screen (10) for the tests. */

export const USAGE = 'GET /api/v1/students/me/assistant/usage'
export const SEED = 'GET /api/v1/assistant/seed-ideas'
export const IDEAS = 'POST /api/v1/students/me/assistant/ideas'

export function usageBody(overrides: Partial<AssistantUsage> = {}): AssistantUsage {
  return { used: 4, limit: 10, renewsOn: '2026-12-01', assistantAvailable: true, ...overrides }
}

export const seedIdea = {
  title: 'Maceta con textura',
  description: 'Una maceta pequeña con sellos en la superficie.',
  technique: 'PINCH',
} as const

export function seedBody() {
  return { ideas: [seedIdea, { ...seedIdea, title: 'Plato de plancha', technique: 'SLAB' as const }] }
}

export function ideasBody(overrides: Partial<IdeasResponse> = {}): IdeasResponse {
  return {
    callId: 1,
    source: 'AI',
    degradationReason: null,
    remainingQueriesThisMonth: 5,
    ideas: [
      { title: 'Taza con asa de chorizo', description: 'Una taza hecha con chorizitos.', technique: 'COIL' },
      { title: 'Bowl pellizcado', description: 'Un bowl chico para el desayuno.', technique: 'PINCH' },
    ],
    ...overrides,
  }
}

/** The two reads the screen makes on entering; `extra` adds the POST or replaces a read. */
export function ideasRoutes(extra: Record<string, RouteHandler> = {}): Record<string, RouteHandler> {
  return {
    [USAGE]: () => jsonResponse(200, usageBody()),
    [SEED]: () => jsonResponse(200, seedBody()),
    ...extra,
  }
}

/** A POST that never answers until the call is aborted, as the browser does. */
export const hangUntilAborted: RouteHandler = (_request, init) =>
  new Promise<Response>((_resolve, reject) => {
    init?.signal?.addEventListener('abort', () => reject(init.signal?.reason))
  })
