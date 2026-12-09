import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { apiClient, type ApiClient } from './client'
import { ApiError, callApi, neverArrived, retryRead } from './errors'
import type { components } from './schema'
import {
  enrollmentChangeImpactKey,
  studentDetailKey,
  studentDirectoryRootKey,
  studentsListKey,
} from './queryKeys'
import { refreshAfterStudentChange } from './studentRefresh'

export {
  enrollmentChangeImpactKey,
  enrollmentChangeImpactRootKey,
  studentDetailKey,
  studentDirectoryRootKey,
  studentsListKey,
  studentsQueryKey,
} from './queryKeys'

export type StudentItem = components['schemas']['StudentItemResponse']
export type StudentProfile = components['schemas']['StudentProfileResponse']
export type UpcomingLesson = components['schemas']['UpcomingLessonResponse']
export type StudentDirectoryEntry = components['schemas']['StudentDirectoryEntryResponse']
export type CreateStudentRequest = components['schemas']['CreateStudentRequest']
export type UpdateStudentRequest = components['schemas']['UpdateStudentRequest']

export type EmailAlreadyUsedDetails = components['schemas']['EmailAlreadyUsedDetails']

export type EnrollmentType = components['schemas']['EnrollmentTypeRequest']['enrollmentType']
export type EnrollmentChangeImpact = components['schemas']['EnrollmentChangeImpactResponse']
export type EnrollmentChange = components['schemas']['EnrollmentChangeResponse']

export type StatusFilter = 'ACTIVE' | 'INACTIVE' | 'ALL'
export type StudentsFilters = {
  status: StatusFilter
  enrollmentType?: 'MONTHLY' | 'DROP_IN'
  slotId?: number
}

export const studentDirectoryKey = (status: StatusFilter) =>
  [...studentDirectoryRootKey, status] as const

const emailAlreadyUsedSchema = z.object({ studentId: z.number(), studentName: z.string() })

/** The student that owns the email an `email_already_used` error names (DI-59), or null when it is a teacher's. */
export function emailOwnerFrom(error: unknown): EmailAlreadyUsedDetails | null {
  if (!(error instanceof ApiError) || error.code !== 'email_already_used') return null
  const parsed = emailAlreadyUsedSchema.safeParse(error.details)
  return parsed.success ? parsed.data : null
}

/** GET /api/v1/students. */
export function listStudents(
  filters: StudentsFilters,
  client: ApiClient = apiClient,
): Promise<StudentItem[]> {
  return callApi(() => client.GET('/api/v1/students', { params: { query: filters } }))
}

/** GET /api/v1/students/directory: id, name, phone and active, sorted by name. */
export function listStudentDirectory(
  status: StatusFilter,
  client: ApiClient = apiClient,
): Promise<StudentDirectoryEntry[]> {
  return callApi(() =>
    client.GET('/api/v1/students/directory', { params: { query: { status } } }),
  )
}

/** GET /api/v1/students/{id}. */
export function getStudent(id: number, client: ApiClient = apiClient): Promise<StudentProfile> {
  return callApi(() => client.GET('/api/v1/students/{id}', { params: { path: { id } } }))
}

/** POST /api/v1/students (CU-02). */
export function createStudent(
  input: CreateStudentRequest,
  client: ApiClient = apiClient,
): Promise<StudentProfile> {
  return callApi(() => client.POST('/api/v1/students', { body: input }))
}

/** PATCH /api/v1/students/{id}: only the fields present change. */
export function updateStudent(
  id: number,
  input: UpdateStudentRequest,
  client: ApiClient = apiClient,
): Promise<StudentProfile> {
  return callApi(() =>
    client.PATCH('/api/v1/students/{id}', { params: { path: { id } }, body: input }),
  )
}

/** GET /api/v1/students/{id}/enrollment-change-impact (RF-05, D-26). */
export function getEnrollmentChangeImpact(
  id: number,
  to: EnrollmentType,
  client: ApiClient = apiClient,
): Promise<EnrollmentChangeImpact> {
  return callApi(() =>
    client.GET('/api/v1/students/{id}/enrollment-change-impact', {
      params: { path: { id }, query: { to } },
    }),
  )
}

/** POST /api/v1/students/{id}/change-enrollment-type (RF-05). */
export function changeEnrollmentType(
  id: number,
  enrollmentType: EnrollmentType,
  client: ApiClient = apiClient,
): Promise<EnrollmentChange> {
  return callApi(() =>
    client.POST('/api/v1/students/{id}/change-enrollment-type', {
      params: { path: { id } },
      body: { enrollmentType },
    }),
  )
}

/** POST /api/v1/students/{id}/reactivate (RF-46). */
export function reactivateStudent(
  id: number,
  enrollmentType: EnrollmentType,
  client: ApiClient = apiClient,
): Promise<StudentProfile> {
  return callApi(() =>
    client.POST('/api/v1/students/{id}/reactivate', {
      params: { path: { id } },
      body: { enrollmentType },
    }),
  )
}

export function useStudentsQuery(filters: StudentsFilters) {
  return useQuery({
    queryKey: [...studentsListKey, filters],
    queryFn: () => listStudents(filters),
  })
}

export function useStudentDirectoryQuery(status: StatusFilter) {
  return useQuery({
    queryKey: studentDirectoryKey(status),
    queryFn: () => listStudentDirectory(status),
  })
}

/** A missing student is not fixed by trying again, so a 404 is not retried. */
const RETRIES = 1

export function useStudentQuery(id: number) {
  return useQuery({
    queryKey: studentDetailKey(id),
    queryFn: () => getStudent(id),
    enabled: Number.isInteger(id) && id > 0,
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < RETRIES,
  })
}

export function useCreateStudent() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: CreateStudentRequest) => createStudent(input),
    onSuccess: (student) => {
      queryClient.setQueryData(studentDetailKey(student.id), student)
      void queryClient.invalidateQueries({ queryKey: studentsListKey })
      void queryClient.invalidateQueries({ queryKey: studentDirectoryRootKey })
    },
  })
}

export function useUpdateStudent(id: number) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (input: UpdateStudentRequest) => updateStudent(id, input),
    onSuccess: (student) => {
      queryClient.setQueryData(studentDetailKey(id), student)
      void queryClient.invalidateQueries({ queryKey: studentsListKey })
      void queryClient.invalidateQueries({ queryKey: studentDirectoryRootKey })
    },
    onError: (error) => {
      // A 404 means the student is gone: the profile read has to find out.
      if (error instanceof ApiError && error.status === 404) {
        void queryClient.invalidateQueries({ queryKey: studentDetailKey(id) })
      }
    },
  })
}

export function useEnrollmentChangeImpactQuery(id: number, to: EnrollmentType) {
  return useQuery({
    queryKey: enrollmentChangeImpactKey(id, to),
    queryFn: () => getEnrollmentChangeImpact(id, to),
    enabled: Number.isInteger(id) && id > 0,
    retry: retryRead,
  })
}

/**
 * Teacher actions on a student share this shape. `networkMode: 'always'` makes them fail at once
 * when offline instead of firing later (that would be an automatic retry).
 */
function useStudentAction<Result>(
  id: number,
  send: (enrollmentType: EnrollmentType) => Promise<Result>,
  profileOf: (result: Result) => StudentProfile,
) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: send,
    networkMode: 'always',
    onSuccess: (result) => {
      queryClient.setQueryData(studentDetailKey(id), profileOf(result))
      void refreshAfterStudentChange(queryClient, id, { detailWritten: true })
    },
    onError: (error) => {
      // An API error or a timeout mean the student and the impact on screen may be old.
      if (neverArrived(error)) return
      void queryClient.invalidateQueries({ queryKey: studentDetailKey(id) })
      void queryClient.invalidateQueries({ queryKey: enrollmentChangeImpactKey(id) })
    },
  })
}

export function useChangeEnrollmentType(id: number) {
  return useStudentAction(
    id,
    (enrollmentType) => changeEnrollmentType(id, enrollmentType),
    (result) => result.student,
  )
}

export function useReactivateStudent(id: number) {
  return useStudentAction(
    id,
    (enrollmentType) => reactivateStudent(id, enrollmentType),
    (profile) => profile,
  )
}
