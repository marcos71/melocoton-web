import { describe, expect, it } from 'vitest'
import { resolveApiUrl } from './apiUrl'

const none = {}
const production = (processEnv: Record<string, string>, fileEnv: Record<string, string> = {}) =>
  resolveApiUrl({ mode: 'production', fileEnv, processEnv })

describe('resolveApiUrl', () => {
  it('RNF23_productionWithoutTheVariableThrows', () => {
    expect(() => production({})).toThrow('Falta VITE_API_URL')
  })

  it('RNF23_productionIgnoresEnvFiles', () => {
    expect(() => production({}, { VITE_API_URL: 'http://192.168.1.10:8080' })).toThrow('Falta VITE_API_URL')
  })

  it.each([
    ['http://api.onrender.com', 'https'],
    ['https://localhost', 'localhost'],
    ['https://192.168.1.10', 'IP'],
    ['https://printer.local', '.local'],
    ['https://api.onrender.com/', 'origen'],
    ['https://api.onrender.com/api', 'origen'],
  ])('RNF06_productionRejects %s', (value) => {
    expect(() => production({ VITE_API_URL: value })).toThrow(/VITE_API_URL/)
  })

  it('RNF06_productionAcceptsAnHttpsOrigin', () => {
    expect(production({ VITE_API_URL: 'https://melocoton-api.onrender.com' })).toBe(
      'https://melocoton-api.onrender.com',
    )
  })

  it('RNF23_checkFallsBackToAPlaceholder', () => {
    expect(resolveApiUrl({ mode: 'check', fileEnv: none, processEnv: none })).toBe('https://api.example.invalid')
  })

  it('checkStillRequiresAnOriginOnly', () => {
    expect(() =>
      resolveApiUrl({ mode: 'check', fileEnv: { VITE_API_URL: 'https://a.test/x' }, processEnv: none }),
    ).toThrow(/origen/)
  })

  it('RNF23_previewDoesNotValidateAnything', () => {
    expect(
      resolveApiUrl({ mode: 'production', fileEnv: none, processEnv: { VITE_API_URL: 'http://x' }, isPreview: true }),
    ).toBe('https://api.example.invalid')
  })

  it('devFallsBackToLocalhost', () => {
    expect(resolveApiUrl({ mode: 'development', fileEnv: none, processEnv: none })).toBe('http://localhost:8080')
  })

  it('devUsesTheEnvFileValue', () => {
    expect(
      resolveApiUrl({ mode: 'development', fileEnv: { VITE_API_URL: 'http://192.168.1.5:8080' }, processEnv: none }),
    ).toBe('http://192.168.1.5:8080')
  })
})
