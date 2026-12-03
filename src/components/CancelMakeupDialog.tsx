import type { CalendarBooking } from '../api/makeups'
import { cancelDialogTexts } from '../lib/cancelMakeupTexts'
import type { Voice } from '../lib/makeups'
import { ConfirmDialog } from './ConfirmDialog'

type CancelMakeupDialogProps = {
  booking: CalendarBooking
  /** Less than 24 hours ahead: the recovery is not returned (RN-08). */
  late: boolean
  voice: Voice
  pending: boolean
  onConfirm: () => void
  onCancel: () => void
}

/**
 * CU-09, DI-22: asks before cancelling a make-up and says what it costs. The dialog is remounted when
 * the content turns late, so the focus goes back to "Volver" and the person reads the new text.
 */
export function CancelMakeupDialog({ booking, late, voice, pending, onConfirm, onCancel }: CancelMakeupDialogProps) {
  const { title, description, confirmLabel } = cancelDialogTexts(booking, late, voice)
  return (
    <ConfirmDialog
      key={late ? 'late' : 'on-time'}
      title={title}
      description={description}
      confirmLabel={confirmLabel}
      pendingLabel="Cancelando…"
      cancelLabel="Volver"
      pending={pending}
      onConfirm={onConfirm}
      onCancel={onCancel}
    />
  )
}
