import '@testing-library/jest-dom/vitest'
import { tokenStore } from '../auth/tokenStore'

beforeEach(() => {
  // No session leaks from one test to the next.
  tokenStore.clear()
  window.localStorage.clear()
  // Tests never reach a real API: any request a test did not stub fails loudly.
  vi.stubGlobal('fetch', (input: Request | string | URL) => {
    const method = input instanceof Request ? input.method : 'GET'
    const url = input instanceof Request ? input.url : String(input)
    return Promise.reject(new Error(`Unstubbed request: ${method} ${url}. Stub it with stubApi.`))
  })
})
