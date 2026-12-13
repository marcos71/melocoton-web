export const DEV_API_URL = 'http://localhost:8080'
export const CHECK_API_URL = 'https://api.example.invalid'

export interface ApiUrlInput {
  mode: string
  /** Values read from .env files (what Vite's loadEnv returns). */
  fileEnv: Record<string, string | undefined>
  /** The process environment. */
  processEnv: Record<string, string | undefined>
  /** `vite preview` only serves the built dist/: nothing is resolved or baked in. */
  isPreview?: boolean
}

const IPV4 = /^\d{1,3}(\.\d{1,3}){3}$/

function isOriginOnly(value: string): boolean {
  try {
    return new URL(value).origin === value
  } catch {
    return false
  }
}

function assertProductionUrl(value: string | undefined): string {
  if (!value) {
    throw new Error('Falta VITE_API_URL: un build de producción necesita el origen https de la API en el entorno.')
  }
  if (!isOriginOnly(value)) {
    throw new Error(`VITE_API_URL debe ser solo el origen, sin ruta, consulta ni barra final: "${value}".`)
  }
  const url = new URL(value)
  const host = url.hostname
  if (url.protocol !== 'https:') {
    throw new Error(`VITE_API_URL debe usar https (RNF-06): "${value}".`)
  }
  if (host === 'localhost' || host.endsWith('.local') || IPV4.test(host) || host.startsWith('[')) {
    throw new Error(`VITE_API_URL no puede apuntar a localhost, una IP o un host .local (RNF-23): "${value}".`)
  }
  return value
}

/**
 * Resolves the API origin baked into the bundle (RNF-06, RNF-23).
 * Production reads only the process environment, so a local .env file can
 * never reach a production build.
 */
export function resolveApiUrl({ mode, fileEnv, processEnv, isPreview = false }: ApiUrlInput): string {
  if (isPreview) return CHECK_API_URL
  if (mode === 'production') return assertProductionUrl(processEnv.VITE_API_URL)

  const configured = processEnv.VITE_API_URL ?? fileEnv.VITE_API_URL
  if (mode === 'check') {
    const value = configured || CHECK_API_URL
    if (!isOriginOnly(value)) {
      throw new Error(`VITE_API_URL debe ser solo el origen, sin ruta, consulta ni barra final: "${value}".`)
    }
    return value
  }
  return configured || DEV_API_URL
}
