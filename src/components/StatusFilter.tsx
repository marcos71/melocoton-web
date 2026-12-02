import { useLayoutEffect, useRef } from 'react'
import styles from './StatusFilter.module.css'

export type StatusFilterOption<T extends string> = { value: T; label: string }

type StatusFilterProps<T extends string> = {
  options: StatusFilterOption<T>[]
  value: T
  onChange: (value: T) => void
  /** Accessible name of the group. */
  label?: string
}

/** Filter chips for a few options (DI-139): one scrolling row; the pressed chip is filled, bold and checked. */
export function StatusFilter<T extends string>({
  options,
  value,
  onChange,
  label = 'Filtrar por estado',
}: StatusFilterProps<T>) {
  const row = useRef<HTMLDivElement>(null)

  // Keep the pressed chip in view (a deep link may select one that is off-screen); horizontal only, the page never jumps.
  // Layout effect: it measures and scrolls before paint, so the row never shows at the start first.
  useLayoutEffect(() => {
    const container = row.current
    const chip = container?.querySelector<HTMLElement>('[aria-pressed="true"]')
    if (!container || !chip) return
    const start = container.scrollLeft
    const end = start + container.clientWidth
    if (chip.offsetLeft < start || chip.offsetLeft + chip.offsetWidth > end) {
      container.scrollLeft = chip.offsetLeft - 8
    }
  }, [value, options])

  return (
    <div ref={row} role="group" aria-label={label} className={styles.chips}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          className={value === option.value ? `${styles.chip} ${styles.pressed}` : styles.chip}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
