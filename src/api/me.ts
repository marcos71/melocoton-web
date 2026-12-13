import { useQuery } from '@tanstack/react-query'
import { apiClient, type ApiClient } from './client'
import { callApi, retryRead } from './errors'
import { myHomeKey } from './queryKeys'
import type { components } from './schema'

export type StudentHome = components['schemas']['StudentHomeResponse']
export type MyProfile = components['schemas']['MyProfileResponse']

const myProfileKey = ['myProfile'] as const

/** GET /api/v1/students/me/home: the student's Inicio in one read (CU-21). */
export function getMyHome(client: ApiClient = apiClient): Promise<StudentHome> {
  return callApi(() => client.GET('/api/v1/students/me/home'))
}

/** GET /api/v1/students/me: the student's own data, read only (DI-223). */
export function getMyProfile(client: ApiClient = apiClient): Promise<MyProfile> {
  return callApi(() => client.GET('/api/v1/students/me'))
}

export function useMyHomeQuery() {
  return useQuery({ queryKey: myHomeKey, queryFn: () => getMyHome(), retry: retryRead })
}

export function useMyProfileQuery() {
  return useQuery({ queryKey: myProfileKey, queryFn: () => getMyProfile(), retry: retryRead })
}
