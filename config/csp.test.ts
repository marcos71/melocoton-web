import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import {
  buildCsp,
  cspPlugin,
  REACT_ARIA_PRESSABLE_STYLE,
  REACT_ARIA_PRESSABLE_STYLE_HASH,
} from './csp'

const API = 'https://melocoton-api.onrender.com'

describe('buildCsp', () => {
  it('RNF24_allowsTheApiOriginInConnectSrc', () => {
    expect(buildCsp(API)).toContain(`connect-src 'self' ${API}`)
  })

  it('RNF24_hasNoUnsafeSources', () => {
    const policy = buildCsp(API)
    expect(policy).not.toContain('unsafe-inline')
    expect(policy).not.toContain('unsafe-eval')
    expect(policy).not.toContain('data:')
    expect(policy).not.toMatch(/(^|\s)\*(\s|;|$)/)
  })
})

describe('react-aria pressable stylesheet', () => {
  it('RNF24_styleSrcAllowsOnlyTheHashOfTheLibraryStylesheet', () => {
    expect(buildCsp(API)).toContain(`style-src 'self' '${REACT_ARIA_PRESSABLE_STYLE_HASH}';`)
  })

  it('RNF24_theHashMatchesTheStylesheet', () => {
    const digest = createHash('sha256').update(REACT_ARIA_PRESSABLE_STYLE).digest('base64')
    expect(`sha256-${digest}`).toBe(REACT_ARIA_PRESSABLE_STYLE_HASH)
  })

  it('RNF24_theStylesheetIsStillWhatTheInstalledLibraryInjects', () => {
    const source = readFileSync('node_modules/react-aria/dist/private/interactions/usePress.mjs', 'utf8')
    expect(source).toContain('touch-action: pan-x pan-y pinch-zoom;')
  })
})

describe('cspPlugin', () => {
  it('RNF24_injectsTheMetaAtTheStartOfHead', () => {
    const plugin = cspPlugin(API)
    expect(plugin.apply).toBe('build')
    const hook = plugin.transformIndexHtml
    const handler = typeof hook === 'function' ? hook : hook?.handler
    const tags = (handler as unknown as () => { tag: string; injectTo: string; attrs: Record<string, string> }[])()
    expect(tags).toHaveLength(1)
    expect(tags[0]?.tag).toBe('meta')
    expect(tags[0]?.injectTo).toBe('head-prepend')
    expect(tags[0]?.attrs['http-equiv']).toBe('Content-Security-Policy')
    expect(tags[0]?.attrs.content).toBe(buildCsp(API))
  })
})
