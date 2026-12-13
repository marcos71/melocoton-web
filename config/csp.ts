import type { Plugin } from 'vite'

/**
 * react-aria-components (pinned version) injects this fixed <style id="react-aria-pressable-style">
 * the first time a pressable renders (touch-action only). Its hash is allowed instead of
 * 'unsafe-inline'. Recompute it when upgrading the library: the test below does.
 */
export const REACT_ARIA_PRESSABLE_STYLE =
  '@layer {\n  [data-react-aria-pressable] {\n    touch-action: pan-x pan-y pinch-zoom;\n  }\n}'
export const REACT_ARIA_PRESSABLE_STYLE_HASH = 'sha256-38RhXrc7EdReTKsOm23ZPOCUgniTUUcjky8QOOrQx6o='

/** RNF-24: restrictive policy; the only remote origin the app may talk to is the API. */
export function buildCsp(apiOrigin: string): string {
  return [
    "default-src 'self'",
    "script-src 'self'",
    `style-src 'self' '${REACT_ARIA_PRESSABLE_STYLE_HASH}'`,
    "img-src 'self'",
    "font-src 'self'",
    `connect-src 'self' ${apiOrigin}`,
    "manifest-src 'self'",
    "worker-src 'self'",
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'self'",
  ].join('; ')
}

/** Injects the policy as the first child of <head>. Build only: the dev server needs inline scripts. */
export function cspPlugin(apiOrigin: string): Plugin {
  return {
    name: 'melocoton-csp',
    apply: 'build',
    transformIndexHtml() {
      return [
        {
          tag: 'meta',
          attrs: { 'http-equiv': 'Content-Security-Policy', content: buildCsp(apiOrigin) },
          injectTo: 'head-prepend',
        },
      ]
    },
  }
}
