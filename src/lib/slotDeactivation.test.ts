import type { SlotDeactivationImpact } from '../api/slots'
import { confirmText, isNothing, names, requestsText, splitFixed } from './slotDeactivation'

type Student = SlotDeactivationImpact['fixedStudents'][number]

const slot = { id: 3, dayOfWeek: 4, startTime: '18:00', endTime: '20:00', capacity: 12, active: true }
const person = (id: number, name: string) => ({ id, name, phone: '11 5555-0200' })
const student = (id: number, name: string, overrides: Partial<Student> = {}): Student => ({
  ...person(id, name),
  pendingWithdrawalRequest: false,
  ...overrides,
})
const ana = student(1, 'Ana Gil')
const beto = student(2, 'Beto Paz')
const carla = student(3, 'Carla Rey', { withdrawalEffectiveDate: '2027-01-01' })
const dani = student(4, 'Dani Sosa', { withdrawalEffectiveDate: '2027-01-01' })
const withRequest = (id: number, name: string) => student(id, name, { pendingWithdrawalRequest: true })

const dated = (id: number, name: string) => ({ lessonDate: '2026-12-03', student: person(id, name) })

function impactOf(overrides: Partial<SlotDeactivationImpact> = {}): SlotDeactivationImpact {
  return {
    slot,
    fixedStudents: [],
    fixedBookings: 0,
    makeupBookings: [],
    openRequests: [],
    dropInBookings: [],
    ...overrides,
  }
}

describe('slotDeactivation: isNothing', () => {
  it('RF06_anImpactWithNothingAffectsNobody', () => {
    expect(isNothing(impactOf())).toBe(true)
  })

  it.each([
    ['a fixed student', { fixedStudents: [ana] }],
    ['a makeup booking', { makeupBookings: [dated(5, 'Cata Ruiz')] }],
    ['an open request', { openRequests: [dated(6, 'Eli Vega')] }],
    ['a drop-in booking', { dropInBookings: [dated(7, 'Fer Luna')] }],
  ])('RF06_%sMeansSomeoneIsAffected', (_, overrides) => {
    expect(isNothing(impactOf(overrides))).toBe(false)
  })
})

describe('slotDeactivation: splitFixed', () => {
  it('DI191_leavingAreThoseWithAScheduledWithdrawalAndTheRestStay', () => {
    const split = splitFixed(impactOf({ fixedStudents: [ana, carla, beto] }))

    expect(split.staying).toEqual([ana, beto])
    expect(split.leaving).toEqual([carla])
    expect(split.withRequest).toEqual([])
  })

  it('DI190_onlyStayingStudentsWithARequestAreListedWithRequest', () => {
    const pending = withRequest(8, 'Gus Mir')
    const leavingWithRequest = { ...carla, pendingWithdrawalRequest: true }
    const split = splitFixed(impactOf({ fixedStudents: [ana, pending, leavingWithRequest] }))

    expect(split.withRequest).toEqual([pending])
    expect(split.leaving).toEqual([leavingWithRequest])
  })

  it('DI191_aMissingDateCountsAsStaying', () => {
    const split = splitFixed(impactOf({ fixedStudents: [{ ...ana, withdrawalEffectiveDate: null }] }))

    expect(split.leaving).toEqual([])
    expect(split.staying).toHaveLength(1)
  })
})

describe('slotDeactivation: names and requestsText', () => {
  it('DI190_namesAreJoinedWithCommasAndY', () => {
    expect(names([ana])).toBe('Ana Gil')
    expect(names([ana, beto])).toBe('Ana Gil y Beto Paz')
    expect(names([ana, beto, carla])).toBe('Ana Gil, Beto Paz y Carla Rey')
  })

  it('DI190_requestsTextPicksSingularForOneAndPluralOtherwise', () => {
    expect(requestsText([ana], 'uno', 'varios')).toBe('uno')
    expect(requestsText([ana, beto], 'uno', 'varios')).toBe('varios')
  })
})

describe('slotDeactivation: confirmText', () => {
  it('RF06_nothingAffectedCancelsNoLesson', () => {
    expect(confirmText(impactOf())).toBe('No se cancela ninguna clase. No se puede volver a activar.')
  })

  it('RF06_oneStayingStudentUsesTheSingular', () => {
    expect(confirmText(impactOf({ fixedStudents: [ana] }))).toBe(
      '1 alumno queda sin turno fijo; se cancelan las clases de este turno que no empezaron. No se puede volver a activar.',
    )
  })

  it('RF06_severalStayingStudentsUseThePluralWithTheCount', () => {
    expect(confirmText(impactOf({ fixedStudents: [ana, beto] }))).toBe(
      '2 alumnos quedan sin turno fijo; se cancelan las clases de este turno que no empezaron. No se puede volver a activar.',
    )
  })

  it('DI191_leavingStudentsHaveTheirOwnClauseSingularAndPlural', () => {
    expect(confirmText(impactOf({ fixedStudents: [carla] }))).toContain(
      '1 alumno con baja programada queda inactivo desde hoy; ',
    )
    expect(confirmText(impactOf({ fixedStudents: [carla, dani] }))).toContain(
      '2 alumnos con baja programada quedan inactivos desde hoy; ',
    )
  })

  it('DI191_stayingAndLeavingClausesAreJoinedWithY', () => {
    expect(confirmText(impactOf({ fixedStudents: [ana, carla] }))).toMatch(
      /^1 alumno queda sin turno fijo y 1 alumno con baja programada queda inactivo desde hoy; /,
    )
  })

  it('RF06_returnedMakeupsAreCountedSingularAndPlural', () => {
    expect(confirmText(impactOf({ makeupBookings: [dated(5, 'Cata Ruiz')] }))).toBe(
      'Se cancelan las clases de este turno que no empezaron y se devuelve 1 recuperación. No se puede volver a activar.',
    )
    expect(confirmText(impactOf({ makeupBookings: [dated(5, 'Cata Ruiz'), dated(6, 'Eli Vega')] }))).toContain(
      ' y se devuelven 2 recuperaciones.',
    )
  })

  it('RF06_aDropInAloneStillCancelsLessons', () => {
    expect(confirmText(impactOf({ dropInBookings: [dated(7, 'Fer Luna')] }))).toBe(
      'Se cancelan las clases de este turno que no empezaron. No se puede volver a activar.',
    )
  })

  it('DI190_oneOrSeveralRequestsNameTheirStudents', () => {
    expect(confirmText(impactOf({ fixedStudents: [withRequest(8, 'Gus Mir')] }))).toContain(
      ', se cierra la solicitud de baja de Gus Mir.',
    )
    expect(
      confirmText(impactOf({ fixedStudents: [withRequest(8, 'Gus Mir'), withRequest(9, 'Hana Paz')] })),
    ).toContain(', se cierran las solicitudes de baja de Gus Mir y Hana Paz.')
  })
})
