import { formatDayInMonth, formatNumericDate, monthFromParam, monthOnlyTitle, recoverViewPath, shiftMonth } from './calendarMonth'

const NOW = new Date('2026-11-05T15:00:00Z')

describe('calendarMonth', () => {
  it('RF12_theMonthComesFromTheParamOrFallsBackToThisOne', () => {
    expect(monthFromParam('2026-10', NOW)).toBe('2026-10')
    expect(monthFromParam(null, NOW)).toBe('2026-11')
    expect(monthFromParam('2026-13', NOW)).toBe('2026-11')
    expect(monthFromParam('hola', NOW)).toBe('2026-11')
  })

  it('RF12_shiftingCrossesTheYear', () => {
    expect(shiftMonth('2026-12', 1)).toBe('2027-01')
    expect(shiftMonth('2027-01', -1)).toBe('2026-12')
  })

  it('RF12_formatsTheTextsOfTheCalendar', () => {
    expect(monthOnlyTitle('2026-10')).toBe('Octubre')
    expect(formatNumericDate('2027-01-29')).toBe('29/01/2027')
    expect(formatDayInMonth('2026-11-05')).toBe('Jue 5')
  })

  it('RF12_theRecoverViewPathAddsTheViewParam', () => {
    expect(recoverViewPath('/calendar')).toBe('/calendar?view=recuperar')
    expect(recoverViewPath('/students/7/calendar')).toBe('/students/7/calendar?view=recuperar')
  })
})
