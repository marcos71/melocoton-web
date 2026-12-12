import { useEffect, useRef, useState, type RefObject } from 'react'
import { useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { actionErrorText, readErrorText } from '../api/actionErrors'
import {
  useSettingsQuery,
  useUpdateSettings,
  type Settings,
  type UpdateSettingsRequest,
} from '../api/settings'
import { ActionError } from '../components/ActionError'
import { ConfirmDialog } from '../components/ConfirmDialog'
import { DisabledReason } from '../components/DisabledReason'
import { Notice } from '../components/Notice'
import { QueryError } from '../components/QueryError'
import { TextField } from '../components/TextField'
import { useBackTarget } from '../layout/backTarget'
import {
  counterProposalHint,
  hasChanges,
  settingsChange,
  settingsSchema,
  settingsWarnings,
  toFormValues,
  type SettingsFormValues,
} from '../lib/settingsForm'
import { useHeadingFocus } from '../lib/useHeadingFocus'
import { useOnline } from '../lib/useOnline'
import styles from './Screen.module.css'

/** Whole numbers only: `type="number"` accepts "e", reacts to the wheel and validates unevenly on phones. */
const NUMERIC_INPUT = { type: 'text', inputMode: 'numeric', autoComplete: 'off' } as const

const BUENOS_AIRES = 'America/Argentina/Buenos_Aires'

const TIMEOUT_TEXT =
  'La API tardó demasiado. No sabemos si se guardó: revisá los valores antes de intentar de nuevo.'

/** What the last save left on screen; it lives here so it survives the form's remount. */
type Feedback = { kind: 'saved' } | { kind: 'failed'; text: string }

/** CU-20, RF-54, D-18, D-32, DI-208 to DI-211: the lead teacher reads and changes the workshop parameters. */
export function SettingsScreen() {
  const headingRef = useHeadingFocus()
  const settings = useSettingsQuery()
  const update = useUpdateSettings()
  const [feedback, setFeedback] = useState<Feedback | null>(null)
  const [confirming, setConfirming] = useState<UpdateSettingsRequest | null>(null)
  const saveButtonRef = useRef<HTMLButtonElement>(null)
  useBackTarget({ to: '/admin', label: 'Ajustes' })

  function send(change: UpdateSettingsRequest) {
    setFeedback(null)
    update.mutate(change, {
      onSuccess: () => setFeedback({ kind: 'saved' }),
      onError: (error) =>
        setFeedback({ kind: 'failed', text: actionErrorText(error, { onTimeout: TIMEOUT_TEXT }) }),
      onSettled: () => setConfirming(null),
    })
  }

  /** E6: only a change that touches what was already generated asks first. */
  function requestSave(change: UpdateSettingsRequest, current: Settings) {
    if (settingsWarnings(current, change).length === 0) {
      send(change)
      return
    }
    setFeedback(null)
    setConfirming(change)
  }

  function cancelConfirmation() {
    setConfirming(null)
    saveButtonRef.current?.focus()
  }

  return (
    <section className={styles.screen}>
      <h1 ref={headingRef} tabIndex={-1} className={styles.title}>
        Parámetros
      </h1>
      {settings.data === undefined && settings.isError && (
        <QueryError
          title="No se pudieron cargar los parámetros."
          reason={readErrorText(settings.error)}
          onRetry={() => void settings.refetch()}
          retrying={settings.isFetching}
        />
      )}
      {settings.data === undefined && !settings.isError && <p role="status">Cargando parámetros…</p>}
      {settings.data !== undefined && (
        <>
          <p>Los cambios valen desde ahora; no se recalcula lo ya generado.</p>
          {feedback?.kind === 'saved' && <SavedNotice />}
          {feedback?.kind === 'failed' && <ActionError text={feedback.text} />}
          <SettingsForm
            key={Object.values(toFormValues(settings.data)).join('|')}
            settings={settings.data}
            saving={update.isPending}
            saveButtonRef={saveButtonRef}
            onSave={(change) => requestSave(change, settings.data)}
          />
          {confirming && (
            <ConfirmDialog
              title="¿Guardar los cambios?"
              description="Los cambios valen desde ahora; no se recalcula lo ya generado."
              confirmLabel="Sí, guardar"
              pendingLabel="Guardando…"
              cancelLabel="Volver"
              pending={update.isPending}
              onConfirm={() => send(confirming)}
              onCancel={cancelConfirmation}
            >
              {settingsWarnings(settings.data, confirming).map((warning) => (
                <p key={warning} className={styles.reasonText}>
                  <strong>Atención:</strong> {warning}
                </p>
              ))}
            </ConfirmDialog>
          )}
        </>
      )}
    </section>
  )
}

/** The success notice, focused when it shows: the button that was pressed is gone after the reload. */
function SavedNotice() {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [])
  return (
    <div ref={ref} tabIndex={-1}>
      <Notice kind="success" text="Parámetros guardados." />
    </div>
  )
}

type SettingsFormProps = {
  settings: Settings
  saving: boolean
  saveButtonRef: RefObject<HTMLButtonElement | null>
  onSave: (change: UpdateSettingsRequest) => void
}

function SettingsForm({ settings, saving, saveButtonRef, onSave }: SettingsFormProps) {
  const online = useOnline()
  const initial = toFormValues(settings)
  const {
    register,
    handleSubmit,
    control,
    formState: { errors },
  } = useForm<SettingsFormValues>({
    resolver: zodResolver(settingsSchema),
    defaultValues: initial,
  })
  const values = useWatch({ control })
  const changed = hasChanges(initial, { ...initial, ...values })
  const timeZone = settings.timeZone === BUENOS_AIRES ? 'Buenos Aires' : settings.timeZone

  return (
    <form
      className={styles.form}
      onSubmit={handleSubmit((submitted) => onSave(settingsChange(initial, submitted)))}
      noValidate
    >
      <TextField
        label="Día de vencimiento del pago (1 a 31)"
        {...NUMERIC_INPUT}
        error={errors.paymentDueDay?.message}
        {...register('paymentDueDay')}
      />
      <TextField
        label="Antigüedad máxima de una ausencia para recuperarla (1 a 12 meses)"
        {...NUMERIC_INPUT}
        error={errors.absenceMaxAgeMonths?.message}
        {...register('absenceMaxAgeMonths')}
      />
      <TextField
        label="Plazo para responder una contrapropuesta (1 a 7 días)"
        hint={counterProposalHint(settings) ?? undefined}
        {...NUMERIC_INPUT}
        error={errors.counterProposalDays?.message}
        {...register('counterProposalDays')}
      />
      <TextField
        label="Días hacia adelante para elegir la fecha de una recuperación (1 a 180)"
        {...NUMERIC_INPUT}
        error={errors.makeupHorizonDays?.message}
        {...register('makeupHorizonDays')}
      />
      <p>Zona horaria: {timeZone} (no se cambia)</p>
      <div className={styles.actions}>
        {!online ? (
          <DisabledReason
            primary
            label="Guardar cambios"
            reason="Sin conexión: hace falta internet para guardar los parámetros."
          />
        ) : !changed ? (
          <DisabledReason primary label="Guardar cambios" reason="No hay cambios para guardar." />
        ) : (
          <button ref={saveButtonRef} type="submit" className={styles.button} disabled={saving}>
            {saving ? 'Guardando…' : 'Guardar cambios'}
          </button>
        )}
      </div>
    </form>
  )
}
