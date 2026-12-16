import { useId } from 'react'
import styles from './SegmentedRadio.module.css'

type SegmentedRadioProps = {
  legend: string
  values: readonly number[]
  value: number
  onChange: (value: number) => void
}

/**
 * A row of numbered choices (a fieldset of native radios, so the arrow keys work). The chosen one
 * is shown by an ink fill and bold text, not by colour alone.
 */
export function SegmentedRadio({ legend, values, value, onChange }: SegmentedRadioProps) {
  const name = useId()
  return (
    <fieldset className={styles.group}>
      <legend className={styles.legend}>{legend}</legend>
      <div className={styles.segments}>
        {values.map((option) => (
          <label key={option} className={styles.segment}>
            <input
              type="radio"
              className={styles.input}
              name={name}
              value={option}
              checked={value === option}
              onChange={() => onChange(option)}
            />
            <span className={styles.label}>{option}</span>
          </label>
        ))}
      </div>
    </fieldset>
  )
}
