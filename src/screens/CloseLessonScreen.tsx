import { useEffect, useEffectEvent, useRef, useState } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { useLocation, useSearchParams } from 'react-router'
import { useQueryClient } from '@tanstack/react-query'
import { zodResolver } from '@hookform/resolvers/zod'
import { actionErrorText, isTimeout, readErrorText } from '../api/actionErrors'
import { ApiError } from '../api/errors'
import { useCloseLesson, useLessonClosureImpactQuery, type ClosureDropIn } from '../api/lessonClosure'
import { lessonsQueryKey, useLessons, type Lesson } from '../api/lessons'
import { slotsQueryKey, useActiveSlotsQuery } from '../api/slots'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { QueryError } from '../components/QueryError'
import { useBackTarget } from '../layout/backTarget'
import { bySlotTime, formatShortLessonDate } from '../lib/format'
import {
  CLOSE_TIMEOUT_TEXT,
  CLOSE_WINDOW_DAYS,
  closureConfirmText,
  closureFailure,
  closureFormSchema,
  lessonDayState,
  type ClosureFailure,
  type ClosureReasonValues,
} from '../lib/lessonClosure'
import { openedFromToday } from '../lib/navState'
import { normalizeSlotTime } from '../lib/slotRules'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useNow } from '../lib/useNow'
import { useOnline } from '../lib/useOnline'
import { addDays, workshopToday } from '../lib/workshopTime'
import { DoneStep, ImpactStep, PickStep, type PickError } from './CloseLessonSteps'
import screenStyles from './Screen.module.css'

type Phase =
  | { kind: 'pick' }
  /** The slot and the lesson are kept here: a later refresh of the calendar must not change what is being reviewed. */
  | { kind: 'impact'; slotId: number; lesson: Lesson }
  | { kind: 'done'; date: string; startTime: string; fixedBookings: number; dropIns: ClosureDropIn[] }

const SKELETON_ROWS = [0, 1, 2]

function parseId(raw: string | null): number | null {
  return raw !== null && /^[1-9]\d{0,14}$/.test(raw) ? Number(raw) : null
}

function parseDate(raw: string | null): string | null {
  return raw !== null && /^\d{4}-\d{2}-\d{2}$/.test(raw) ? raw : null
}

/** CU-19, RF-51, RN-17, D-47, D-48, DI-224, DI-225, DI-232, DI-234: close a lesson, with who it affects in phase. */
export function CloseLessonScreen() {
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const queryClient = useQueryClient()
  const headingRef = useHeadingFocus()
  const online = useOnline()
  const now = useNow()
  const today = workshopToday(now)

  const requestedSlot = parseId(params.get('slot'))
  const fromToday = openedFromToday(location.state)
  useBackTarget(
    fromToday
      ? { to: requestedSlot === null ? '/today' : `/today?slot=${requestedSlot}`, label: 'Hoy' }
      : { to: '/slots', label: 'Turnos' },
  )

  const slots = useActiveSlotsQuery()
  const sortedSlots = [...(slots.data ?? [])].sort(bySlotTime)
  const slotId =
    requestedSlot !== null && sortedSlots.some((slot) => slot.id === requestedSlot) ? requestedSlot : null
  const lessons = useLessons(
    { from: today, to: addDays(today, CLOSE_WINDOW_DAYS - 1), ...(slotId === null ? {} : { slotId }) },
    { enabled: slotId !== null },
  )

  const form = useForm<ClosureReasonValues>({
    resolver: zodResolver(closureFormSchema),
    defaultValues: { reason: '' },
  })
  const reason = useWatch({ control: form.control, name: 'reason' })

  const [phase, setPhase] = useState<Phase>({ kind: 'pick' })
  // `undefined` until the person touches the calendar: then `?date=` chooses it (DI-238).
  const [picked, setPicked] = useState<string | null | undefined>(undefined)
  const [pickError, setPickError] = useState<PickError | null>(null)
  const [closeError, setCloseError] = useState<string | null>(null)
  const [confirming, setConfirming] = useState(false)
  const [reasonFocusRequest, setReasonFocusRequest] = useState(0)
  const closeLesson = useCloseLesson()
  // A ref, not `isPending`: a second fast tap would get through before the next render.
  const closing = useRef(false)
  // The last close was cut off waiting: it may have gone through.
  const timedOut = useRef(false)

  const impact = useLessonClosureImpactQuery(
    phase.kind === 'impact' ? phase.slotId : null,
    phase.kind === 'impact' ? phase.lesson.lessonDate : null,
  )

  useEffect(() => {
    if (reasonFocusRequest > 0 && phase.kind === 'pick') form.setFocus('reason')
  }, [reasonFocusRequest, phase.kind, form])

  function backToPick(failure: ClosureFailure) {
    setConfirming(false)
    setCloseError(null)
    setPhase({ kind: 'pick' })
    if (failure.kind === 'reason') {
      form.setError('reason', { type: 'server', message: failure.message })
      setReasonFocusRequest((count) => count + 1)
      return
    }
    setPickError({ text: failure.text, footer: failure.footer })
    setPicked(null)
    if (failure.clear === 'slot') setParams({}, { replace: true })
  }

  // The preview was refused (4xx): the first step shows why, and the calendar data is read again once.
  const refuseImpact = useEffectEvent((failure: Extract<ClosureFailure, { kind: 'pick' }>) => {
    backToPick(failure)
    void queryClient.invalidateQueries({ queryKey: lessonsQueryKey })
    if (failure.clear === 'slot') void queryClient.invalidateQueries({ queryKey: slotsQueryKey })
  })
  const impactError = impact.error
  const impactDate = phase.kind === 'impact' ? phase.lesson.lessonDate : null
  useEffect(() => {
    if (impactError === null || impactDate === null) return
    const failure = closureFailure(impactError, impactDate)
    // The query error is the external signal; the screen leaves the impact step once, since `impactDate` becomes null.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    if (failure?.kind === 'pick') refuseImpact(failure)
  }, [impactError, impactDate])

  const chosen = picked === undefined ? parseDate(params.get('date')) : picked
  const date =
    chosen !== null &&
    lessons.data?.some((lesson) => lesson.lessonDate === chosen && lessonDayState(lesson, now) === 'closable')
      ? chosen
      : null

  function chooseSlot(id: number | null) {
    setPhase({ kind: 'pick' })
    setPicked(null)
    setPickError(null)
    setParams(id === null ? {} : { slot: String(id) }, { replace: true })
  }

  function review(current: Lesson | undefined) {
    if (slotId === null || current === undefined) return
    timedOut.current = false
    setPickError(null)
    setCloseError(null)
    setPhase({ kind: 'impact', slotId, lesson: current })
  }

  async function close(current: Extract<Phase, { kind: 'impact' }>) {
    const preview = impact.data
    if (closing.current || !preview) return
    closing.current = true
    setCloseError(null)
    const lessonDate = current.lesson.lessonDate
    try {
      const result = await closeLesson.mutateAsync({
        slotId: current.slotId,
        lessonDate,
        reason: form.getValues('reason').trim(),
      })
      setConfirming(false)
      setPhase({
        kind: 'done',
        date: lessonDate,
        startTime: preview.startTime,
        fixedBookings: result.fixedBookings,
        dropIns: result.dropIns,
      })
    } catch (error) {
      setConfirming(false)
      const alreadyClosed = error instanceof ApiError && error.code === 'lesson_already_closed'
      if (alreadyClosed && timedOut.current) {
        // Our first call went through: the preview on screen is the best data there is (DI-200).
        setPhase({
          kind: 'done',
          date: lessonDate,
          startTime: preview.startTime,
          fixedBookings: preview.fixedBookings,
          dropIns: preview.dropIns,
        })
        return
      }
      const failure = closureFailure(error, lessonDate)
      if (failure) {
        backToPick(failure)
        return
      }
      if (isTimeout(error)) timedOut.current = true
      setCloseError(actionErrorText(error, { onTimeout: CLOSE_TIMEOUT_TEXT }))
    } finally {
      closing.current = false
    }
  }

  return (
    <section className={screenStyles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        Cerrar una clase
      </h1>

      {slots.isPending && (
        <div>
          <p role="status">Cargando turnos…</p>
          <ul className={screenStyles.plainList} aria-hidden="true">
            {SKELETON_ROWS.map((row) => (
              <li key={row} className={screenStyles.skeletonRow} />
            ))}
          </ul>
        </div>
      )}
      {slots.isError && slots.data === undefined && (
        <QueryError
          title="No se pudieron cargar los turnos."
          reason={readErrorText(slots.error)}
          onRetry={() => void slots.refetch()}
          retrying={slots.isFetching}
        />
      )}
      {slots.data !== undefined && sortedSlots.length === 0 && phase.kind === 'pick' && (
        <p className={screenStyles.empty}>No hay turnos activos.</p>
      )}

      {slots.data !== undefined && (sortedSlots.length > 0 || phase.kind !== 'pick') && (
        <>
          {phase.kind === 'pick' && (
            <PickStep
              slots={sortedSlots.map(normalizeSlotTime)}
              slotId={slotId}
              onSlotChange={chooseSlot}
              lessons={lessons}
              today={today}
              now={now}
              date={date}
              onSelectDate={(selected) => {
                setPhase({ kind: 'pick' })
                setPicked(selected)
                setPickError(null)
              }}
              reason={form.register('reason')}
              reasonLength={reason.trim().length}
              errors={form.formState.errors}
              pickError={pickError}
              online={online}
              onSubmit={(event) => {
                void form.handleSubmit(() =>
                  review(lessons.data?.find((lesson) => lesson.lessonDate === date)),
                )(event)
              }}
            />
          )}
          {phase.kind === 'impact' && (
            <>
              <ImpactStep
                lesson={phase.lesson}
                reason={reason.trim()}
                impact={impact}
                online={online}
                closeError={closeError}
                onBack={() => setPhase({ kind: 'pick' })}
                onClose={() => setConfirming(true)}
              />
              {confirming && impact.data && (
                <ConfirmDialog
                  title={`¿Cerrar la clase del ${formatShortLessonDate(impact.data.lessonDate)}?`}
                  description={closureConfirmText(impact.data)}
                  confirmLabel="Sí, cerrar la clase"
                  pendingLabel="Cerrando…"
                  cancelLabel="No, volver"
                  pending={closeLesson.isPending}
                  onConfirm={() => void close(phase)}
                  onCancel={() => setConfirming(false)}
                >
                  <p>Una clase cerrada no se reabre.</p>
                </ConfirmDialog>
              )}
            </>
          )}
          {phase.kind === 'done' && (
            <DoneStep
              date={phase.date}
              startTime={phase.startTime}
              fixedBookings={phase.fixedBookings}
              dropIns={phase.dropIns}
            />
          )}
        </>
      )}
    </section>
  )
}
