import { useState } from 'react'
import { Link, useSearchParams } from 'react-router'
import { readErrorText } from '../api/actionErrors'
import { useTodayQuery, type TodayLesson, type TodayResponse } from '../api/today'
import { useSession } from '../auth/session'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { Notice } from '../components/Notice'
import { QueryError } from '../components/QueryError'
import { formatLongDate, formatTodayDate, overbookedText } from '../lib/format'
import { pieceStatusLabel } from '../lib/pieceStatus'
import { defaultLessonId, lessonChipLabel, pendingCountText } from '../lib/today'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useOnline } from '../lib/useOnline'
import styles from './Today.module.css'
import screenStyles from './Screen.module.css'
import { TodayStudentCard } from './TodayStudentCard'
import { useTodayActions } from './useTodayActions'

const SKELETON_CARDS = [0, 1, 2]

/** An invalid value in the URL is ignored: the default lesson is used instead. */
function parseSlot(raw: string | null): number | null {
  return raw !== null && /^[1-9]\d{0,14}$/.test(raw) ? Number(raw) : null
}

function LessonChips({
  lessons,
  selectedId,
  onSelect,
}: {
  lessons: TodayLesson[]
  selectedId: number
  onSelect: (slotId: number) => void
}) {
  return (
    <div role="group" aria-label="Clases de hoy" className={styles.chips}>
      {lessons.map((lesson) => {
        const selected = lesson.slotId === selectedId
        return (
          <button
            key={lesson.slotId}
            type="button"
            aria-pressed={selected}
            className={selected ? `${styles.chip} ${styles.chipPressed}` : styles.chip}
            onClick={() => onSelect(lesson.slotId)}
          >
            {lessonChipLabel(lesson, selected)}
          </button>
        )
      })}
    </div>
  )
}

type Actions = ReturnType<typeof useTodayActions>

type LessonViewProps = {
  lesson: TodayLesson
  online: boolean
  actions: Actions
  openPieces: number[]
  onTogglePieces: (bookingId: number) => void
  /** Link to close this lesson (DI-238): only for the lead teacher, before it starts. */
  closeLink: string | null
}

function LessonView({ lesson, online, actions, openPieces, onTogglePieces, closeLink }: LessonViewProps) {
  return (
    <>
      <div className={styles.summary}>
        <p className={styles.pendingCount}>{pendingCountText(lesson)}</p>
        <p>
          Ocupan {lesson.occupancy} de {lesson.capacity} lugares
          {lesson.overbooked && ` · ${overbookedText(1)}`}
        </p>
      </div>
      {lesson.bookings.length === 0 ? (
        <p className={screenStyles.empty}>Nadie reservó esta clase.</p>
      ) : (
        <ul className={styles.list}>
          {lesson.bookings.map((booking) => (
            <TodayStudentCard
              key={booking.id}
              booking={booking}
              lesson={lesson}
              online={online}
              feedback={actions.feedback?.bookingId === booking.id ? actions.feedback : null}
              pending={actions.pending}
              onMark={(mark) => actions.markAttendance(booking, mark)}
              piecesOpen={openPieces.includes(booking.id)}
              onTogglePieces={() => onTogglePieces(booking.id)}
              onAdvance={(piece, opener) => actions.startAdvance({ booking, piece }, opener)}
            />
          ))}
        </ul>
      )}
      {closeLink && (
        <Link className={screenStyles.secondaryButton} to={closeLink} state={{ from: 'today' }}>
          Cerrar esta clase
        </Link>
      )}
    </>
  )
}

/** RF-51, DI-233, DI-235: a closed lesson shows why, with no bookings and nothing to do. */
function ClosedLessonView({ lesson }: { lesson: TodayLesson }) {
  return (
    <div className={styles.infoCard}>
      <h2>Clase cerrada</h2>
      {lesson.closureReason && <p>Motivo: {lesson.closureReason}</p>}
    </div>
  )
}

function NextLessonCard({ nextLesson }: { nextLesson: TodayResponse['nextLesson'] }) {
  return (
    <div className={styles.infoCard}>
      <h2>Próxima clase</h2>
      {nextLesson ? (
        <>
          <p>{formatLongDate(nextLesson.lessonDate)}</p>
          <p>
            {nextLesson.startTime} a {nextLesson.endTime}
          </p>
        </>
      ) : (
        <p>No hay turnos activos.</p>
      )}
    </div>
  )
}

/** CU-05, 5d: no lesson today, and the next one. */
function NoLessonsToday({ nextLesson }: { nextLesson: TodayResponse['nextLesson'] }) {
  return (
    <>
      <div className={styles.infoCard}>
        <svg className={styles.splash} viewBox="0 0 48 48" aria-hidden="true" focusable="false">
          <circle cx="14" cy="16" r="5" />
          <circle cx="32" cy="12" r="3" />
          <circle cx="36" cy="30" r="6" />
          <circle cx="18" cy="36" r="3" />
        </svg>
        <h2>Hoy no hay clases</h2>
        <p>Nadie viene al taller hoy.</p>
      </div>
      <NextLessonCard nextLesson={nextLesson} />
    </>
  )
}

/** Screen 5, CU-05, RF-41 to RF-43: the day of the workshop, one lesson at a time. */
export function TodayScreen() {
  const headingRef = useHeadingFocus()
  const online = useOnline()
  const [params, setParams] = useSearchParams()
  const today = useTodayQuery()
  const actions = useTodayActions()
  const { user } = useSession()
  // Kept here, by booking, so an open card stays open through the refresh every minute.
  const [openPieces, setOpenPieces] = useState<number[]>([])

  const lessons = today.data?.lessons ?? []
  const requested = parseSlot(params.get('slot'))
  const selectedId =
    lessons.find((lesson) => lesson.slotId === requested)?.slotId ?? defaultLessonId(lessons)
  const lesson = lessons.find((candidate) => candidate.slotId === selectedId)
  const allClosed = lessons.length > 0 && lessons.every((candidate) => candidate.closed)
  const canClose = user?.role === 'LEAD_TEACHER' && lesson?.phase === 'UPCOMING' && !lesson.closed
  const closeLink =
    today.data && lesson && canClose
      ? `/slots/close-lesson?slot=${lesson.slotId}&date=${today.data.date}`
      : null

  return (
    <section className={styles.page}>
      <h1 ref={headingRef} tabIndex={-1} className={screenStyles.title}>
        {today.data ? `Hoy · ${formatTodayDate(today.data.date)}` : 'Hoy'}
      </h1>

      {!online && <Notice kind="info" text="Sin conexión: lo que ves puede no estar al día." />}

      {today.isPending && (
        <div>
          <p role="status">Cargando el día…</p>
          <ul className={styles.skeletons} aria-hidden="true">
            {SKELETON_CARDS.map((card) => (
              <li key={card} className={styles.skeleton} />
            ))}
          </ul>
        </div>
      )}

      {today.isError && !today.data && (
        <QueryError
          title="No pudimos cargar el día"
          reason={readErrorText(today.error)}
          onRetry={() => void today.refetch()}
          retrying={today.isFetching}
        />
      )}

      {today.data && lessons.length === 0 && <NoLessonsToday nextLesson={today.data.nextLesson} />}

      {lesson && selectedId !== null && (
        <>
          <LessonChips
            lessons={lessons}
            selectedId={selectedId}
            onSelect={(slotId) => setParams({ slot: String(slotId) }, { replace: true })}
          />
          {lesson.closed ? (
            <ClosedLessonView lesson={lesson} />
          ) : (
            <LessonView
              lesson={lesson}
              online={online}
              actions={actions}
              openPieces={openPieces}
              closeLink={closeLink}
              onTogglePieces={(bookingId) =>
                setOpenPieces((open) =>
                  open.includes(bookingId) ? open.filter((id) => id !== bookingId) : [...open, bookingId],
                )
              }
            />
          )}
          {allClosed && today.data?.nextLesson && <NextLessonCard nextLesson={today.data.nextLesson} />}
        </>
      )}

      {actions.advancing?.piece.advanceTo && (
        <ConfirmDialog
          title="Avance individual"
          description={`${actions.advancing.piece.name} · ${actions.advancing.booking.student.name} pasa de ${pieceStatusLabel(actions.advancing.piece.status)} a ${pieceStatusLabel(actions.advancing.piece.advanceTo)}.`}
          confirmLabel="Confirmar"
          pendingLabel="Guardando…"
          pending={actions.advancePending}
          onConfirm={actions.confirmAdvance}
          onCancel={actions.cancelAdvance}
        />
      )}
    </section>
  )
}
