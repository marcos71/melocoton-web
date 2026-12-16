import {
  blockReason,
  counterText,
  queryTooLongText,
  remainingText,
  renewalText,
  techniqueLabel,
  usageMonth,
} from './assistant'

const open = { used: 1, limit: 10, assistantAvailable: true }

describe('assistant texts', () => {
  it('DI52_counterText', () => {
    expect(counterText({ used: 4, limit: 10, renewsOn: '2026-12-01' })).toBe(
      'Usaste 4 de 10 consultas de noviembre',
    )
  })

  it('DI52_monthRollsOverInJanuary', () => {
    expect(usageMonth('2027-01-01')).toBe('diciembre')
    expect(renewalText('2027-01-01')).toBe('Se renuevan el 1 de enero.')
  })

  it('RF68_remainingCountPlurals', () => {
    expect(remainingText(0)).toBe('No te quedan consultas este mes.')
    expect(remainingText(1)).toBe('Te queda 1 consulta este mes.')
    expect(remainingText(5)).toBe('Te quedan 5 consultas este mes.')
  })

  it('DI257_techniqueLabels', () => {
    expect(['PINCH', 'MOLD', 'COIL', 'SLAB', 'BLOCK'].map((t) => techniqueLabel(t as 'PINCH'))).toEqual([
      'Pellizco',
      'Molde',
      'Chorizitos',
      'Plancha',
      'Bloque',
    ])
  })

  it('RF65_queryTooLongText', () => {
    expect(queryTooLongText(312)).toBe('La consulta tiene 312 caracteres; el máximo es 300.')
  })
})

describe('blockReason', () => {
  it('blocksNothingWhenAllIsWell', () => {
    expect(blockReason({ usage: open, online: true, cooldown: false })).toBeNull()
    expect(blockReason({ usage: undefined, online: true, cooldown: false })).toBeNull()
  })

  it('followsThePriorityQuotaUnavailableOfflineCooldown', () => {
    const all = { usage: { used: 10, limit: 10, assistantAvailable: false }, online: false, cooldown: true }
    expect(blockReason(all)).toBe('quota')
    expect(blockReason({ ...all, usage: { ...open, assistantAvailable: false } })).toBe('unavailable')
    expect(blockReason({ ...all, usage: open })).toBe('offline')
    expect(blockReason({ ...all, usage: open, online: true })).toBe('cooldown')
  })
})
