import type { Settings } from '../api/settings'
import {
  counterProposalHint,
  hasChanges,
  settingsChange,
  settingsSchema,
  settingsWarnings,
  toFormValues,
  type SettingsFormValues,
} from './settingsForm'

const settings: Settings = {
  paymentDueDay: 10,
  absenceMaxAgeMonths: 3,
  counterProposalTtlHours: 48,
  makeupHorizonDays: 60,
  timeZone: 'America/Argentina/Buenos_Aires',
}

const initial = toFormValues(settings)

function with_(overrides: Partial<SettingsFormValues>): SettingsFormValues {
  return { ...initial, ...overrides }
}

describe('settings form', () => {
  it('RF54_hoursAreShownAsDays', () => {
    expect(toFormValues({ ...settings, counterProposalTtlHours: 24 }).counterProposalDays).toBe('1')
    expect(toFormValues({ ...settings, counterProposalTtlHours: 168 }).counterProposalDays).toBe('7')
    expect(initial).toEqual({
      paymentDueDay: '10',
      absenceMaxAgeMonths: '3',
      counterProposalDays: '2',
      makeupHorizonDays: '60',
    })
  })

  it('RF54_aNonWholeDayIsRoundedAndExplained', () => {
    const odd = { ...settings, counterProposalTtlHours: 36 }
    expect(toFormValues(odd).counterProposalDays).toBe('2')
    expect(counterProposalHint(odd)).toBe('Ahora es de 36 horas. Si lo cambiás, queda en días enteros.')
    expect(toFormValues({ ...settings, counterProposalTtlHours: 1 }).counterProposalDays).toBe('1')
    expect(counterProposalHint({ ...settings, counterProposalTtlHours: 24 })).toBeNull()
  })

  it('RF54_onlyChangedFieldsAreSent', () => {
    expect(settingsChange(initial, with_({ makeupHorizonDays: '90' }))).toEqual({ makeupHorizonDays: 90 })
    expect(settingsChange(initial, initial)).toEqual({})
  })

  it('RF54_daysAreSentAsHours', () => {
    expect(settingsChange(initial, with_({ counterProposalDays: '3' }))).toEqual({
      counterProposalTtlHours: 72,
    })
  })

  it('RF54_untouchedRoundedDeadlineIsNotSent', () => {
    const roundedInitial = toFormValues({ ...settings, counterProposalTtlHours: 36 })
    const change = settingsChange(roundedInitial, { ...roundedInitial, makeupHorizonDays: '61' })
    expect(change).toEqual({ makeupHorizonDays: 61 })
    expect(hasChanges(roundedInitial, roundedInitial)).toBe(false)
  })

  it('RF54_leadingZeroIsNotAChange', () => {
    expect(hasChanges(initial, with_({ paymentDueDay: '010' }))).toBe(false)
    expect(settingsChange(initial, with_({ paymentDueDay: '010' }))).toEqual({})
    expect(hasChanges(initial, with_({ paymentDueDay: '11' }))).toBe(true)
  })

  it('RF54_aTextThatIsNotANumberCountsAsAChangeSoTheErrorShows', () => {
    expect(hasChanges(initial, with_({ paymentDueDay: '' }))).toBe(true)
    expect(hasChanges(initial, with_({ paymentDueDay: 'abc' }))).toBe(true)
  })

  it.each([
    ['paymentDueDay', '0', '32', 31],
    ['absenceMaxAgeMonths', '0', '13', 12],
    ['counterProposalDays', '0', '8', 7],
    ['makeupHorizonDays', '0', '181', 180],
  ] as const)(
    'CU20_3a_rejectsEmptyZeroNegativeDecimalAndOutOfRange_%s',
    (field, zero, over, max) => {
      const message = `Tiene que ser un número entero del 1 al ${max}.`
      const issueOf = (text: string) => {
        const result = settingsSchema.safeParse(with_({ [field]: text }))
        return result.success ? null : result.error.issues.find((i) => i.path[0] === field)?.message
      }
      expect(issueOf('')).toBe('Ingresá un valor.')
      for (const bad of [zero, over, '-1', '1.5', 'abc']) expect(issueOf(bad)).toBe(message)
      expect(issueOf('1')).toBeNull()
      expect(issueOf(String(max))).toBeNull()
      expect(issueOf(' 5 ')).toBeNull()
    },
  )

  it('DI197_changingTheAbsenceAgeWarns', () => {
    expect(settingsWarnings(settings, { absenceMaxAgeMonths: 6 })).toHaveLength(1)
    const lowered = settingsWarnings(settings, { absenceMaxAgeMonths: 1 })
    expect(lowered).toEqual([
      'el plazo nuevo también vale para las ausencias que todavía no vencieron. Las que ya figuran como No recuperable no vuelven.',
    ])
  })

  it('DI211_loweringTheDueDayWarns', () => {
    expect(settingsWarnings(settings, { paymentDueDay: 5 })).toEqual([
      'si el día nuevo ya pasó este mes, quien no pagó el mes pasa a Adeuda ahora.',
    ])
    expect(settingsWarnings(settings, { paymentDueDay: 15 })).toEqual([])
  })

  it('DI197_DI211_bothWarningsInOrder', () => {
    const warnings = settingsWarnings(settings, { paymentDueDay: 5, absenceMaxAgeMonths: 6 })
    expect(warnings).toHaveLength(2)
    expect(warnings[0]).toMatch(/^el plazo nuevo/)
    expect(warnings[1]).toMatch(/^si el día nuevo/)
  })

  it('E6_deadlineOrHorizonAloneNeedsNoConfirmation', () => {
    expect(settingsWarnings(settings, { counterProposalTtlHours: 72, makeupHorizonDays: 90 })).toEqual([])
  })
})
