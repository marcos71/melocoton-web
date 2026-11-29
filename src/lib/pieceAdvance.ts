import { actionErrorText } from '../api/actionErrors'
import { ApiError } from '../api/errors'
import { pieceConflictDetails } from '../api/pieces'
import type { NoticeData } from './navState'

const CHANGE_TIMEOUT_TEXT =
  'La API tardó demasiado. No sabemos si se guardó: revisá la pieza antes de intentar de nuevo.'

/** The error notice of an individual advance (6g), shared by Piezas and Hoy. */
export function advanceErrorNotice(error: unknown, piece: { id: number; name: string }): NoticeData {
  const conflicting = error instanceof ApiError ? pieceConflictDetails(error) : null
  const voided =
    (error instanceof ApiError && error.status === 404) ||
    (conflicting?.some((entry) => entry.id === piece.id && entry.reason === 'VOIDED') ?? false)
  if (voided) {
    return { kind: 'error', text: `No se aplicó el cambio. ${piece.name} fue anulada mientras tanto.` }
  }
  const changed =
    error instanceof ApiError && (error.code === 'status_conflict' || error.code === 'invalid_transition')
  if (changed) {
    return {
      kind: 'error',
      text: `No se aplicó el cambio. Alguien cambió ${piece.name} mientras tanto. Actualizamos la lista: revisá su estado y volvé a intentar.`,
    }
  }
  return { kind: 'error', text: actionErrorText(error, { onTimeout: CHANGE_TIMEOUT_TEXT }) }
}
