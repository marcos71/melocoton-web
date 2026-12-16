import { Link } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import { useSeedIdeasQuery, type IdeasResponse } from '../api/assistant'
import { IdeaList } from '../components/IdeaList'
import { Notice } from '../components/Notice'
import { QueryError } from '../components/QueryError'
import { remainingText } from '../lib/assistant'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import styles from './Ideas.module.css'
import screenStyles from './Screen.module.css'

const SKELETON_CARDS = [0, 1, 2]

/** The workshop's own ideas (RF-67): always there, from the cache once read. */
export function SeedIdeasSection({ focus = false }: { focus?: boolean }) {
  const seed = useSeedIdeasQuery()
  const focusHeading = useHeadingFocus()
  return (
    <section className={styles.section}>
      <h2 ref={focus ? focusHeading : undefined} tabIndex={-1} className={styles.heading}>
        Ideas del taller
      </h2>
      {seed.isPending && <p role="status">Cargando las ideas del taller…</p>}
      {seed.isError && (
        <QueryError
          title="No pudimos cargar las ideas del taller"
          reason={readErrorText(seed.error)}
          onRetry={() => void seed.refetch()}
          retrying={seed.isFetching}
        />
      )}
      {seed.data && <IdeaList ideas={seed.data.ideas} headingLevel={3} />}
    </section>
  )
}

/** 10b: the call is on its way and can be cancelled. */
export function IdeasLoading({ onCancel }: { onCancel: () => void }) {
  const focusCancel = useHeadingFocus()
  return (
    <div className={styles.section}>
      <ul className={styles.skeletons} aria-hidden="true">
        {SKELETON_CARDS.map((card) => (
          <li key={card} className={styles.skeleton} />
        ))}
      </ul>
      <p role="status">Buscando ideas a partir de tus piezas…</p>
      <p className={styles.muted}>Puede tardar hasta medio minuto.</p>
      <div className={screenStyles.actions}>
        <button type="button" className={screenStyles.button} disabled>
          Pedirle ideas al asistente
        </button>
        <button ref={focusCancel} type="button" className={screenStyles.secondaryButton} onClick={onCancel}>
          Cancelar
        </button>
      </div>
    </div>
  )
}

function OutcomeActions({ onAgain }: { onAgain: () => void }) {
  return (
    <div className={screenStyles.actions}>
      <Link className={screenStyles.secondaryButton} to="/pieces/new">
        Nueva pieza
      </Link>
      <button type="button" className={screenStyles.secondaryButton} onClick={onAgain}>
        Hacer otra consulta
      </button>
    </div>
  )
}

/** 10c (AI) and 10d (seed answer): the label is only for ideas the assistant wrote (D-56). */
export function IdeasResult({ data, onAgain }: { data: IdeasResponse; onAgain: () => void }) {
  const focusHeading = useHeadingFocus()
  const fromAi = data.source === 'AI'
  return (
    <div className={styles.section}>
      {fromAi ? (
        <Notice
          kind="info"
          text="Sugerencia generada por IA"
          footer="Son ideas para inspirarte. Consultá con la docente si son viables en el taller."
        />
      ) : (
        <Notice
          kind="warning"
          text="El asistente no está disponible ahora"
          footer="Te mostramos ideas del taller. Esta consulta no se descontó."
        />
      )}
      <h2 ref={focusHeading} tabIndex={-1} className={styles.heading}>
        {fromAi ? 'Ideas sugeridas' : 'Ideas del taller'}
      </h2>
      <IdeaList ideas={data.ideas} headingLevel={3} />
      {fromAi && <p className={styles.muted}>{remainingText(data.remainingQueriesThisMonth)}</p>}
      <OutcomeActions onAgain={onAgain} />
    </div>
  )
}

/** The assistant did not answer (network, cut at 30 s, 5xx): the workshop's ideas stand in. */
export function IdeasFallback({ neverArrived, onAgain }: { neverArrived: boolean; onAgain: () => void }) {
  return (
    <div className={styles.section}>
      <Notice
        kind="warning"
        text="No pudimos traer las ideas del asistente. Te mostramos ideas del taller."
        footer={
          neverArrived
            ? 'Esta consulta no se descontó.'
            : 'Si el asistente llegó a responder, la consulta se descontó.'
        }
      />
      <SeedIdeasSection focus />
      <OutcomeActions onAgain={onAgain} />
    </div>
  )
}
