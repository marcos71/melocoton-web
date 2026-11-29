import { useQueryClient } from '@tanstack/react-query'
import { useRef, useState } from 'react'
import { actionErrorText } from '../api/actionErrors'
import { neverArrived } from '../api/errors'
import { useChangePieceStatus } from '../api/pieces'
import {
  todayQueryKey,
  useRecordAttendance,
  type AttendanceMark,
  type TodayBooking,
  type TodayPiece,
} from '../api/today'
import { savedText } from '../lib/attendance'
import type { NoticeData } from '../lib/navState'
import { advanceErrorNotice } from '../lib/pieceAdvance'
import { pieceStatusLabel } from '../lib/pieceStatus'

const ATTENDANCE_TIMEOUT_TEXT =
  'La API tardó demasiado. No sabemos si se guardó: mirá la tarjeta antes de intentar de nuevo.'

/** What a card shows under its attendance zone after an action (DI-103). Only one exists at a time. */
export type CardFeedback = {
  /** Changes with every action, so the card knows to move the focus to it. */
  id: number
  bookingId: number
  notice: NoticeData
}

/** The attendance action in flight: the card of that booking shows "Guardando…" on the tapped button. */
export type PendingAttendance = { bookingId: number; action: AttendanceMark }

/** The piece waiting for its confirmation (RNF-01: open, Pasar, Confirmar). */
export type AdvancingPiece = { booking: TodayBooking; piece: TodayPiece }

/**
 * The attendance actions of Hoy (CU-18) and the single feedback that follows them. The mutations
 * stay pending until the card is fresh (see `useTodayMutation`), so the feedback and the new state
 * appear together.
 */
export function useTodayActions() {
  const record = useRecordAttendance()
  const changeStatus = useChangePieceStatus()
  const queryClient = useQueryClient()
  const [feedback, setFeedback] = useState<CardFeedback | null>(null)
  const [advancing, setAdvancing] = useState<AdvancingPiece | null>(null)
  const advanceOpener = useRef<HTMLElement | null>(null)
  const counter = useRef(0)

  function show(bookingId: number, notice: NoticeData) {
    counter.current += 1
    setFeedback({ id: counter.current, bookingId, notice })
  }

  function markAttendance(booking: TodayBooking, mark: AttendanceMark) {
    record.mutate(
      { bookingId: booking.id, status: mark },
      {
        onSuccess: (result) =>
          show(booking.id, { kind: 'success', text: savedText(booking.student.name, result.booking.status) }),
        onError: (error) =>
          show(booking.id, { kind: 'error', text: actionErrorText(error, { onTimeout: ATTENDANCE_TIMEOUT_TEXT }) }),
      },
    )
  }

  function startAdvance(target: AdvancingPiece, opener: HTMLElement) {
    advanceOpener.current = opener
    setAdvancing(target)
  }

  /** Cancelling returns the focus to the "Pasar a" button that opened the dialog. */
  function cancelAdvance() {
    setAdvancing(null)
    advanceOpener.current?.focus()
  }

  function confirmAdvance() {
    if (!advancing) return
    const { booking, piece } = advancing
    const newStatus = piece.advanceTo
    if (!newStatus) return
    changeStatus.mutate(
      { id: piece.id, expectedStatus: piece.status, newStatus },
      {
        onSuccess: (updated) => {
          setAdvancing(null)
          show(booking.id, { kind: 'success', text: `${updated.name} pasó a ${pieceStatusLabel(updated.status)}.` })
        },
        onError: (error) => {
          setAdvancing(null)
          show(booking.id, advanceErrorNotice(error, piece))
        },
        // A conflict or a timeout mean the card is old; a call that never arrived changed nothing.
        onSettled: (_result, error) => {
          if (!neverArrived(error)) void queryClient.invalidateQueries({ queryKey: todayQueryKey })
        },
      },
    )
  }

  const pending: PendingAttendance | null = record.isPending
    ? { bookingId: record.variables.bookingId, action: record.variables.status }
    : null

  return {
    feedback,
    pending,
    markAttendance,
    advancing,
    advancePending: changeStatus.isPending,
    startAdvance,
    cancelAdvance,
    confirmAdvance,
  }
}
