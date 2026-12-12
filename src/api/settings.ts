import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { apiClient, type ApiClient } from './client'
import { callApi, neverArrived } from './errors'
import type { components } from './schema'

export type Settings = components['schemas']['SettingsResponse']
export type UpdateSettingsRequest = components['schemas']['UpdateSettingsRequest']

export const settingsKey = ['settings'] as const

/** GET /api/v1/settings (CU-20 step 1). */
export function getSettings(client: ApiClient = apiClient): Promise<Settings> {
  return callApi(() => client.GET('/api/v1/settings'))
}

/** PATCH /api/v1/settings (CU-20 step 4): only the fields sent change. */
export function updateSettings(
  input: UpdateSettingsRequest,
  client: ApiClient = apiClient,
): Promise<Settings> {
  return callApi(() => client.PATCH('/api/v1/settings', { body: input }))
}

export function useSettingsQuery() {
  return useQuery({ queryKey: settingsKey, queryFn: () => getSettings() })
}

export function useUpdateSettings() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateSettingsRequest) => updateSettings(input),
    // The parameters feed derived values all over the app: refetch every active query after a save, and
    // after a failure that may have reached the API (a timeout saves too). Not when it never left the device.
    onSuccess: (response) => {
      queryClient.setQueryData(settingsKey, response)
      void queryClient.invalidateQueries()
    },
    onError: (error) => {
      if (!neverArrived(error)) void queryClient.invalidateQueries()
    },
  })
}
