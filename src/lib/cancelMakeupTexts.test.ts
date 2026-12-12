import { cancelDialogTexts, cancelSuccessText } from './cancelMakeupTexts'

const makeup = { lessonDate: '2026-11-10', startTime: '18:00', originalLessonDate: '2026-10-29', originalKind: 'ABSENCE' as const }

const exceptional = { ...makeup, originalLessonDate: '2026-10-15', originalKind: 'EXCEPTIONAL' as const }

describe('cancelMakeupTexts', () => {
  it('CP07_onTimeDialogSaysTheRecoveryIsReturned', () => {
    expect(cancelDialogTexts(makeup, false, 'student')).toEqual({
      title: '¿Cancelar la recuperación del mar 10 de nov, 18:00?',
      description: 'Faltan más de 24 horas: se te devuelve la recuperación de octubre.',
      confirmLabel: 'Cancelar recuperación',
    })
  })

  it('CP07_lateDialogNamesTheAbsenceThatBecomesNoRecuperable', () => {
    const texts = cancelDialogTexts(makeup, true, 'teacher')
    expect(texts.description).toBe(
      'Faltan menos de 24 horas: no se le devuelve la recuperación de octubre y su ausencia del jue 29 de oct pasa a No recuperable.',
    )
    expect(texts.confirmLabel).toBe('Cancelar igual')
  })

  it('CP07_successTextFollowsEntitlementRestored', () => {
    expect(cancelSuccessText(makeup, true, 'student')).toBe(
      'Recuperación cancelada. Se te devolvió la recuperación de octubre.',
    )
    expect(cancelSuccessText(makeup, false, 'teacher')).toBe(
      'Recuperación cancelada. No se devolvió la recuperación de octubre: la ausencia quedó No recuperable.',
    )
  })

  it('DI202_exceptionalDialogReturnsTheExceptionalOnTime', () => {
    expect(cancelDialogTexts(exceptional, false, 'student')).toEqual({
      title: '¿Cancelar la recuperación del mar 10 de nov, 18:00?',
      description:
        'Faltan más de 24 horas: se te devuelve la recuperación excepcional de la clase del jue 15 de oct.',
      confirmLabel: 'Cancelar recuperación',
    })
    expect(cancelDialogTexts(exceptional, false, 'teacher').description).toBe(
      'Faltan más de 24 horas: se le devuelve la recuperación excepcional de la clase del jue 15 de oct.',
    )
  })

  it('DI202_exceptionalLateDialogKeepsTheMonthUntouched', () => {
    const student = cancelDialogTexts(exceptional, true, 'student')
    expect(student.description).toBe(
      'Faltan menos de 24 horas: no se te devuelve la recuperación excepcional de la clase del jue 15 de oct. Tu recuperación del mes no cambia.',
    )
    expect(student.confirmLabel).toBe('Cancelar igual')
    expect(cancelDialogTexts(exceptional, true, 'teacher').description).toBe(
      'Faltan menos de 24 horas: no se le devuelve la recuperación excepcional de la clase del jue 15 de oct. Su recuperación del mes no cambia.',
    )
  })

  it('DI202_exceptionalSuccessFollowsEntitlementRestored', () => {
    expect(cancelSuccessText(exceptional, true, 'student')).toBe(
      'Recuperación cancelada. Se te devolvió la recuperación excepcional de la clase del jue 15 de oct.',
    )
    expect(cancelSuccessText(exceptional, true, 'teacher')).toBe(
      'Recuperación cancelada. Se le devolvió la recuperación excepcional de la clase del jue 15 de oct.',
    )
    expect(cancelSuccessText(exceptional, false, 'student')).toBe(
      'Recuperación cancelada. No se devolvió la recuperación excepcional de la clase del jue 15 de oct.',
    )
  })

  it('DI202_exceptionalWithoutTheLessonDateDropsTheLesson', () => {
    const unknown = { ...exceptional, originalLessonDate: null }
    expect(cancelDialogTexts(unknown, false, 'student').description).toBe(
      'Faltan más de 24 horas: se te devuelve la recuperación excepcional.',
    )
    expect(cancelSuccessText(unknown, false, 'student')).toBe(
      'Recuperación cancelada. No se devolvió la recuperación excepcional.',
    )
  })

  it('DI202_exceptionalTextsNeverTalkAboutAnAbsence', () => {
    const texts = [
      cancelDialogTexts(exceptional, false, 'student').description,
      cancelDialogTexts(exceptional, true, 'student').description,
      cancelDialogTexts(exceptional, true, 'teacher').description,
      cancelSuccessText(exceptional, true, 'student'),
      cancelSuccessText(exceptional, false, 'teacher'),
    ]
    for (const text of texts) expect(text).not.toMatch(/No recuperable|ausencia/)
  })
})
