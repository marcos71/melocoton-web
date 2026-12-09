import { useId } from 'react'
import styles from './ExplainerCard.module.css'

interface ExplainerCardProps {
  title: string
  items: string[]
  headingLevel?: 2 | 3
}

/** A bordered card with a short bold heading and a bulleted list of short sentences (plain text, RNF-24). */
export function ExplainerCard({ title, items, headingLevel = 2 }: ExplainerCardProps) {
  const headingId = useId()
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  return (
    <section className={styles.card} aria-labelledby={headingId}>
      <Heading id={headingId} className={styles.title}>
        {title}
      </Heading>
      <ul className={styles.list}>
        {items.map((item) => (
          <li key={item}>{item}</li>
        ))}
      </ul>
    </section>
  )
}
