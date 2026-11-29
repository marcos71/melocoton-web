import { act, renderHook } from '@testing-library/react'
import { onlineManager } from '@tanstack/react-query'
import { useOnline } from './useOnline'

afterEach(() => onlineManager.setOnline(true))

describe('useOnline', () => {
  it('DI103_followsTheOnlineManagerOfTheQueryClient', () => {
    const { result } = renderHook(() => useOnline())
    expect(result.current).toBe(true)

    act(() => onlineManager.setOnline(false))
    expect(result.current).toBe(false)

    act(() => onlineManager.setOnline(true))
    expect(result.current).toBe(true)
  })
})
