import type { Role } from '../auth/role'
import { TABS_BY_ROLE } from './tabs'

/** Screens only the lead teacher reaches (RF-02), under the account menu's "Ajustes". */
export const ADMIN_PATHS = [
  '/admin',
  '/admin/assistant-teachers',
  '/admin/assistant-teachers/new',
  '/admin/settings',
] as const

/**
 * Routes with parameters that only the lead teacher reaches (DI-46, DI-53), under the Alumnos
 * tab. A `:name` segment stands for any single segment.
 */
export const STUDENT_PATHS = [
  '/students/new',
  '/students/:id',
  '/students/:id/edit',
  '/students/:id/fixed-slot',
  '/students/:id/drop-in/new',
  '/students/:id/calendar',
  '/students/:id/makeup',
  '/students/:id/withdraw',
  '/students/:id/reactivate',
  '/students/:id/enrollment',
] as const

/** Routes of the Turnos tab beyond the list (docs/pantallas_turnos.md, 1.2): the lead teacher only. */
export const SLOT_PATHS = [
  '/slots/new',
  '/slots/close-lesson',
  '/slots/:id/edit',
  '/slots/:id/deactivate',
] as const

/** Routes of the Piezas tab beyond the list: the student's own pieces and the teachers' (docs: DI-78). */
export const PIECE_PATHS = ['/pieces/new', '/pieces/:id', '/pieces/:id/edit'] as const

/** The student's own pieces also reach Ideas (CU-IA1); teachers have no such screen. */
export const MY_PIECE_PATHS = [...PIECE_PATHS, '/pieces/ideas'] as const

/** The teachers also void pieces (RF-56); a student never reaches that route. */
export const TEACHER_PIECE_PATHS = [...PIECE_PATHS, '/pieces/:id/void'] as const

/** Routes of the Pagos tab beyond the list (DI-129, DI-130): the lead teacher only. */
export const PAYMENT_PATHS = ['/payments/new', '/payments/students/:id'] as const

/** Routes of the Calendario tab beyond the calendar itself: the student asks for a make-up (CU-07). */
export const CALENDAR_PATHS = ['/calendar/makeup'] as const

/** Resolving make-up requests (RF-16, RF-57, DI-154): the lead teacher only, reached from Pendientes. */
export const MAKEUP_REQUEST_PATHS = [
  '/pending/makeup-requests/:id',
  '/pending/makeup-requests/:id/reject',
  '/pending/makeup-requests/:id/counter-propose',
] as const

/** Resolving withdrawal requests (RF-21, DI-169): the lead teacher only, reached from Pendientes. */
export const WITHDRAWAL_REQUEST_PATHS = ['/pending/withdrawal-requests/:id'] as const

/** Routes of the student's Inicio beyond the screen itself: the withdrawal request (CU-10) and Mi perfil (CU-21, step 4). */
export const HOME_PATHS = ['/home/withdrawal', '/home/profile'] as const

/** Screens both teachers reach from the account menu (DI-94): the pending items. */
export const TEACHER_PATHS = ['/pending'] as const

export function homePath(role: Role): string {
  return TABS_BY_ROLE[role][0].path
}

export function allowedPaths(role: Role): string[] {
  const tabs = TABS_BY_ROLE[role].map((tab) => tab.path)
  switch (role) {
    case 'LEAD_TEACHER':
      return [
        ...tabs,
        ...ADMIN_PATHS,
        ...STUDENT_PATHS,
        ...SLOT_PATHS,
        ...PAYMENT_PATHS,
        ...TEACHER_PIECE_PATHS,
        ...TEACHER_PATHS,
        ...MAKEUP_REQUEST_PATHS,
        ...WITHDRAWAL_REQUEST_PATHS,
      ]
    case 'ASSISTANT_TEACHER':
      return [...tabs, ...TEACHER_PIECE_PATHS, ...TEACHER_PATHS]
    case 'STUDENT':
      return [...tabs, ...MY_PIECE_PATHS, ...CALENDAR_PATHS, ...HOME_PATHS]
  }
}

/** Whether a concrete path fits a route pattern: same segments, `:name` matching any non-empty one. */
function matchesPattern(pattern: string, pathname: string): boolean {
  const patternSegments = pattern.split('/')
  const segments = pathname.split('/')
  return (
    patternSegments.length === segments.length &&
    patternSegments.every((part, i) => (part.startsWith(':') ? !!segments[i] : part === segments[i]))
  )
}

/** Whether the role may open this path (query and fragment are ignored). */
export function canUsePath(role: Role, path: string): boolean {
  const pathname = (path.split(/[?#]/)[0] ?? '').replace(/(.)\/+$/, '$1')
  return allowedPaths(role).some((allowed) => matchesPattern(allowed, pathname))
}
