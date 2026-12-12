import { ApiError } from '../api/errors'
import { closureDropIn as dropIn, closureImpact as impact } from '../test/lessonClosure'
import { apiLesson } from '../test/slots'
import {
  CLOSE_WINDOW_DAYS,
  CLOSURE_REASON_MAX,
  closureConfirmText,
  closureFailure,
  closureReasonSchema,
  closureWeeks,
  lessonDayState,
} from './lessonClosure'

// Friday 20 Nov 2026, 12:00 in the workshop.
const now = new Date('2026-11-20T15:00:00Z')

describe('closureReasonSchema', () => {
  it('CU19_aBlankReasonAsksForIt', () => {
    expect(closureReasonSchema.safeParse('   ').error?.issues[0]?.message).toBe('Escribí el motivo.')
  })

  it('CU19_aReasonOverTheLimitSaysSo', () => {
    const result = closureReasonSchema.safeParse('a'.repeat(CLOSURE_REASON_MAX + 1))

    expect(result.error?.issues[0]?.message).toBe('Hasta 500 caracteres.')
  })

  it('CU19_theReasonIsTrimmed', () => {
    expect(closureReasonSchema.parse('  Feriado  ')).toBe('Feriado')
    expect(closureReasonSchema.safeParse('a'.repeat(CLOSURE_REASON_MAX)).success).toBe(true)
  })
})

describe('closureConfirmText', () => {
  it('CU19_joinsTheNonZeroPartsInThePlural', () => {
    const text = closureConfirmText(
      impact({ fixedBookings: 3, dropIns: [dropIn(1), dropIn(2)], makeupBookings: 2, openRequests: 4 }),
    )

    expect(text).toBe(
      'Se cancelan 3 reservas, se anulan 2 clases sueltas, se devuelven 2 recuperaciones y se cancelan 4 solicitudes.',
    )
  })

  it('CU19_usesTheSingularAndLeavesOutTheZeros', () => {
    expect(closureConfirmText(impact({ fixedBookings: 1, openRequests: 1 }))).toBe(
      'Se cancela 1 reserva y se cancela 1 solicitud.',
    )
    expect(closureConfirmText(impact({ dropIns: [dropIn(1)] }))).toBe('Se anula 1 clase suelta.')
    expect(closureConfirmText(impact({ makeupBookings: 1 }))).toBe('Se devuelve 1 recuperación.')
  })

  it('DI225_withNobodyAffectedItSaysSo', () => {
    expect(closureConfirmText(impact())).toBe('Nadie queda afectado.')
  })
})

describe('lessonDayState', () => {
  it('DI224_closedWinsOverStartedAndClosable', () => {
    const lesson = apiLesson(3, '2026-11-19', { closed: true, started: true })

    expect(lessonDayState({ ...lesson, closable: true }, now)).toBe('closed')
  })

  it('DI224_aLessonThatAlreadyBeganIsStartedEvenIfMarkedClosable', () => {
    const lesson = { ...apiLesson(3, '2026-11-20', { startTime: '10:00:00' }), closable: true }

    expect(lessonDayState(lesson, now)).toBe('started')
  })

  it('DI234_aClosableLessonThatHasNotBegunIsClosable', () => {
    expect(lessonDayState({ ...apiLesson(3, '2026-11-26'), closable: true }, now)).toBe('closable')
  })

  it('DI234_otherwiseTheLessonIsUnavailable', () => {
    expect(lessonDayState(apiLesson(3, '2026-11-26'), now)).toBe('unavailable')
  })
})

describe('closureWeeks', () => {
  const dates = (weeks: ReturnType<typeof closureWeeks>) => weeks.flat().map((day) => day.date)

  it('DI234_aMondayStartGivesFourFullRows', () => {
    // Monday 14 Dec 2026 to Sunday 10 Jan 2027.
    const weeks = closureWeeks('2026-12-14')

    expect(weeks).toHaveLength(4)
    expect(dates(weeks).every((date) => date !== null)).toBe(true)
    expect(dates(weeks).length).toBe(CLOSE_WINDOW_DAYS)
  })

  it('DI234_aWednesdayStartGivesFiveRowsPaddedBeforeAndAfter', () => {
    // Wednesday 4 Nov to Tuesday 1 Dec 2026.
    const weeks = closureWeeks('2026-11-04')

    expect(weeks).toHaveLength(5)
    expect(weeks.every((week) => week.length === 7)).toBe(true)
    expect(weeks[0]?.map((day) => day.date)).toEqual([null, null, '2026-11-04', '2026-11-05', '2026-11-06', '2026-11-07', '2026-11-08'])
    expect(weeks[4]?.map((day) => day.date)).toEqual(['2026-11-30', '2026-12-01', null, null, null, null, null])
  })

  it('DI234_theFirstCellAndEveryDayOneShowTheirMonth', () => {
    const shown = closureWeeks('2026-11-04')
      .flat()
      .filter((day) => day.showMonth)
      .map((day) => day.date)

    expect(shown).toEqual(['2026-11-04', '2026-12-01'])
  })

  it('DI234_theWindowCanCrossAYear', () => {
    const shown = closureWeeks('2026-12-14')
      .flat()
      .filter((day) => day.showMonth)
      .map((day) => day.date)

    expect(shown).toEqual(['2026-12-14', '2027-01-01'])
  })

  it('DI234_theWindowIsTodayThroughTwentySevenDaysLater', () => {
    const all = dates(closureWeeks('2026-12-12')).filter((date) => date !== null)

    expect(all[0]).toBe('2026-12-12')
    expect(all[all.length - 1]).toBe('2027-01-08')
  })
})

describe('closureFailure', () => {
  const failure = (code: string, message = 'Mensaje de la API.') =>
    closureFailure(new ApiError(409, code, message), '2026-11-19')

  it('DI236_aLessonThatStartedOrWasClosedClearsTheDate', () => {
    expect(failure('lesson_already_started')).toEqual({
      kind: 'pick',
      clear: 'date',
      text: 'Esa clase ya empezó',
      footer: 'Solo se pueden cerrar clases que no empezaron. Elegí otra fecha.',
    })
    expect(failure('lesson_already_closed')).toMatchObject({
      clear: 'date',
      text: 'Esa clase ya está cerrada',
      footer: 'Ya existe un cierre para el jueves 19 de noviembre.',
    })
    expect(failure('invalid_lesson_date')).toMatchObject({ clear: 'date', text: 'Esa fecha no se puede cerrar' })
  })

  it('DI236_aSlotThatIsNoLongerActiveClearsTheSlot', () => {
    expect(failure('status_conflict')).toMatchObject({ clear: 'slot', text: 'Ese turno ya no está activo' })
    expect(failure('not_found')).toMatchObject({ clear: 'slot' })
  })

  it('DI236_aValidationErrorGoesToTheReasonField', () => {
    expect(failure('validation_error', 'El motivo es muy largo.')).toEqual({
      kind: 'reason',
      message: 'El motivo es muy largo.',
    })
  })

  it('DI236_anythingElseStaysWhereItIs', () => {
    expect(failure('internal_error')).toBeNull()
    expect(closureFailure(new Error('x'), '2026-11-19')).toBeNull()
  })
})
