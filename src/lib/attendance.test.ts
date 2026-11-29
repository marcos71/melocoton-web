import {
  CLOSED_REASON,
  OFFLINE_REASON,
  attendanceLabel,
  correctionBlockedText,
  correctionTarget,
  markOptions,
  savedText,
  type AttendanceStatus,
} from './attendance'

const STATUSES: AttendanceStatus[] = [
  'SCHEDULED',
  'PRESENT',
  'ABSENT',
  'ABSENT_RECOVERABLE',
  'MADE_UP',
  'CANCELLED',
  'NOT_RECOVERABLE',
  'UNRECORDED',
]

const lesson = { phase: 'IN_PROGRESS', startTime: '18:00' } as const

describe('attendance texts', () => {
  it('RF49_DI104_everyStatusIsOnlyAWord', () => {
    for (const status of STATUSES) {
      expect(attendanceLabel(status)).toMatch(/^[A-ZÁÉÍÓÚ][A-Za-záéíóú ]+$/)
    }
    expect(attendanceLabel('PRESENT')).toBe('Presente')
    expect(attendanceLabel('ABSENT_RECOVERABLE')).toBe('Ausente a recuperar')
    expect(attendanceLabel('SCHEDULED')).toBe('Prevista')
    expect(attendanceLabel('MADE_UP')).toBe('Recuperada')
    expect(attendanceLabel('CANCELLED')).toBe('Cancelada')
    expect(attendanceLabel('NOT_RECOVERABLE')).toBe('No recuperable')
    expect(attendanceLabel('UNRECORDED')).toBe('Sin registrar')
  })

  it('DI103_savedText', () => {
    expect(savedText('Mateo R.', 'ABSENT_RECOVERABLE')).toBe('Guardado. Mateo R. quedó Ausente a recuperar.')
  })
})

describe('markOptions', () => {
  it('DI70_whenBothMarksAreAllowedBothAreEnabled', () => {
    expect(markOptions({ allowedMarks: ['PRESENT', 'ABSENT'] }, lesson, true)).toEqual({
      PRESENT: { enabled: true },
      ABSENT: { enabled: true },
    })
  })

  it('DI70_beforeTheStartOnlyAusenteIsEnabledAndTheReasonNamesTheHour', () => {
    const options = markOptions(
      { allowedMarks: ['ABSENT'] },
      { phase: 'UPCOMING', startTime: '18:00' },
      true,
    )
    expect(options.ABSENT).toEqual({ enabled: true })
    expect(options.PRESENT).toEqual({ enabled: false, reason: 'Presente se habilita a las 18:00.' })
  })

  it('RF49_withAClosedWindowEveryMarkSaysItCannotBeRecordedAnymore', () => {
    const options = markOptions({ allowedMarks: [] }, { phase: 'FINISHED', startTime: '18:00' }, true)
    expect(options.PRESENT).toEqual({ enabled: false, reason: CLOSED_REASON })
    expect(options.ABSENT).toEqual({ enabled: false, reason: CLOSED_REASON })
  })

  it('DI103_offlineDisablesEveryMarkWithTheConnectionReason', () => {
    const options = markOptions({ allowedMarks: ['PRESENT', 'ABSENT'] }, lesson, false)
    expect(options.PRESENT).toEqual({ enabled: false, reason: OFFLINE_REASON })
    expect(options.ABSENT).toEqual({ enabled: false, reason: OFFLINE_REASON })
  })
})

describe('correction', () => {
  it('RF49_presentCorrectsToAbsentWhenTheApiAllowsIt', () => {
    expect(correctionTarget({ status: 'PRESENT', allowedMarks: ['ABSENT'] })).toBe('ABSENT')
  })

  it('RF49_absentCorrectsToPresent', () => {
    for (const status of ['ABSENT', 'ABSENT_RECOVERABLE'] as const) {
      expect(correctionTarget({ status, allowedMarks: ['PRESENT'] })).toBe('PRESENT')
    }
  })

  it('RF49_noCorrectionWhenTheOppositeMarkIsNotAllowed', () => {
    expect(correctionTarget({ status: 'PRESENT', allowedMarks: [] })).toBeNull()
  })

  it('RF49_aMarkedMakeupHasNoCorrectionBecauseTheApiAllowsNoMarks', () => {
    expect(correctionTarget({ status: 'ABSENT', allowedMarks: [] })).toBeNull()
    expect(correctionBlockedText({ type: 'MAKEUP', status: 'ABSENT' })).toBe(
      'No se corrige: es una recuperación.',
    )
  })

  it('RF49_otherBlockedCorrectionsUseTheGenericText', () => {
    expect(correctionBlockedText({ type: 'FIXED', status: 'PRESENT' })).toBe(
      'Esta asistencia ya no se puede corregir.',
    )
  })

  it('CU18_unrecordedSaysItIsLoadedFromPendientes', () => {
    for (const type of ['FIXED', 'MAKEUP'] as const) {
      expect(correctionBlockedText({ type, status: 'UNRECORDED' })).toBe(
        'Nadie la marcó. Se carga desde Pendientes.',
      )
    }
  })

  it('RF49_aScheduledBookingHasNothingToCorrect', () => {
    expect(correctionTarget({ status: 'SCHEDULED', allowedMarks: ['PRESENT', 'ABSENT'] })).toBeNull()
  })
})
