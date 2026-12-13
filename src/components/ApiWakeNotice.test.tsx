import { act, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { createWakeGate } from '../api/wake'
import { ApiWakeNotice, NOTICE_DELAY_MS } from './ApiWakeNotice'

describe('ApiWakeNotice', () => {
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  function startWaking() {
    let answer: () => void = () => undefined
    const gate = createWakeGate({
      ping: () => new Promise<void>((resolve) => (answer = resolve)),
      now: () => Date.now(),
    })
    return { gate, answer: () => answer() }
  }

  it('RNF02_isHiddenWhileTheServerIsAwake', () => {
    const { gate } = startWaking()
    render(<ApiWakeNotice gate={gate} />)
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('RNF02_isHiddenBeforeTwoSecondsOfWaiting', () => {
    const { gate } = startWaking()
    render(<ApiWakeNotice gate={gate} />)

    act(() => void gate.ready())
    act(() => void vi.advanceTimersByTime(NOTICE_DELAY_MS - 1))

    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })

  it('RNF02_showsItsTextAfterTwoSecondsAndHidesWhenTheServerAnswers', async () => {
    const { gate, answer } = startWaking()
    render(<ApiWakeNotice gate={gate} />)

    act(() => void gate.ready())
    act(() => void vi.advanceTimersByTime(NOTICE_DELAY_MS))

    expect(screen.getByRole('status')).toHaveTextContent('Conectando con el servidor…')
    expect(screen.getByRole('status')).toHaveTextContent('puede tardar hasta un minuto')

    await act(async () => {
      answer()
      await Promise.resolve()
    })
    expect(screen.queryByRole('status')).not.toBeInTheDocument()
  })
})
