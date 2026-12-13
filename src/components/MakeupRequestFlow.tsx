import { useEffect, useRef, useState, type ReactNode } from 'react'
import { useSearchParams } from 'react-router'
import { actionErrorText, readErrorText } from '../api/actionErrors'
import { ApiError } from '../api/errors'
import {
  owedMonthsFrom,
  useMakeupCandidatesQuery,
  useMakeupTargetsQuery,
  useRequestMakeup,
  type MakeupRequest,
  type Who,
} from '../api/makeups'
import { useBackTarget } from '../layout/backTarget'
import { recoverViewPath } from '../lib/calendarMonth'
import {
  candidateUnavailableReason,
  arrearsText,
  OFFLINE_REQUEST_REASON,
  paymentsLink,
  requestBlock,
  requestsLink,
  type OriginKind,
  type Voice,
} from '../lib/makeups'
import type { PaymentStanding } from '../lib/payments'
import { useNow } from '../lib/useNow'
import { useOnline } from '../lib/useOnline'
import { workshopToday } from '../lib/workshopTime'
import styles from '../screens/Screen.module.css'
import flow from './MakeupRequestFlow.module.css'
import { targetKey } from './makeupTargetKey'
import { AbsenceStep, ReviewStep, TargetStep } from './MakeupRequestSteps'
import { Notice } from './Notice'
import { QueryError } from './QueryError'

/** CU-07, wireframe 4 with DI-48: ask to recover an absence, in three local steps. */

type Step = 1 | 2 | 3
const PAGE_SIZE = 10

export type RequestStanding = {
  standing: PaymentStanding | null
  owedMonths: readonly string[]
}

type Paths = { calendar: string; requests: string; payments: string; back: string }

function pathsFor(who: Who): Paths {
  return who === 'me'
    ? { calendar: '/calendar', requests: '/home', payments: '/payments', back: recoverViewPath('/calendar') }
    : {
        calendar: `/students/${who}/calendar`,
        requests: '/pending',
        payments: `/payments/students/${who}`,
        back: `/students/${who}`,
      }
}

type Terminal = { text: string; link: { to: string; label: string } }

/** Failures that end the flow: nothing the student can change on these steps (4e to 4h). */
function terminalFor(
  error: unknown,
  voice: Voice,
  paths: Paths,
  standing: RequestStanding | null,
  kind: OriginKind | null,
) {
  if (!(error instanceof ApiError)) return null
  const student = voice === 'student'
  const toCalendar = { to: recoverViewPath(paths.calendar), label: 'Volver al calendario' }
  switch (error.code) {
    case 'in_arrears': {
      const owed = owedMonthsFrom(error)
      return { text: arrearsText(owed.length > 0 ? owed : (standing?.owedMonths ?? []), voice), link: paymentsLink(paths.payments, voice) }
    }
    case 'absence_expired':
      return {
        text:
          kind === 'EXCEPTIONAL'
            ? 'Venció el plazo para pedir la recuperación excepcional de esa clase.'
            : 'Venció el plazo para pedir la recuperación de esa ausencia.',
        link: toCalendar,
      }
    case 'entitlement_used':
      return {
        text: 'Ya se usó la recuperación de ese mes.',
        link: { to: paths.calendar, label: student ? 'Ver mi calendario' : 'Ver su calendario' },
      }
    case 'open_request_exists':
      return {
        text: student ? 'Ya tenés una solicitud abierta.' : 'Ya tiene una solicitud abierta.',
        link: requestsLink(paths.requests, voice),
      }
    case 'absence_too_recent':
    case 'absence_not_recoverable':
    case 'enrollment_type_mismatch':
    case 'student_inactive':
    case 'not_found':
      return { text: error.message, link: toCalendar }
    default:
      return null
  }
}

const STEP_TEXTS: Record<string, string> = {
  capacity_full: 'Esa clase se llenó mientras elegías. Elegí otra fecha.',
  invalid_target: 'Esa clase ya no se puede usar. Elegí otra fecha.',
}

type MakeupRequestFlowProps = {
  who: Who
  voice: Voice
  /** The teacher's voice names the student. */
  studentName?: string
  standing: RequestStanding | null
  hasOpenRequest: boolean
  onDone: (request: MakeupRequest) => void
}

export function MakeupRequestFlow({
  who,
  voice,
  studentName,
  standing,
  hasOpenRequest,
  onDone,
}: MakeupRequestFlowProps) {
  const paths = pathsFor(who)
  const [searchParams] = useSearchParams()
  const headingRef = useRef<HTMLHeadingElement>(null)
  const now = useNow()
  const today = workshopToday(now)
  const online = useOnline()
  const send = useRequestMakeup(who)

  // `null` means "not chosen by the person yet": the entry rule (DI-48) decides.
  const [step, setStep] = useState<Step | null>(null)
  const [absenceId, setAbsenceId] = useState<number | null>(null)
  const [chosenTarget, setChosenTarget] = useState<string | null>(null)
  const [shown, setShown] = useState(PAGE_SIZE)
  const [stepError, setStepError] = useState<string | null>(null)
  const [sendError, setSendError] = useState<string | null>(null)
  const [terminal, setTerminal] = useState<Terminal | null>(null)

  useBackTarget({
    to: paths.back,
    label: who === 'me' ? 'Calendario' : (studentName ?? 'Ficha'),
  })

  const candidatesQuery = useMakeupCandidatesQuery(who)
  const candidates = candidatesQuery.data ?? []
  const chooseable = (id: number | null) => {
    const found = candidates.find((candidate) => candidate.bookingId === id)
    return found && candidateUnavailableReason(found, today, voice) === undefined ? found : null
  }
  const fromUrl = chooseable(Number(searchParams.get('absence')))
  const onlyOne = candidates.length === 1 ? chooseable(candidates[0]?.bookingId ?? null) : null
  const chosen = chooseable(absenceId) ?? fromUrl ?? onlyOne

  const block = requestBlock(
    { standing: standing?.standing ?? null, owedMonths: standing?.owedMonths ?? [], hasOpenRequest, online: true },
    voice,
    paths,
  )
  const blocked = block !== null

  const targetsQuery = useMakeupTargetsQuery(who, chosen?.bookingId ?? null)
  const targets = targetsQuery.data?.lessons ?? []
  const target = targets.find((lesson) => targetKey(lesson) === chosenTarget) ?? null

  const wanted = step ?? (chosen ? 2 : 1)
  const current: Step = blocked || !chosen ? 1 : wanted === 3 && !target ? 2 : wanted

  useEffect(() => {
    headingRef.current?.focus()
  }, [current])

  function goTo(next: Step) {
    setStep(next)
    setSendError(null)
  }

  function onSend() {
    if (!chosen || !target) return
    setSendError(null)
    send.mutate(
      { originalBookingId: chosen.bookingId, targetSlotId: target.slotId, targetDate: target.lessonDate },
      {
        onSuccess: onDone,
        onError: (error) => {
          if (error instanceof ApiError && error.code in STEP_TEXTS) {
            setChosenTarget(null)
            setStepError(actionErrorText(error, { byCode: STEP_TEXTS }))
            goTo(2)
            return
          }
          const ended = terminalFor(error, voice, paths, standing, chosen.kind)
          if (ended) setTerminal(ended)
          else setSendError(actionErrorText(error))
        },
      },
    )
  }

  const heading = (
    <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
      Pedir recuperación
    </h1>
  )

  if (terminal) return <Ended heading={heading} terminal={terminal} />

  const targetsEnded = targetsQuery.isError
    ? terminalFor(targetsQuery.error, voice, paths, standing, chosen?.kind ?? null)
    : null
  if (targetsEnded) return <Ended heading={heading} terminal={targetsEnded} />

  return (
    <section className={styles.screen}>
      {heading}
      {voice === 'teacher' && studentName && (
        <Notice
          kind="info"
          text={`Actuás en nombre de ${studentName}. La solicitud queda a su nombre y se aplican las mismas reglas.`}
        />
      )}
      {candidatesQuery.isPending && <p role="status">Cargando clases a recuperar…</p>}
      {candidatesQuery.isError && (
        <QueryError
          title="No pudimos cargar las clases a recuperar"
          reason={readErrorText(candidatesQuery.error)}
          onRetry={() => void candidatesQuery.refetch()}
          retrying={candidatesQuery.isFetching}
        />
      )}
      {candidatesQuery.isSuccess && (
        <>
          {candidates.length > 0 && <p className={flow.stepCounter}>Paso {current} de 3</p>}
          {current === 1 && (
            <AbsenceStep
              candidates={candidates}
              chosen={chosen}
              onChoose={(id) => {
                setAbsenceId(id)
                setChosenTarget(null)
              }}
              onContinue={() => goTo(2)}
              today={today}
              voice={voice}
              block={block}
              calendarPath={paths.calendar}
            />
          )}
          {current === 2 && chosen && (
            <>
              {targetsQuery.isPending && <p role="status">Cargando fechas…</p>}
              {targetsQuery.isError && (
                <QueryError
                  title="No pudimos cargar las fechas"
                  reason={readErrorText(targetsQuery.error)}
                  onRetry={() => void targetsQuery.refetch()}
                  retrying={targetsQuery.isFetching}
                />
              )}
              {targetsQuery.isSuccess && (
                <TargetStep
                  targets={targets}
                  horizonEnd={targetsQuery.data.horizonEnd}
                  chosenKey={target ? targetKey(target) : null}
                  onChoose={(key) => {
                    setStepError(null)
                    setChosenTarget(key)
                  }}
                  shown={shown}
                  onShowMore={() => setShown(shown + PAGE_SIZE)}
                  error={stepError}
                  onContinue={() => goTo(3)}
                  onChangeAbsence={candidates.length > 1 ? () => goTo(1) : null}
                  voice={voice}
                  calendarPath={paths.calendar}
                />
              )}
            </>
          )}
          {current === 3 && chosen && target && (
            <ReviewStep
              candidate={chosen}
              target={target}
              voice={voice}
              sending={send.isPending}
              disabledReason={online ? null : OFFLINE_REQUEST_REASON}
              error={sendError}
              onSend={onSend}
              onChangeTarget={() => goTo(2)}
            />
          )}
        </>
      )}
    </section>
  )
}

function Ended({ heading, terminal }: { heading: ReactNode; terminal: Terminal }) {
  return (
    <section className={styles.screen}>
      {heading}
      <Notice kind="error" text={terminal.text} link={terminal.link} />
    </section>
  )
}
