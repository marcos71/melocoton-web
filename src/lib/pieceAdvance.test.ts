import { ApiError, networkError } from '../api/errors'
import { advanceErrorNotice } from './pieceAdvance'

const piece = { id: 3, name: 'Taza con asa' }

describe('advanceErrorNotice', () => {
  it('D34_aStatusConflictSaysSomeoneChangedThePiece', () => {
    const notice = advanceErrorNotice(new ApiError(409, 'status_conflict', 'Cambió.'), piece)
    expect(notice.kind).toBe('error')
    expect(notice.text).toContain('Alguien cambió Taza con asa mientras tanto.')
  })

  it('D34_aVoidedPieceInTheConflictSaysItWasVoided', () => {
    const error = new ApiError(409, 'status_conflict', 'Cambió.', {
      details: { pieces: [{ id: 3, name: 'Taza con asa', reason: 'VOIDED' }] },
    })
    expect(advanceErrorNotice(error, piece).text).toBe(
      'No se aplicó el cambio. Taza con asa fue anulada mientras tanto.',
    )
  })

  it('RF30_aNotFoundSaysTheVoidedPiece', () => {
    const notice = advanceErrorNotice(new ApiError(404, 'not_found', 'No existe.'), piece)
    expect(notice.text).toContain('fue anulada')
  })

  it('RF30_aTimeoutTellsToCheckThePiece', () => {
    const notice = advanceErrorNotice(networkError(new Error('x'), 'timeout'), piece)
    expect(notice.text).toBe(
      'La API tardó demasiado. No sabemos si se guardó: revisá la pieza antes de intentar de nuevo.',
    )
  })
})
