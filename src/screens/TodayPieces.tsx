import { useId } from 'react'
import type { TodayPiece } from '../api/today'
import { DisabledReason } from '../components/DisabledReason'
import { PieceStatusTag } from '../components/PieceStatusTag'
import { pendingActionLabel, pieceStatusLabel, piecesSummary } from '../lib/pieceStatus'
import screenStyles from './Screen.module.css'
import styles from './Today.module.css'

const OFFLINE_PIECE_REASON = 'Sin conexión. No se puede cambiar ahora.'

type TodayPiecesProps = {
  pieces: TodayPiece[]
  studentName: string
  open: boolean
  online: boolean
  onToggle: () => void
  onAdvance: (piece: TodayPiece, opener: HTMLElement) => void
}

/**
 * The active pieces of a student, folded into one line (DI-92, DI-100). Opening it and passing a
 * piece on is three taps: open, "Pasar a", Confirmar (RNF-01).
 */
export function TodayPieces({ pieces, studentName, open, online, onToggle, onAdvance }: TodayPiecesProps) {
  const listId = useId()
  if (pieces.length === 0) return <p className={styles.text}>{piecesSummary(pieces)}</p>

  return (
    <div className={styles.pieces}>
      <button type="button" className={styles.disclosure} aria-expanded={open} aria-controls={listId} onClick={onToggle}>
        <span aria-hidden="true">{open ? '▾ ' : '▸ '}</span>
        {piecesSummary(pieces)}
      </button>
      <ul id={listId} hidden={!open} className={styles.pieceList}>
        {pieces.map((piece) => (
          <li key={piece.id} className={styles.piece}>
            <span className={styles.pieceName}>{piece.name}</span>
            <PieceStatusTag status={piece.status} />
            {piece.pendingAction && <span className={styles.hint}>{pendingActionLabel(piece.pendingAction)}</span>}
            {piece.advanceTo &&
              (online ? (
                <button
                  type="button"
                  className={screenStyles.secondaryButton}
                  aria-label={`Pasar a ${pieceStatusLabel(piece.advanceTo)}: ${piece.name} de ${studentName}`}
                  onClick={(event) => onAdvance(piece, event.currentTarget)}
                >
                  Pasar a {pieceStatusLabel(piece.advanceTo)}
                </button>
              ) : (
                <DisabledReason label={`Pasar a ${pieceStatusLabel(piece.advanceTo)}`} reason={OFFLINE_PIECE_REASON} />
              ))}
          </li>
        ))}
      </ul>
    </div>
  )
}
