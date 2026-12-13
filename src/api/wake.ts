import { API_URL } from './baseUrl'

/** Render's free plan puts the API to sleep after about 15 minutes without traffic. */
export const IDLE_MS = 14 * 60_000
/** Longest a wake-up ping is waited for; after that the waiting calls go ahead on their own. */
export const WAKE_TIMEOUT_MS = 90_000

export type WakeState = 'awake' | 'waking'

export interface WakeGate {
  /** Resolves when the API is believed awake, or when waking it failed or took too long. Rejects if `signal` aborts. */
  ready(signal?: AbortSignal): Promise<void>
  /** Records that the API just answered something. */
  markAnswered(): void
  getState(): WakeState
  subscribe(listener: () => void): () => void
}

interface WakeGateOptions {
  /** Any HTTP response resolves it, a 503 included; a network failure or an abort rejects it. */
  ping: (signal: AbortSignal) => Promise<unknown>
  now: () => number
  idleMs?: number
  timeoutMs?: number
}

/**
 * Lets calls wait for a sleeping API once, instead of each one timing out.
 * Concurrent callers share a single ping. Whatever its result, they are released
 * afterwards: a failure here is reported by their own request.
 */
export function createWakeGate({
  ping,
  now,
  idleMs = IDLE_MS,
  timeoutMs = WAKE_TIMEOUT_MS,
}: WakeGateOptions): WakeGate {
  let lastAnswerAt: number | null = null
  let waking: Promise<void> | null = null
  const listeners = new Set<() => void>()

  const notify = () => listeners.forEach((listener) => listener())
  const isAwake = () => lastAnswerAt !== null && now() - lastAnswerAt < idleMs

  function startWaking(): Promise<void> {
    if (waking) return waking
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout> | undefined
    const timedOut = new Promise<void>((resolve) => {
      timer = setTimeout(() => {
        controller.abort()
        resolve()
      }, timeoutMs)
    })
    const answered = ping(controller.signal).then(
      () => {
        lastAnswerAt = now()
      },
      () => undefined,
    )
    const current = Promise.race([answered, timedOut]).finally(() => {
      clearTimeout(timer)
      waking = null
      notify()
    })
    waking = current
    notify()
    return current
  }

  return {
    ready(signal) {
      if (signal?.aborted) return Promise.reject(signal.reason)
      if (isAwake()) return Promise.resolve()
      const wake = startWaking()
      if (!signal) return wake
      return new Promise<void>((resolve, reject) => {
        const onAbort = () => reject(signal.reason)
        signal.addEventListener('abort', onAbort, { once: true })
        void wake.then(() => {
          signal.removeEventListener('abort', onAbort)
          resolve()
        })
      })
    },
    markAnswered() {
      lastAnswerAt = now()
    },
    getState: () => (waking ? 'waking' : 'awake'),
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
  }
}

/** Plain fetch, not apiClient: the client waits on this gate. */
function pingHealth(signal: AbortSignal): Promise<Response> {
  return globalThis.fetch(`${API_URL}/api/v1/health`, { signal })
}

export const wakeGate = createWakeGate({ ping: pingHealth, now: () => Date.now() })
