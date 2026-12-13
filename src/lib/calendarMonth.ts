import { formatLessonDate, MONTHS } from './format'
import { formatPeriodTitle } from './payments'
import { addMonths, workshopToday } from './workshopTime'

export const VIEW_PARAM = 'view'
export const RECOVER_VIEW = 'recuperar'

/** The calendar's recover view (`?view=recuperar`) under the given calendar path. */
export function recoverViewPath(calendarPath: string): string {
  return `${calendarPath}?${VIEW_PARAM}=${RECOVER_VIEW}`
}

/** The month (yyyy-MM) the calendar shows, from `?month=`; anything invalid falls back to this month. */
export function monthFromParam(param: string | null, now: Date): string {
  return param !== null && /^\d{4}-(0[1-9]|1[0-2])$/.test(param) ? param : workshopToday(now).slice(0, 7)
}

/** The month (yyyy-MM) `delta` months away. */
export function shiftMonth(month: string, delta: number): string {
  return addMonths(`${month}-01`, delta).slice(0, 7)
}

/** "octubre" from "2026-10". */
export function monthOnlyName(month: string): string {
  return MONTHS[Number(month.split('-')[1]) - 1] ?? ''
}

/** "Octubre" from "2026-10", for the month buttons. */
export function monthOnlyTitle(month: string): string {
  const name = monthOnlyName(month)
  return name.charAt(0).toUpperCase() + name.slice(1)
}

/** "Noviembre 2026" from "2026-11". */
export function monthTitle(month: string): string {
  return formatPeriodTitle(month)
}

/** "29/01/2027" from "2027-01-29". */
export function formatNumericDate(date: string): string {
  const [year = '', month = '', day = ''] = date.split('-')
  return `${day}/${month}/${year}`
}

/** "Jue 5" from "2026-11-05": the month is already in the heading above. */
export function formatDayInMonth(date: string): string {
  return formatLessonDate(date).split(' de ')[0] ?? ''
}
