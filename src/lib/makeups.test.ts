import {
  approveDialogText,
  arrearsText,
  cancellationReasonLabel,
  candidateSubtitle,
  candidateUnavailableReason,
  closeReasonText,
  counterProposalDeadline,
  countToRecover,
  showRecoverHint,
  entitlementLabel,
  entitlementMonthOf,
  entitlementsToShow,
  exceptionalNote,
  monthName,
  OFFLINE_REQUEST_REASON,
  openRequest,
  originText,
  requestBlock,
  requestStatusLabel,
} from './makeups'

const online = true

describe('showRecoverHint', () => {
  it('DI248_showRecoverHintNeedsSomethingToRecoverAndNoArrears', () => {
    expect(showRecoverHint(2, 'UP_TO_DATE')).toBe(true)
    expect(showRecoverHint(2, undefined)).toBe(true)
    expect(showRecoverHint(2, 'IN_ARREARS')).toBe(false)
    expect(showRecoverHint(0, 'UP_TO_DATE')).toBe(false)
  })
})

describe('countToRecover', () => {
  it('DI247_countToRecoverSkipsReservedRecoveries', () => {
    expect(
      countToRecover([
        { kind: 'ABSENCE', entitlementStatus: 'AVAILABLE' },
        { kind: 'EXCEPTIONAL', entitlementStatus: 'RESERVED' },
      ]),
    ).toBe(1)
    expect(countToRecover([{ kind: 'ABSENCE', entitlementStatus: 'RESERVED' }])).toBe(0)
    expect(countToRecover([{ kind: 'EXCEPTIONAL', entitlementStatus: 'AVAILABLE' }])).toBe(1)
  })
})

describe('make-up labels', () => {
  it('DI147_entitlementLabels', () => {
    expect(entitlementLabel('AVAILABLE')).toBe('Disponible')
    expect(entitlementLabel('RESERVED')).toBe('En curso')
    expect(entitlementLabel('CONSUMED')).toBe('Usado')
    expect(entitlementLabel('EXPIRED')).toBe('Vencido')
  })

  it('DI104_requestStatusesAreWords', () => {
    expect(['PENDING', 'COUNTER_PROPOSED', 'APPROVED', 'REJECTED', 'CANCELLED'].map((status) =>
      requestStatusLabel(status as Parameters<typeof requestStatusLabel>[0]),
    )).toEqual(['Pendiente', 'Contrapropuesta', 'Aprobada', 'Rechazada', 'Cancelada'])
  })

  it('RF12_cancellationReasonsSpeakInTheVoiceOfTheReader', () => {
    expect(cancellationReasonLabel('STUDENT', 'student')).toBe('La cancelaste')
    expect(cancellationReasonLabel('STUDENT', 'teacher')).toBe('Cancelada por el alumno')
    expect(cancellationReasonLabel('TEACHER', 'student')).toBe('La canceló la docente')
    expect(cancellationReasonLabel('SLOT_DEACTIVATED', 'student')).toBe('Turno desactivado')
  })

  it('RF12_monthNameAndEntitlementMonth', () => {
    expect(monthName('2026-10')).toBe('octubre 2026')
    expect(entitlementMonthOf('2026-10-29')).toBe('2026-10')
  })
})

describe('approveDialogText', () => {
  it('DI202_approveTextSaysWhetherTheMonthlyRightIsUsed', () => {
    expect(approveDialogText('ABSENCE', 'Lucía P.', 'jue 15 de oct', '10:00')).toBe(
      'Reservás lugar a Lucía P. el jue 15 de oct, 10:00. Si se cancela con menos de 24 horas, el derecho no se devuelve.',
    )
    expect(approveDialogText('EXCEPTIONAL', 'Lucía P.', 'jue 15 de oct', '10:00')).toBe(
      'Reservás lugar a Lucía P. el jue 15 de oct, 10:00. Es una recuperación excepcional: no usa su recuperación del mes. Si se cancela con menos de 24 horas, no se le devuelve.',
    )
  })
})

describe('closeReasonText', () => {
  const absence = { kind: 'ABSENCE' as const }

  it('DI242_anExpiredExceptionalDoesNotMentionTheMonthlyRight', () => {
    const request = { closeReason: 'EXPIRED' as const, reason: null, original: { kind: 'EXCEPTIONAL' as const } }
    expect(closeReasonText(request, 'student')).toBe('venció.')
    expect(closeReasonText(request, 'teacher')).toBe('venció.')
  })

  it('CP09_expiredReasonText', () => {
    expect(closeReasonText({ closeReason: 'EXPIRED', reason: null, original: absence }, 'student')).toBe(
      'venció. No usaste tu recuperación del mes.',
    )
  })

  it('DI153_aRejectionShowsTheTeachersWordsAsTheyAre', () => {
    expect(closeReasonText(
        { closeReason: 'REJECTION', reason: '<b>No hay lugar</b>', original: absence },
        'student',
      )).toBe(
      '<b>No hay lugar</b>',
    )
  })

  it('RF16_everyOtherReasonHasItsText', () => {
    const texts = (
      [
        'CANCELLATION',
        'BOOKING_CANCELLED',
        'TARGET_UNAVAILABLE',
        'WORKSHOP_CLOSURE',
        'SLOT_DEACTIVATED',
        'WITHDRAWAL',
        'ENROLLMENT_CHANGE',
      ] as const
    ).map((closeReason) => closeReasonText({ closeReason, reason: null, original: absence }, 'student'))
    expect(texts).toEqual([
      'se canceló.',
      'se canceló la recuperación.',
      'la clase propuesta ya no estaba disponible.',
      'cierre del taller.',
      'se desactivó el turno.',
      'baja.',
      'cambio de modalidad.',
    ])
  })

  it('RF16_noReasonWhileTheRequestIsOpen', () => {
    expect(closeReasonText({ closeReason: null, reason: null, original: absence }, 'student')).toBeNull()
  })
})

describe('requestBlock', () => {
  const free = { standing: 'UP_TO_DATE' as const, owedMonths: [], hasOpenRequest: false, online }
  const paths = { payments: '/payments', requests: '/home' }
  const reasonOf = (state: Parameters<typeof requestBlock>[0], voice: 'student' | 'teacher') =>
    requestBlock(state, voice, paths)?.reason

  it('DI48_arrearsReasonNamesTheMonthsAndLinksToPayments', () => {
    const arrears = { ...free, standing: 'IN_ARREARS' as const, owedMonths: ['2026-10'] }
    expect(requestBlock(arrears, 'student', paths)).toEqual({
      reason: 'Adeudás octubre 2026. Cuando la docente registre tu pago vas a poder pedirla.',
      link: { to: '/payments', label: 'Ver mi estado de pago' },
    })
    expect(requestBlock(arrears, 'teacher', paths)).toEqual({
      reason: 'Adeuda octubre 2026.',
      link: { to: '/payments', label: 'Ver sus pagos' },
    })
    expect(reasonOf({ ...arrears, owedMonths: ['2026-10', '2026-11'] }, 'teacher')).toBe(
      'Adeuda octubre 2026 y noviembre 2026.',
    )
    expect(reasonOf({ ...arrears, owedMonths: [] }, 'teacher')).toBe('Adeuda la mensualidad.')
  })

  it('DI48_openRequestReasonLinksToTheRequests', () => {
    const open = { ...free, hasOpenRequest: true }
    expect(requestBlock(open, 'student', paths)).toEqual({
      reason: 'Ya tenés una solicitud abierta. Esperá la respuesta o cancelala desde Inicio.',
      link: { to: '/home', label: 'Ir a Mis solicitudes' },
    })
    expect(requestBlock(open, 'teacher', paths)).toEqual({
      reason: 'Ya tiene una solicitud pendiente: resolvela en Pendientes.',
      link: { to: '/home', label: 'Ir a Pendientes' },
    })
  })

  it('CU07_arrearsComesBeforeAnOpenRequestAndOfflineComesLast', () => {
    const both = { standing: 'IN_ARREARS' as const, owedMonths: ['2026-10'], hasOpenRequest: true, online: false }
    expect(requestBlock(both, 'teacher', paths)).toMatchObject({
      reason: 'Adeuda octubre 2026.',
      link: { to: '/payments' },
    })
    expect(reasonOf({ ...free, hasOpenRequest: true, online: false }, 'student')).toMatch(
      /^Ya tenés una solicitud abierta/,
    )
  })

  it('CU07_offlineHasAReasonButNoWayOut', () => {
    expect(requestBlock({ ...free, online: false }, 'student', paths)).toEqual({
      reason: OFFLINE_REQUEST_REASON,
      link: null,
    })
  })

  it('CU07_nothingBlocksAnUpToDateStudentWithoutRequests', () => {
    expect(requestBlock(free, 'student', paths)).toBeNull()
    expect(requestBlock({ ...free, standing: null }, 'teacher', paths)).toBeNull()
  })
})

describe('arrearsText', () => {
  it('DI48_arrearsTextSpeaksInTheVoiceOfTheReader', () => {
    expect(arrearsText(['2026-10'], 'student')).toBe(
      'Adeudás octubre 2026. Cuando la docente registre tu pago vas a poder pedirla.',
    )
    expect(arrearsText(['2026-10'], 'teacher')).toBe('Adeuda octubre 2026.')
  })
})

describe('candidateUnavailableReason', () => {
  const base = {
    kind: 'ABSENCE' as const,
    entitlementMonth: '2026-10',
    entitlementStatus: 'AVAILABLE' as const,
    requestableFrom: '2026-10-30',
  }

  it('CP05_absenceOfTodayIsRequestableFromTomorrow', () => {
    expect(candidateUnavailableReason({ ...base, requestableFrom: '2026-10-30' }, '2026-10-29', 'student')).toBe(
      'La podés pedir desde mañana.',
    )
    expect(candidateUnavailableReason({ ...base, requestableFrom: '2026-10-30' }, '2026-10-29', 'teacher')).toBe(
      'Se puede pedir desde mañana.',
    )
  })

  it('CP05_aLaterDateIsNamedAsDayAndMonth', () => {
    expect(candidateUnavailableReason({ ...base, requestableFrom: '2026-11-02' }, '2026-10-29', 'student')).toBe(
      'La podés pedir desde el 02/11.',
    )
  })

  it('CP05_requestableTodayOrBeforeHasNoReason', () => {
    expect(candidateUnavailableReason({ ...base, requestableFrom: '2026-10-29' }, '2026-10-29', 'student')).toBeUndefined()
  })

  it('CP08_aReservedEntitlementNamesTheMonth', () => {
    expect(
      candidateUnavailableReason({ ...base, entitlementStatus: 'RESERVED' }, '2026-11-05', 'student'),
    ).toBe('La recuperación de octubre ya está reservada para otra clase.')
  })

  const exceptional = { ...base, kind: 'EXCEPTIONAL' as const, entitlementMonth: null }

  it('DI217_aReservedExceptionalNamesNoMonth', () => {
    expect(
      candidateUnavailableReason({ ...exceptional, entitlementStatus: 'RESERVED' }, '2026-11-05', 'student'),
    ).toBe('La recuperación de esta clase ya está reservada.')
  })

  it('DI217_aSpentExceptionalIsNotRecoverable', () => {
    for (const entitlementStatus of ['CONSUMED', 'EXPIRED'] as const) {
      expect(candidateUnavailableReason({ ...exceptional, entitlementStatus }, '2026-11-05', 'student')).toBe(
        'Esa clase no se puede recuperar.',
      )
    }
  })

  it('DI216_anExceptionalFollowsRequestableFrom', () => {
    expect(
      candidateUnavailableReason({ ...exceptional, requestableFrom: '2026-11-02' }, '2026-10-29', 'teacher'),
    ).toBe('Se puede pedir desde el 02/11.')
    expect(candidateUnavailableReason(exceptional, '2026-11-05', 'student')).toBeUndefined()
  })
})

describe('candidateSubtitle', () => {
  it('DI240_eachKindSaysWhatItIsAndUntilWhen', () => {
    expect(candidateSubtitle({ kind: 'ABSENCE', requestDeadline: '2027-01-29' })).toBe(
      'Ausente a recuperar · hasta el 29/01/2027',
    )
    expect(candidateSubtitle({ kind: 'EXCEPTIONAL', requestDeadline: '2027-01-15' })).toBe(
      'Cancelada por cierre del taller · Recuperación excepcional · hasta el 15/01/2027',
    )
  })
})

describe('exceptionalNote', () => {
  it('DI240_speaksInTheVoiceOfTheReaderAndNamesTheLessonMonth', () => {
    expect(exceptionalNote('2026-10-15', 'student')).toBe('no usa tu recuperación de octubre')
    expect(exceptionalNote('2026-10-15', 'teacher')).toBe('no usa su recuperación de octubre')
  })
})

describe('originText', () => {
  it('DI218_pendingAndMyRequestsNameTheKindOfTheOrigin', () => {
    expect(originText('ABSENCE', 'jue 15 de oct', 'pending')).toBe('Ausencia del jue 15 de oct')
    expect(originText('EXCEPTIONAL', 'jue 15 de oct', 'pending')).toBe(
      'Clase cerrada del jue 15 de oct · Recuperación excepcional',
    )
    expect(originText('ABSENCE', '15/10', 'myRequests')).toBe('Recuperación del 15/10')
    expect(originText('EXCEPTIONAL', '15/10', 'myRequests')).toBe('Recuperación excepcional del 15/10')
  })
})

describe('openRequest', () => {
  it('DI48_findsThePendingOrCounterProposedOne', () => {
    const list = [{ status: 'APPROVED' as const, id: 1 }, { status: 'COUNTER_PROPOSED' as const, id: 2 }]
    expect(openRequest(list)?.id).toBe(2)
    expect(openRequest([{ status: 'PENDING' as const, id: 3 }])?.id).toBe(3)
    expect(openRequest([{ status: 'REJECTED' as const, id: 4 }])).toBeUndefined()
  })
})

describe('counterProposalDeadline', () => {
  const now = new Date('2026-11-09T12:00:00Z') // 09:00 in the workshop

  it('RN19_deadlineTextAndNullWhenExpired', () => {
    expect(counterProposalDeadline('2026-11-10T11:12:00Z', now)).toEqual({
      left: 'Quedan 23 h 12 min para responder',
      until: 'Vence mañana a las 08:12',
    })
    expect(counterProposalDeadline('2026-11-09T12:00:00Z', now)).toBeNull()
    expect(counterProposalDeadline('2026-11-09T11:59:00Z', now)).toBeNull()
  })

  it('RN19_underAnHourShowsOnlyMinutes', () => {
    expect(counterProposalDeadline('2026-11-09T12:45:00Z', now)).toEqual({
      left: 'Quedan 45 min para responder',
      until: 'Vence hoy a las 09:45',
    })
  })

  it('RN19_aLaterDayNamesTheDate', () => {
    expect(counterProposalDeadline('2026-11-11T12:30:00Z', now)?.until).toBe(
      'Vence el mié 11 de nov a las 09:30',
    )
  })

  it('RN19_theDayIsCountedInTheWorkshopZone', () => {
    // 01:00 UTC of the 10th is 22:00 of the 9th in the workshop: still today.
    expect(counterProposalDeadline('2026-11-10T01:00:00Z', now)?.until).toBe('Vence hoy a las 22:00')
  })
})

describe('entitlementsToShow', () => {
  const month = (entitlementMonth: string, status: 'AVAILABLE' | 'RESERVED' | 'CONSUMED' | 'EXPIRED', recoverableAbsences: number) => ({
    entitlementMonth,
    status,
    recoverableAbsences,
  })

  it('DI166_keepsMonthsWithAbsencesOrARecoveryInProgressNewestFirst', () => {
    const shown = entitlementsToShow([
      month('2026-08', 'EXPIRED', 0),
      month('2026-09', 'AVAILABLE', 2),
      month('2026-10', 'AVAILABLE', 0),
      month('2026-11', 'RESERVED', 0),
    ])
    expect(shown.map((entitlement) => entitlement.entitlementMonth)).toEqual(['2026-11', '2026-09'])
  })

  it('DI166_returnsNothingWhenNoMonthQualifies', () => {
    expect(entitlementsToShow([month('2026-10', 'CONSUMED', 0)])).toEqual([])
  })
})
