import { useQueryClient } from '@tanstack/react-query'
import { useCallback, useEffect, useRef, useState } from 'react'
import { actionErrorText } from '../api/actionErrors'
import { assistantKey, limitRenewsOn, useRequestIdeas, type IdeasRequest, type IdeasResponse } from '../api/assistant'
import { ApiError, NETWORK_ERROR, UNEXPECTED_RESPONSE } from '../api/errors'
import { CANCEL_COOLDOWN_MS } from '../lib/assistant'
import type { NoticeData } from '../lib/navState'

export type IdeasPhase =
  | {
      kind: 'form'
      notice: NoticeData | null
      /** The API's own message about the query (400 invalid_query). */
      queryError: string | null
      /** The student just cancelled: the focus goes back to the top of the screen. */
      afterCancel: boolean
    }
  | { kind: 'loading' }
  | { kind: 'result'; data: IdeasResponse }
  /** The call failed, was cut at 30 s, or got a 5xx: the screen falls back to the seed ideas. */
  | { kind: 'failure'; error: unknown }
  | { kind: 'quota'; renewsOn: string | null }

const CANCELLED: IdeasPhase = {
  kind: 'form',
  afterCancel: true,
  queryError: null,
  notice: {
    kind: 'info',
    text: 'Cancelaste la consulta. Si el asistente llegó a responder, cuenta como una de tus consultas del mes.',
  },
}

const INITIAL_PHASE: IdeasPhase = { kind: 'form', notice: null, queryError: null, afterCancel: false }

function formWith(notice: NoticeData): IdeasPhase {
  return { kind: 'form', notice, queryError: null, afterCancel: false }
}

/** When the wait after a cancel ends (epoch ms), kept in the cache so leaving the screen does not skip it. */
const cancelCooldownKey = [...assistantKey, 'cancel-cooldown'] as const

function isServiceFailure(error: ApiError): boolean {
  return error.code === NETWORK_ERROR || error.code === UNEXPECTED_RESPONSE || error.status >= 500
}

/** CU-IA1 4a to 4c and 2a: where each failure of the call leaves the screen. */
function phaseForError(error: unknown): IdeasPhase {
  if (!(error instanceof ApiError) || isServiceFailure(error)) return { kind: 'failure', error }
  switch (error.code) {
    case 'query_in_progress':
      return formWith({
        kind: 'warning',
        text: 'Todavía estamos respondiendo tu consulta anterior. Probá de nuevo en unos segundos.',
      })
    case 'invalid_query':
      return { kind: 'form', notice: null, queryError: error.message, afterCancel: false }
    case 'monthly_limit_reached':
      return { kind: 'quota', renewsOn: limitRenewsOn(error) }
    default:
      return formWith({ kind: 'error', text: actionErrorText(error) })
  }
}

function cooldownLeft(endsAt: unknown): number {
  return typeof endsAt === 'number' ? endsAt - Date.now() : 0
}

/**
 * The life of one request for ideas: what the screen shows (`phase`), asking, cancelling and the
 * wait after a cancel. Leaving the screen aborts the call; the usage is read again whatever happens.
 */
export function useIdeasRequest() {
  const request = useRequestIdeas()
  const queryClient = useQueryClient()
  const [phase, setPhase] = useState<IdeasPhase>(INITIAL_PHASE)
  const [cooldown, setCooldown] = useState(() => cooldownLeft(queryClient.getQueryData(cancelCooldownKey)) > 0)
  const controllerRef = useRef<AbortController | null>(null)
  const timerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)
  const { mutate } = request

  useEffect(() => {
    // Back on the screen during the wait of a previous cancel: it keeps running for what is left.
    const left = cooldownLeft(queryClient.getQueryData(cancelCooldownKey))
    if (left > 0) timerRef.current = setTimeout(() => setCooldown(false), left)
    return () => {
      controllerRef.current?.abort()
      clearTimeout(timerRef.current)
    }
  }, [queryClient])

  const ask = useCallback(
    (input: IdeasRequest) => {
      // Two quick taps both reach here before the form is gone: only the first one asks.
      if (controllerRef.current) return
      const controller = new AbortController()
      controllerRef.current = controller
      const settle = () => {
        if (controllerRef.current === controller) controllerRef.current = null
      }
      setPhase({ kind: 'loading' })
      mutate(
        { input, signal: controller.signal },
        {
          onSuccess: (data) => {
            if (!controller.signal.aborted) setPhase({ kind: 'result', data })
          },
          onError: (error) => {
            // A cancelled call comes back as an error of its own making: it is not shown.
            if (!controller.signal.aborted) setPhase(phaseForError(error))
          },
          onSettled: settle,
        },
      )
    },
    [mutate],
  )

  const cancel = useCallback(() => {
    controllerRef.current?.abort()
    controllerRef.current = null
    setPhase(CANCELLED)
    // The API may take up to its own timeout to close the cancelled query (RNF-22).
    queryClient.setQueryData(cancelCooldownKey, Date.now() + CANCEL_COOLDOWN_MS)
    setCooldown(true)
    clearTimeout(timerRef.current)
    timerRef.current = setTimeout(() => setCooldown(false), CANCEL_COOLDOWN_MS)
  }, [queryClient])

  const backToForm = useCallback(() => setPhase(INITIAL_PHASE), [])

  return { phase, cooldown, ask, cancel, backToForm }
}
