/// <reference types="vitest/config" />
import { defineConfig, loadEnv } from 'vite'
import react from '@vitejs/plugin-react'
import { VitePWA } from 'vite-plugin-pwa'
import { manifest } from './src/pwa/manifest.ts'
import { resolveApiUrl } from './config/apiUrl.ts'
import { cspPlugin } from './config/csp.ts'

export default defineConfig(({ mode, isPreview }) => {
  // One value for the client and the CSP (RNF-06, RNF-23, RNF-24).
  const apiUrl = resolveApiUrl({
    mode,
    fileEnv: loadEnv(mode, process.cwd(), 'VITE_'),
    processEnv: process.env,
    isPreview,
  })

  return {
    plugins: [
      react(),
      cspPlugin(apiUrl),
      VitePWA({
        // A new version takes over in the background and applies on the next
        // open, so a form is never reloaded halfway.
        registerType: 'autoUpdate',
        includeAssets: ['favicon.svg', 'icons/apple-touch-icon-180.png'],
        manifest,
        workbox: {
          // Only the app shell is cached; API calls always go to the network.
          globPatterns: ['**/*.{js,css,html,svg,png}'],
          // Deep links open the SPA shell offline too. The API is another origin: no denylist needed.
          navigateFallback: '/index.html',
        },
      }),
    ],
    // Test mode keeps its own VITE_API_URL (test.env below).
    define: mode === 'test' ? {} : { 'import.meta.env.VITE_API_URL': JSON.stringify(apiUrl) },
    build: { sourcemap: false },
    server: { port: 5173, strictPort: true },
    preview: { port: 4173, strictPort: true },
    test: {
      environment: 'jsdom',
      globals: true,
      setupFiles: ['./src/test/setup.ts'],
      restoreMocks: true,
      unstubGlobals: true,
      // Tests never depend on a developer's local .env.local.
      env: { VITE_API_URL: 'http://localhost:8080' },
    },
  }
})
