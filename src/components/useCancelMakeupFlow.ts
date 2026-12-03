import { useState, type RefObject } from 'react'
import { actionErrorText } from '../api/actionErrors'
import { lateCancellationNotConfirmed, useCancelMakeup, type CalendarBooking, type Who } from '../api/makeups'
import { CANCEL_ERRORS, cancelSuccessText } from '../lib/cancelMakeupTexts'
import type { Voice } from '../lib/makeups'
import type { NoticeData } from '../lib/navState'
import { useNow } from '../lib/useNow'
import { isLateCancellation } from '../lib/workshopTime'

/**
 * Cancelling a make-up (CU-09, DI-22). The PWA decides whether it is late from the workshop clock and
 * sends the flag on the first request; if the API still asks to confirm (the clock was off by a
 * minute) the dialog turns late and stays open. Focus: Volver on opening, the button that opened the
 * dialog on closing, the section heading after a success.
 */
export function useCancelMakeupFlow(who: Who, voice: Voice, headingRef: RefObject<HTMLElement | null>) {
  const now = useNow()
  const cancel = useCancelMakeup(who)
  const [target, setTarget] = useState<CalendarBooking | null>(null)
  const [apiAskedToConfirm, setApiAskedToConfirm] = useState(false)
  const [notice, setNotice] = useState<NoticeData | null>(null)
  const [trigger, setTrigger] = useState<HTMLElement | null>(null)

  const late =
    target !== null && (apiAskedToConfirm || isLateCancellation(target.lessonDate, target.startTime, now))

  function open(booking: CalendarBooking, opener: HTMLElement) {
    setTrigger(opener)
    setNotice(null)
    setApiAskedToConfirm(false)
    setTarget(booking)
  }

  function restoreFocus() {
    if (trigger?.isConnected) trigger.focus()
  }

  function close() {
    setTarget(null)
    restoreFocus()
  }

  function confirm() {
    if (target === null) return
    const booking = target
    cancel.mutate(
      { bookingId: booking.id, acceptLateCancellation: late },
      {
        onSuccess: (result) => {
          setTarget(null)
          setNotice({ kind: 'success', text: cancelSuccessText(booking, result.entitlementRestored, voice) })
          headingRef.current?.focus()
        },
        onError: (error) => {
          if (lateCancellationNotConfirmed(error)) {
            setApiAskedToConfirm(true)
            return
          }
          setTarget(null)
          setNotice({ kind: 'error', text: actionErrorText(error, { byCode: CANCEL_ERRORS }) })
          restoreFocus()
        },
      },
    )
  }

  return {
    target,
    late,
    pending: cancel.isPending,
    notice,
    dismissNotice: () => setNotice(null),
    open,
    close,
    confirm,
  }
}
