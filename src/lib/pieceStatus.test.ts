import {
  PIECE_STATUSES,
  PIECE_STATUS_HINT,
  historyEntryText,
  pendingActionLabel,
  pieceDate,
  piecesSummary,
  pieceStatusLabel,
  pieceStatusPlural,
  pieceStep,
} from './pieceStatus'

describe('pieceStatus', () => {
  it('RN04_knowsTheFourStatusesInOrder', () => {
    expect(PIECE_STATUSES.map(pieceStatusLabel)).toEqual([
      'En proceso',
      'Bizcochada',
      'Esmaltada',
      'Terminada',
    ])
    expect(PIECE_STATUSES.map(pieceStep)).toEqual([1, 2, 3, 4])
  })

  it('CU15_pluralsNameAGroupOfPieces', () => {
    expect(PIECE_STATUSES.map(pieceStatusPlural)).toEqual([
      'En proceso',
      'Bizcochadas',
      'Esmaltadas',
      'Terminadas',
    ])
  })

  it('DI86_everyStatusHasItsSentence', () => {
    for (const status of PIECE_STATUSES) expect(PIECE_STATUS_HINT[status]).not.toBe('')
  })

  it('RF28_datesAreOnTheWorkshopCalendar', () => {
    // 01:00 UTC is still the day before in Buenos Aires.
    expect(pieceDate('2026-10-30T01:00:00Z')).toBe('29 de oct de 2026')
  })

  it('RF28_aCreationReadsPiezaCreadaEn', () => {
    expect(
      historyEntryText({ eventType: 'CREATED', newStatus: 'IN_PROGRESS', occurredAt: '2026-10-29T15:00:00Z' }),
    ).toBe('29 de oct de 2026 · Pieza creada en En proceso')
  })

  it('RF28_anAdvanceReadsFromTo', () => {
    expect(
      historyEntryText({
        eventType: 'ADVANCED',
        previousStatus: 'BISQUE_FIRED',
        newStatus: 'GLAZED',
        occurredAt: '2026-10-29T15:00:00Z',
      }),
    ).toBe('29 de oct de 2026 · Bizcochada a Esmaltada')
  })
})

describe('Hoy pieces summary (DI-92, DI-100)', () => {
  it('DI100_labelsEachPendingAction', () => {
    expect(pendingActionLabel('BISQUE_FIRING')).toBe('para hornear (bizcocho)')
    expect(pendingActionLabel('GLAZING')).toBe('para esmaltar')
    expect(pendingActionLabel('FINAL_FIRING')).toBe('para hornear (final)')
  })

  it('DI92_summarizesInPluralWithTheGroupsInTheOrderOfTheRoad', () => {
    expect(
      piecesSummary([
        { pendingAction: 'FINAL_FIRING' },
        { pendingAction: 'GLAZING' },
        { pendingAction: 'GLAZING' },
        { pendingAction: 'BISQUE_FIRING' },
      ]),
    ).toBe('4 piezas · 1 para hornear (bizcocho) · 2 para esmaltar · 1 para hornear (final)')
  })

  it('DI92_summarizesASinglePieceInSingular', () => {
    expect(piecesSummary([{ pendingAction: 'GLAZING' }])).toBe('1 pieza · 1 para esmaltar')
  })

  it('DI92_noPiecesSaysSoInPlainText', () => {
    expect(piecesSummary([])).toBe('Sin piezas activas')
  })
})

