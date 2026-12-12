import type { TodayLesson } from '../api/today'

const PHASE_WORDS: Record<TodayLesson['phase'], string> = {
  UPCOMING: 'sin empezar',
  IN_PROGRESS: 'en curso',
  FINISHED: 'finalizada',
}

/**
 * The lesson Hoy opens on: the one in progress, else the next one, else the last one of the day.
 * Closed lessons come last: they have nothing to do (DI-233).
 */
export function defaultLessonId(lessons: readonly TodayLesson[]): number | null {
  const open = lessons.filter((lesson) => !lesson.closed)
  const inProgress = open.find((lesson) => lesson.phase === 'IN_PROGRESS')
  if (inProgress) return inProgress.slotId
  const upcoming = open.find((lesson) => lesson.phase === 'UPCOMING')
  if (upcoming) return upcoming.slotId
  return (open[open.length - 1] ?? lessons[lessons.length - 1])?.slotId ?? null
}

/**
 * "18:00 a 20:00 · en curso". A lesson that is not the one on screen and has marks left adds
 * " · faltan N", so an earlier lesson the teacher forgot stays visible (R-03, DI-103). A lesson
 * that has not started has nothing to forget yet, so it never adds it. A closed lesson says so and
 * has nothing to forget (DI-233).
 */
export function lessonChipLabel(lesson: TodayLesson, selected: boolean): string {
  if (lesson.closed) return `${lesson.startTime} a ${lesson.endTime} · cerrada`
  const base = `${lesson.startTime} a ${lesson.endTime} · ${PHASE_WORDS[lesson.phase]}`
  const forgotten = !selected && lesson.phase !== 'UPCOMING' && lesson.pendingAttendanceCount > 0
  return forgotten ? `${base} · faltan ${lesson.pendingAttendanceCount}` : base
}

/** "Falta registrar: 2 de 6" (DI-49). */
export function pendingCountText(lesson: Pick<TodayLesson, 'pendingAttendanceCount' | 'expectedCount'>): string {
  return `Falta registrar: ${lesson.pendingAttendanceCount} de ${lesson.expectedCount}`
}
