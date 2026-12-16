import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { apiClient, assistantApiClient, type ApiClient } from './client'
import { ApiError, callApi, retryRead } from './errors'
import type { components } from './schema'

export type IdeasRequest = components['schemas']['IdeasRequest']
export type IdeasResponse = components['schemas']['IdeasResponse']
export type Idea = components['schemas']['IdeaResponse']
export type AssistantUsage = components['schemas']['AssistantUsageResponse']
export type SeedIdeas = components['schemas']['SeedIdeasResponse']
export type AssistantLimitDetails = components['schemas']['AssistantLimitDetails']

export const assistantKey = ['assistant'] as const
export const assistantUsageKey = [...assistantKey, 'usage'] as const
export const seedIdeasKey = [...assistantKey, 'seed-ideas'] as const

/** GET /api/v1/students/me/assistant/usage (RF-68, RF-70). */
export function getAssistantUsage(client: ApiClient = apiClient): Promise<AssistantUsage> {
  return callApi(() => client.GET('/api/v1/students/me/assistant/usage'))
}

/** GET /api/v1/assistant/seed-ideas: the workshop's own ideas, always available (RF-67). */
export function getSeedIdeas(client: ApiClient = apiClient): Promise<SeedIdeas> {
  return callApi(() => client.GET('/api/v1/assistant/seed-ideas'))
}

/** POST /api/v1/students/me/assistant/ideas (CU-IA1). `signal` lets the student cancel the wait. */
export function requestIdeas(
  input: IdeasRequest,
  signal: AbortSignal,
  client: ApiClient = assistantApiClient,
): Promise<IdeasResponse> {
  return callApi(() => client.POST('/api/v1/students/me/assistant/ideas', { body: input, signal }))
}

export function useAssistantUsageQuery() {
  return useQuery({ queryKey: assistantUsageKey, queryFn: () => getAssistantUsage(), retry: retryRead })
}

/** Cached for the whole session: the list never changes while the app is open. */
export function useSeedIdeasQuery() {
  return useQuery({
    queryKey: seedIdeasKey,
    queryFn: () => getSeedIdeas(),
    staleTime: Infinity,
    retry: retryRead,
  })
}

/** Whatever the outcome, the usage is read again: a cancelled or failed call may still count (CU-IA1 5a). */
export function useRequestIdeas() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ input, signal }: { input: IdeasRequest; signal: AbortSignal }) =>
      requestIdeas(input, signal),
    onSettled: () => queryClient.invalidateQueries({ queryKey: assistantUsageKey }),
  })
}

const limitDetailsSchema = z.object({ renewsOn: z.string() }) satisfies z.ZodType<AssistantLimitDetails>

/** The renewal date of a 429 monthly_limit_reached (DI-23), or null when the details are missing. */
export function limitRenewsOn(error: ApiError): string | null {
  const parsed = limitDetailsSchema.safeParse(error.details)
  return parsed.success ? parsed.data.renewsOn : null
}
