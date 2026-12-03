import { cancelDialogTexts, cancelSuccessText } from './cancelMakeupTexts'

const makeup = { lessonDate: '2026-11-10', startTime: '18:00', originalLessonDate: '2026-10-29' }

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
})
