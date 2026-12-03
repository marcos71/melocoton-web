import type { MakeupTarget } from '../api/makeups'

/** Identifies a lesson the student can recover in: its slot and date. */
export function targetKey(target: Pick<MakeupTarget, 'slotId' | 'lessonDate'>): string {
  return `${target.slotId}|${target.lessonDate}`
}
