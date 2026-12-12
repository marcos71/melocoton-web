import type { TodayLesson } from '../api/today'
import { defaultLessonId, lessonChipLabel, pendingCountText } from './today'

function lesson(slotId: number, phase: TodayLesson['phase'], overrides: Partial<TodayLesson> = {}): TodayLesson {
  return {
    slotId,
    phase,
    startTime: '18:00',
    endTime: '20:00',
    capacity: 8,
    occupancy: 6,
    expectedCount: 6,
    pendingAttendanceCount: 0,
    overbooked: false,
    closed: false,
    closureReason: null,
    bookings: [],
    ...overrides,
  }
}

describe('defaultLessonId', () => {
  it('CU05_theLessonInProgressWins', () => {
    expect(defaultLessonId([lesson(1, 'FINISHED'), lesson(2, 'IN_PROGRESS'), lesson(3, 'UPCOMING')])).toBe(2)
  })

  it('CU05_withNothingInProgressTheNextOneWins', () => {
    expect(defaultLessonId([lesson(1, 'FINISHED'), lesson(2, 'UPCOMING'), lesson(3, 'UPCOMING')])).toBe(2)
  })

  it('CU05_withNothingLeftTheLastFinishedOneWins', () => {
    expect(defaultLessonId([lesson(1, 'FINISHED'), lesson(2, 'FINISHED')])).toBe(2)
  })

  it('DI233_closedLessonsAreSkippedInEveryStep', () => {
    expect(defaultLessonId([lesson(1, 'IN_PROGRESS', { closed: true }), lesson(2, 'UPCOMING')])).toBe(2)
    expect(defaultLessonId([lesson(1, 'FINISHED'), lesson(2, 'UPCOMING', { closed: true })])).toBe(1)
    expect(defaultLessonId([lesson(1, 'FINISHED'), lesson(2, 'FINISHED', { closed: true })])).toBe(1)
  })

  it('DI233_withEveryLessonClosedTheLastOneWins', () => {
    expect(defaultLessonId([lesson(1, 'UPCOMING', { closed: true }), lesson(2, 'UPCOMING', { closed: true })])).toBe(2)
  })

  it('CU05_noLessonsMeansNoDefault', () => {
    expect(defaultLessonId([])).toBeNull()
  })
})

describe('lessonChipLabel', () => {
  it('CU05_namesTheHoursAndThePhase', () => {
    expect(lessonChipLabel(lesson(1, 'IN_PROGRESS'), true)).toBe('18:00 a 20:00 · en curso')
    expect(lessonChipLabel(lesson(1, 'UPCOMING'), false)).toBe('18:00 a 20:00 · sin empezar')
    expect(lessonChipLabel(lesson(1, 'FINISHED'), true)).toBe('18:00 a 20:00 · finalizada')
  })

  it('DI103_aChipNotSelectedWithPendingMarksAddsHowManyAreMissing', () => {
    expect(lessonChipLabel(lesson(1, 'FINISHED', { pendingAttendanceCount: 2 }), false)).toBe(
      '18:00 a 20:00 · finalizada · faltan 2',
    )
  })

  it('DI103_theSelectedChipDoesNotRepeatTheCount', () => {
    expect(lessonChipLabel(lesson(1, 'FINISHED', { pendingAttendanceCount: 2 }), true)).toBe(
      '18:00 a 20:00 · finalizada',
    )
  })

  it('DI103_aLessonThatHasNotStartedHasNothingToForget', () => {
    expect(lessonChipLabel(lesson(1, 'UPCOMING', { pendingAttendanceCount: 6 }), false)).toBe(
      '18:00 a 20:00 · sin empezar',
    )
  })
})

describe('lessonChipLabel: closed', () => {
  it('DI233_aClosedLessonSaysCerradaAndNeverCountsMarks', () => {
    const closed = lesson(1, 'FINISHED', { closed: true, pendingAttendanceCount: 3 })

    expect(lessonChipLabel(closed, false)).toBe('18:00 a 20:00 · cerrada')
    expect(lessonChipLabel(closed, true)).toBe('18:00 a 20:00 · cerrada')
  })
})

describe('pendingCountText', () => {
  it('DI49_saysHowManyMarksAreMissing', () => {
    expect(pendingCountText({ pendingAttendanceCount: 2, expectedCount: 6 })).toBe('Falta registrar: 2 de 6')
  })
})
