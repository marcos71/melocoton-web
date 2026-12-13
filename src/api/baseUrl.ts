export const DEFAULT_API_URL = 'http://localhost:8080'

/** Origin of melocoton-api: fixed at build time (see config/apiUrl.ts). */
export const API_URL: string = import.meta.env.VITE_API_URL || DEFAULT_API_URL
