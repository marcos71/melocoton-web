import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { createWakeGate } from './wake'

const IDLE_MS = 14 * 60_000
const TIMEOUT_MS = 90_000

function setup() {
  let clock = 1_000
  const pings: { resolve: (r: unknown) => void; reject: (e: unknown) => void; signal: AbortSignal }[] = []
  const ping = vi.fn(
    (signal: AbortSignal) =>
      new Promise<unknown>((resolve, reject) => {
        pings.push({ resolve, reject, signal })
      }),
  )
  const gate = createWakeGate({ ping, now: () => clock, idleMs: IDLE_MS, timeoutMs: TIMEOUT_MS })
  return { gate, ping, pings, advance: (ms: number) => (clock += ms) }
}

describe('createWakeGate', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('RNF02_firstCallPingsOnceAndWaitsForTheAnswer', async () => {
    const { gate, ping, pings } = setup()
    let released = false
    const ready = gate.ready().then(() => (released = true))

    await Promise.resolve()
    expect(ping).toHaveBeenCalledTimes(1)
    expect(gate.getState()).toBe('waking')
    expect(released).toBe(false)

    pings[0]?.resolve(new Response(null, { status: 200 }))
    await ready
    expect(released).toBe(true)
    expect(gate.getState()).toBe('awake')
  })

  it('RNF02_concurrentCallsShareOnePing', async () => {
    const { gate, ping, pings } = setup()
    const all = Promise.all([gate.ready(), gate.ready(), gate.ready()])

    pings[0]?.resolve(new Response(null, { status: 503 }))
    await all
    expect(ping).toHaveBeenCalledTimes(1)
  })

  it('RNF02_recentAnswerSkipsThePing', async () => {
    const { gate, ping, pings, advance } = setup()
    const first = gate.ready()
    pings[0]?.resolve(new Response())
    await first
    advance(IDLE_MS - 1)

    await gate.ready()

    expect(ping).toHaveBeenCalledTimes(1)
  })

  it('RNF02_markAnsweredCountsAsAwake', async () => {
    const { gate, ping } = setup()
    gate.markAnswered()

    await gate.ready()

    expect(ping).not.toHaveBeenCalled()
  })

  it('RNF02_pingsAgainAfterTheIdleTime', async () => {
    const { gate, ping, pings, advance } = setup()
    const first = gate.ready()
    pings[0]?.resolve(new Response())
    await first
    advance(IDLE_MS)

    void gate.ready()

    expect(ping).toHaveBeenCalledTimes(2)
  })

  it('RNF02_aNetworkFailureReleasesTheWaiters', async () => {
    const { gate, pings } = setup()
    const ready = gate.ready()

    pings[0]?.reject(new TypeError('Failed to fetch'))

    await expect(ready).resolves.toBeUndefined()
    expect(gate.getState()).toBe('awake')
  })

  it('RNF02_aFailedPingIsTriedAgainByTheNextCall', async () => {
    const { gate, ping, pings } = setup()
    const first = gate.ready()
    pings[0]?.reject(new TypeError('Failed to fetch'))
    await first

    void gate.ready()

    expect(ping).toHaveBeenCalledTimes(2)
  })

  it('RNF02_aPingTimeoutReleasesTheWaiters', async () => {
    const { gate, pings } = setup()
    const ready = gate.ready()

    await vi.advanceTimersByTimeAsync(TIMEOUT_MS)

    await expect(ready).resolves.toBeUndefined()
    expect(pings[0]?.signal.aborted).toBe(true)
    expect(gate.getState()).toBe('awake')
  })

  it('RNF02_anAbortRejectsWithItsReasonAndLeavesOthersWaiting', async () => {
    const { gate, pings } = setup()
    const controller = new AbortController()
    const aborted = gate.ready(controller.signal)
    let otherReleased = false
    const other = gate.ready().then(() => (otherReleased = true))

    controller.abort(new Error('cancelled'))

    await expect(aborted).rejects.toThrow('cancelled')
    expect(otherReleased).toBe(false)
    pings[0]?.resolve(new Response())
    await other
    expect(otherReleased).toBe(true)
  })

  it('RNF02_anAlreadyAbortedSignalRejectsWithoutPinging', async () => {
    const { gate, ping } = setup()

    await expect(gate.ready(AbortSignal.abort(new Error('gone')))).rejects.toThrow('gone')
    expect(ping).not.toHaveBeenCalled()
  })

  it('RNF02_notifiesSubscribersWhenWakingStartsAndEnds', async () => {
    const { gate, pings } = setup()
    const listener = vi.fn()
    const unsubscribe = gate.subscribe(listener)

    const ready = gate.ready()
    expect(listener).toHaveBeenCalledTimes(1)
    pings[0]?.resolve(new Response())
    await ready
    expect(listener).toHaveBeenCalledTimes(2)

    unsubscribe()
    void gate.ready()
    expect(listener).toHaveBeenCalledTimes(2)
  })
})
