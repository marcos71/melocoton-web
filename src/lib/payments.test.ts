import {
  byLessonTime,
  closedSpanDebt,
  conceptLabel,
  formatAmount,
  formatMonthList,
  formatPeriod,
  formatPeriodTitle,
  hasCents,
  methodLabel,
  parseAmount,
  paymentDescription,
  prepaymentLabel,
  recentPeriods,
  standingLabel,
} from './payments'

describe('closedSpanDebt', () => {
  const dropIn = { active: true, enrollmentType: 'DROP_IN', monthlyStartDate: null } as const
  const monthly = { active: true, enrollmentType: 'MONTHLY', monthlyStartDate: '2026-11-02' } as const

  it('DI175_dropInDebtIsAllFromClosedSpans', () => {
    expect(closedSpanDebt({ ...dropIn, owedMonths: ['2026-09', '2026-10'] })).toEqual(['2026-09', '2026-10'])
  })

  it('DI175_monthlyDebtBeforeStartIsFromClosedSpans', () => {
    expect(closedSpanDebt({ ...monthly, owedMonths: ['2026-09', '2026-10', '2026-11'] })).toEqual([
      '2026-09',
      '2026-10',
    ])
  })

  it('DI175_currentSpanDebtIsNotBlocking', () => {
    expect(closedSpanDebt({ ...monthly, owedMonths: ['2026-11', '2026-12'] })).toEqual([])
    expect(closedSpanDebt({ ...monthly, active: false, owedMonths: ['2026-09'] })).toEqual([])
  })
})

describe('payments', () => {
  it('RF34_formatsAMonthInTwoForms', () => {
    expect(formatPeriod('2026-11')).toBe('noviembre 2026')
    expect(formatPeriodTitle('2026-11')).toBe('Noviembre 2026')
    expect(formatPeriod('2027-01')).toBe('enero 2027')
  })

  it('RF37_joinsTheOwedMonths', () => {
    expect(formatMonthList([])).toBe('')
    expect(formatMonthList(['2026-10'])).toBe('octubre 2026')
    expect(formatMonthList(['2026-10', '2026-11'])).toBe('octubre 2026 y noviembre 2026')
    expect(formatMonthList(['2026-09', '2026-10', '2026-11'])).toBe(
      'septiembre 2026, octubre 2026 y noviembre 2026',
    )
  })

  it('RF34_formatsAmountsWithThousandDots', () => {
    expect(formatAmount(25000)).toBe('$ 25.000')
    expect(formatAmount(999)).toBe('$ 999')
    expect(formatAmount(1234567)).toBe('$ 1.234.567')
  })

  it('RF34_labelsTheValuesOfThePayment', () => {
    expect(methodLabel('CASH')).toBe('Efectivo')
    expect(methodLabel('TRANSFER')).toBe('Transferencia')
    expect(conceptLabel('MONTHLY_FEE')).toBe('Mensualidad')
    expect(conceptLabel('DROP_IN_CLASS')).toBe('Clase suelta')
    expect(standingLabel('UP_TO_DATE')).toBe('Al día')
    expect(standingLabel('IN_ARREARS')).toBe('Adeuda')
    expect(prepaymentLabel('PREPAID')).toBe('Con pago previo')
    expect(prepaymentLabel('NOT_PREPAID')).toBe('Sin pago previo')
  })

  it('RF37_describesAPayment', () => {
    expect(paymentDescription({ concept: 'MONTHLY_FEE', period: '2026-11' })).toBe(
      'Mensualidad de noviembre 2026',
    )
    expect(paymentDescription({ concept: 'DROP_IN_CLASS', lessonDate: '2026-11-12' })).toBe(
      'Clase suelta del jueves 12 de noviembre',
    )
    expect(paymentDescription({ concept: 'DROP_IN_CLASS', lessonDate: null })).toBe('Clase suelta')
  })

  it('RF34_parsesWholePesosOnly', () => {
    expect(parseAmount('25000')).toBe(25000)
    expect(parseAmount('25.000')).toBe(25000)
    expect(parseAmount(' 1.234.567 ')).toBe(1234567)
    expect(parseAmount('25,5')).toBeNull()
    expect(parseAmount('25.5')).toBeNull()
    expect(parseAmount('')).toBeNull()
    expect(parseAmount('0')).toBeNull()
    expect(parseAmount('abc')).toBeNull()
    expect(parseAmount('2147483647')).toBe(2147483647)
    expect(parseAmount('2147483648')).toBeNull()
  })

  it('RF34_detectsAmountsWithCents', () => {
    expect(hasCents('25,5')).toBe(true)
    expect(hasCents('25.50')).toBe(true)
    expect(hasCents('25.000')).toBe(false)
    expect(hasCents('25000')).toBe(false)
    expect(hasCents('')).toBe(false)
  })

  it('DI132_listsTheCurrentMonthAndTheElevenBefore', () => {
    const periods = recentPeriods('2026-11-05', 12)
    expect(periods).toHaveLength(12)
    expect(periods[0]).toBe('2026-11')
    expect(periods[11]).toBe('2025-12')
    expect(recentPeriods('2026-02-10', 3)).toEqual(['2026-02', '2026-01', '2025-12'])
  })

  it('RF34_sortsClassesByDateAndThenByStartTime', () => {
    const classes = [
      { lessonDate: '2026-11-19', startTime: '10:00' },
      { lessonDate: '2026-11-12', startTime: '18:00' },
      { lessonDate: '2026-11-12', startTime: '10:00' },
    ]
    expect([...classes].sort(byLessonTime)).toEqual([
      { lessonDate: '2026-11-12', startTime: '10:00' },
      { lessonDate: '2026-11-12', startTime: '18:00' },
      { lessonDate: '2026-11-19', startTime: '10:00' },
    ])
  })
})
