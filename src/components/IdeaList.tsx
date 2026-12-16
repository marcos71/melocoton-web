import type { Idea } from '../api/assistant'
import { techniqueLabel } from '../lib/assistant'
import styles from './IdeaList.module.css'

type IdeaListProps = {
  ideas: Idea[]
  /** The level of each idea's title, one below the heading that introduces the list. */
  headingLevel: 3 | 4
}

/** The ideas as cards: title, technique and description, always as plain text (RNF-24, CP-29). */
export function IdeaList({ ideas, headingLevel }: IdeaListProps) {
  const Title = `h${headingLevel}` as const
  return (
    <ul className={styles.list}>
      {ideas.map((idea, index) => (
        // The list never reorders and the model can repeat an idea, so the index is the stable key.
        <li key={index} className={styles.card}>
          <Title className={styles.title}>{idea.title}</Title>
          <span className={styles.technique}>{techniqueLabel(idea.technique)}</span>
          <p className={styles.description}>{idea.description}</p>
        </li>
      ))}
    </ul>
  )
}
