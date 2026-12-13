/**
 * Query keys shared by the api modules. They live apart so a module can invalidate another one's
 * queries without importing it, which would make the modules depend on each other.
 */

export const studentsQueryKey = ['students'] as const
export const studentsListKey = [...studentsQueryKey, 'list'] as const
export const studentDetailKey = (id: number) => [...studentsQueryKey, 'detail', id] as const
/** The light list the piece pickers read (DI-85); student writes refresh it. */
export const studentDirectoryRootKey = [...studentsQueryKey, 'directory'] as const
export const enrollmentChangeImpactRootKey = ['enrollment-change-impact'] as const
export const enrollmentChangeImpactKey = (id: number, to?: 'MONTHLY' | 'DROP_IN') =>
  to === undefined
    ? ([...enrollmentChangeImpactRootKey, id] as const)
    : ([...enrollmentChangeImpactRootKey, id, to] as const)

/** Common prefix of every payment query: invalidating it refreshes all of them. */
export const paymentsQueryKey = ['payments'] as const
export const paymentStandingsRootKey = [...paymentsQueryKey, 'standings'] as const
export const studentPaymentsKey = (studentId: number) =>
  [...paymentsQueryKey, 'student', studentId] as const

export const withdrawalsKey = ['withdrawals'] as const

/** Common prefix of every make-up query, the student's calendar included. */
export const makeupsKey = ['makeups'] as const

/**
 * The student's Inicio read (next lesson, payment standing, piece counts). Make-up writes
 * (requests, approvals and cancellations of the student's make-up bookings) invalidate it from
 * their own module, which is why it lives here.
 */
export const myHomeKey = ['myHome'] as const
