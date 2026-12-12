import type { Lesson } from '../api/lessons'
import {
  CLOSE_WINDOW_DAYS,
  closureWeeks,
  lessonDayState,
  type ClosureDay,
  type LessonDayState,
} from '../lib/lessonClosure'
import {
  formatDayAndMonth,
  formatDayAndShortMonth,
  formatLongDateCapitalized,
} from '../lib/format'
import { normalizeTime } from '../lib/slotRules'
import { addDays } from '../lib/workshopTime'
import styles from './LessonCalendar.module.css'

const WEEKDAYS = [
  { initial: 'L', name: 'lunes' },
  { initial: 'M', name: 'martes' },
  { initial: 'X', name: 'miércoles' },
  { initial: 'J', name: 'jueves' },
  { initial: 'V', name: 'viernes' },
  { initial: 'S', name: 'sábado' },
  { initial: 'D', name: 'domingo' },
]

const INACTIVE_LABELS: Record<Exclude<LessonDayState, 'closable'>, string> = {
  closed: 'Cerrada',
  started: 'Ya empezó',
  unavailable: 'No disponible',
}

type Props = {
  lessons: readonly Lesson[]
  /** yyyy-MM-dd, the workshop's today: the calendar covers it and the next 27 days. */
  today: string
  now: Date
  selected: string | null
  onSelect: (date: string) => void
}

/** CU-19, DI-224, DI-234: the next 4 weeks of one slot; only the lessons that can be closed are buttons. */
export function LessonCalendar({ lessons, today, now, selected, onSelect }: Props) {
  const byDate = new Map(lessons.map((lesson) => [lesson.lessonDate, lesson]))
  const hasClosable = lessons.some((lesson) => lessonDayState(lesson, now) === 'closable')
  return (
    <div className={styles.calendar}>
      <p className={styles.caption}>
        Del {formatDayAndMonth(today)} al {formatDayAndMonth(addDays(today, CLOSE_WINDOW_DAYS - 1))}
      </p>
      <table className={styles.grid}>
        <thead>
          <tr>
            {WEEKDAYS.map(({ initial, name }) => (
              <th key={name} scope="col" className={styles.weekday}>
                <abbr title={name}>{initial}</abbr>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {closureWeeks(today).map((week) => (
            <tr key={week.find((day) => day.date)?.date}>
              {week.map((day, index) => (
                <td key={day.date ?? `empty-${index}`} className={styles.cell}>
                  {day.date && (
                    <Day
                      day={day}
                      date={day.date}
                      lesson={byDate.get(day.date)}
                      now={now}
                      selected={selected === day.date}
                      onSelect={onSelect}
                    />
                  )}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!hasClosable && <p className={styles.empty}>No hay clases para cerrar en las próximas 4 semanas.</p>}
    </div>
  )
}

type DayProps = {
  day: ClosureDay
  date: string
  lesson: Lesson | undefined
  now: Date
  selected: boolean
  onSelect: (date: string) => void
}

function Day({ day, date, lesson, now, selected, onSelect }: DayProps) {
  const number = day.showMonth ? formatDayAndShortMonth(date) : String(Number(date.slice(8)))
  const fullDate = formatLongDateCapitalized(date)
  if (!lesson) return <span className={`${styles.day} ${styles.off}`}>{number}</span>

  const state = lessonDayState(lesson, now)
  if (state !== 'closable') {
    return (
      <span className={`${styles.day} ${styles.inactive}`}>
        <span className={styles.hidden}>{`${fullDate}, ${INACTIVE_LABELS[state]}`}</span>
        <span aria-hidden="true">{number}</span>
        <span aria-hidden="true" className={styles.label}>
          {INACTIVE_LABELS[state]}
        </span>
      </span>
    )
  }

  const time = normalizeTime(lesson.startTime)
  return (
    <button
      type="button"
      aria-pressed={selected}
      className={selected ? `${styles.day} ${styles.button} ${styles.selected}` : `${styles.day} ${styles.button}`}
      onClick={() => onSelect(date)}
    >
      <span className={styles.hidden}>{`${fullDate}, ${time}`}</span>
      <span aria-hidden="true">{number}</span>
      <span aria-hidden="true" className={styles.label}>
        {selected ? 'Elegida' : time}
      </span>
    </button>
  )
}
