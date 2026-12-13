import { canUsePath } from './access'

describe('canUsePath', () => {
  it('RF02_theLeadTeacherReachesTheStudentRoutesWithAnId', () => {
    expect(canUsePath('LEAD_TEACHER', '/students')).toBe(true)
    expect(canUsePath('LEAD_TEACHER', '/students/new')).toBe(true)
    expect(canUsePath('LEAD_TEACHER', '/students/12')).toBe(true)
    expect(canUsePath('LEAD_TEACHER', '/students/12/edit')).toBe(true)
    expect(canUsePath('LEAD_TEACHER', '/students/12/fixed-slot')).toBe(true)
    expect(canUsePath('LEAD_TEACHER', '/students/12/drop-in/new')).toBe(true)
  })

  it('RF02_ignoresTheQueryTheFragmentAndTheTrailingSlashOfAParameterizedPath', () => {
    expect(canUsePath('LEAD_TEACHER', '/students/12?x=1')).toBe(true)
    expect(canUsePath('LEAD_TEACHER', '/students/12/edit#top')).toBe(true)
    expect(canUsePath('LEAD_TEACHER', '/students/12/')).toBe(true)
  })

  it('RF02_aParameterNeverMatchesMoreOrFewerSegmentsThanThePattern', () => {
    expect(canUsePath('LEAD_TEACHER', '/students/12/other')).toBe(false)
    expect(canUsePath('LEAD_TEACHER', '/students/12/edit/more')).toBe(false)
    expect(canUsePath('LEAD_TEACHER', '/students/12/drop-in')).toBe(false)
    expect(canUsePath('LEAD_TEACHER', '/students//edit')).toBe(false)
    expect(canUsePath('LEAD_TEACHER', '/other/12')).toBe(false)
  })

  it.each(['STUDENT', 'ASSISTANT_TEACHER'] as const)(
    'RF02_%sNeverReachesTheStudentManagementRoutes',
    (role) => {
      expect(canUsePath(role, '/students')).toBe(false)
      expect(canUsePath(role, '/students/new')).toBe(false)
      expect(canUsePath(role, '/students/12')).toBe(false)
      expect(canUsePath(role, '/students/12/fixed-slot')).toBe(false)
    },
  )

  it('RF02_theExactPathsKeepWorking', () => {
    expect(canUsePath('LEAD_TEACHER', '/admin/assistant-teachers/new')).toBe(true)
    expect(canUsePath('ASSISTANT_TEACHER', '/today')).toBe(true)
    expect(canUsePath('ASSISTANT_TEACHER', '/admin')).toBe(false)
  })
})

describe('canUsePath: slots', () => {
  it('RF06_theLeadTeacherReachesTheSlotRoutes', () => {
    expect(canUsePath('LEAD_TEACHER', '/slots')).toBe(true)
    expect(canUsePath('LEAD_TEACHER', '/slots/new')).toBe(true)
    expect(canUsePath('LEAD_TEACHER', '/slots/7/edit')).toBe(true)
    expect(canUsePath('LEAD_TEACHER', '/slots/7/edit?x=1')).toBe(true)
    expect(canUsePath('LEAD_TEACHER', '/slots/close-lesson?slot=3&date=2026-11-26')).toBe(true)
  })

  it('RF06_aSlotPathNeverMatchesOtherShapes', () => {
    expect(canUsePath('LEAD_TEACHER', '/slots/7')).toBe(false)
    expect(canUsePath('LEAD_TEACHER', '/slots/7/edit/more')).toBe(false)
    expect(canUsePath('LEAD_TEACHER', '/slots//edit')).toBe(false)
  })

  it.each(['STUDENT', 'ASSISTANT_TEACHER'] as const)('RF06_%sNeverReachesTheSlotRoutes', (role) => {
    expect(canUsePath(role, '/slots')).toBe(false)
    expect(canUsePath(role, '/slots/new')).toBe(false)
    expect(canUsePath(role, '/slots/7/edit')).toBe(false)
    expect(canUsePath(role, '/slots/close-lesson')).toBe(false)
  })
})

describe('canUsePath: pieces', () => {
  it('CP22_aStudentCannotOpenTheVoidRoute', () => {
    expect(canUsePath('STUDENT', '/pieces/3/void')).toBe(false)
  })

  it.each(['STUDENT', 'ASSISTANT_TEACHER', 'LEAD_TEACHER'] as const)(
    'everyRoleOpensPieceDetailRoutes_%s',
    (role) => {
      expect(canUsePath(role, '/pieces')).toBe(true)
      expect(canUsePath(role, '/pieces/new')).toBe(true)
      expect(canUsePath(role, '/pieces/3')).toBe(true)
      expect(canUsePath(role, '/pieces/3/edit')).toBe(true)
      expect(canUsePath(role, '/pieces/3/other')).toBe(false)
    },
  )

  it.each(['ASSISTANT_TEACHER', 'LEAD_TEACHER'] as const)(
    'RF56_%sOpensTheVoidRoute',
    (role) => {
      expect(canUsePath(role, '/pieces/3/void')).toBe(true)
      expect(canUsePath(role, '/pieces/3/void?x=1')).toBe(true)
    },
  )

  it('RF02_theAssistantTeacherStillCannotOpenTheLeadRoutes', () => {
    expect(canUsePath('ASSISTANT_TEACHER', '/slots/new')).toBe(false)
    expect(canUsePath('ASSISTANT_TEACHER', '/students/3')).toBe(false)
  })
})

describe('canUsePath: pending', () => {
  it.each(['LEAD_TEACHER', 'ASSISTANT_TEACHER'] as const)('DI94_%sReachesPending', (role) => {
    expect(canUsePath(role, '/pending')).toBe(true)
  })

  it('DI94_aStudentCannotUsePending', () => {
    expect(canUsePath('STUDENT', '/pending')).toBe(false)
  })
})

describe('canUsePath: make-ups', () => {
  const resolvePaths = [
    '/pending/makeup-requests/1',
    '/pending/makeup-requests/1/reject',
    '/pending/makeup-requests/1/counter-propose',
  ]
  const studentPaths = ['/students/1/calendar', '/students/1/makeup']

  it.each([...resolvePaths, ...studentPaths])('RF16_theLeadTeacherOpens_%s', (path) => {
    expect(canUsePath('LEAD_TEACHER', path)).toBe(true)
    expect(canUsePath('LEAD_TEACHER', `${path}?x=1`)).toBe(true)
  })

  it.each([...resolvePaths, ...studentPaths])('RF02_theAssistantTeacherCannotOpen_%s', (path) => {
    expect(canUsePath('ASSISTANT_TEACHER', path)).toBe(false)
  })

  it.each(resolvePaths)('RF02_aStudentCannotOpen_%s', (path) => {
    expect(canUsePath('STUDENT', path)).toBe(false)
  })

  it('CU07_onlyTheStudentOpensTheRequestScreenOfTheCalendar', () => {
    expect(canUsePath('STUDENT', '/calendar')).toBe(true)
    expect(canUsePath('STUDENT', '/calendar/makeup?absence=3')).toBe(true)
    expect(canUsePath('LEAD_TEACHER', '/calendar/makeup')).toBe(false)
    expect(canUsePath('ASSISTANT_TEACHER', '/calendar/makeup')).toBe(false)
  })

  it('RF16_aMakeupPathNeverMatchesOtherShapes', () => {
    expect(canUsePath('LEAD_TEACHER', '/pending/makeup-requests')).toBe(false)
    expect(canUsePath('LEAD_TEACHER', '/pending/makeup-requests/1/approve')).toBe(false)
    expect(canUsePath('LEAD_TEACHER', '/students/1/calendar/more')).toBe(false)
  })

  it('DI231_onlyTheStudentReachesMyProfile', () => {
    expect(canUsePath('STUDENT', '/home/profile')).toBe(true)
    expect(canUsePath('LEAD_TEACHER', '/home/profile')).toBe(false)
    expect(canUsePath('ASSISTANT_TEACHER', '/home/profile')).toBe(false)
  })
})
