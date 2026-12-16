import { useWatch, type UseFormReturn } from 'react-hook-form'
import { DisabledReason } from '../components/DisabledReason'
import { Notice } from '../components/Notice'
import { SegmentedRadio } from '../components/SegmentedRadio'
import { TextAreaField } from '../components/TextAreaField'
import { IDEA_COUNTS, QUERY_MAX, queryTooLongText, type BlockReason, type IdeasFormValues } from '../lib/assistant'
import type { NoticeData } from '../lib/navState'
import { IdeasUsage } from './IdeasUsage'
import { SeedIdeasSection } from './IdeasOutcome'
import screenStyles from './Screen.module.css'

const REASONS: Record<Extract<BlockReason, 'offline' | 'cooldown'>, string> = {
  offline: 'Sin conexión: hace falta internet para pedir ideas.',
  cooldown:
    'Estamos cerrando la consulta que cancelaste. Vas a poder pedir otra en unos segundos.',
}

const ASK = 'Pedirle ideas al asistente'

type IdeasFormProps = {
  form: UseFormReturn<IdeasFormValues>
  usage: Parameters<typeof IdeasUsage>[0]['state']
  /** Why asking is not possible now, besides the quota (which replaces the form). */
  block: 'offline' | 'cooldown' | null
  notice: NoticeData | null
  /** The API's message about the query, shown until a local one replaces it. */
  queryError: string | null
  seedOpen: boolean
  onToggleSeed: () => void
  onSubmit: (values: IdeasFormValues) => void
}

/** Screen 10a: usage, the query, how many ideas, what is sent, and the way to ask. */
export function IdeasForm({
  form,
  usage,
  block,
  notice,
  queryError,
  seedOpen,
  onToggleSeed,
  onSubmit,
}: IdeasFormProps) {
  const { register, control, setValue, handleSubmit } = form
  const [query, count] = useWatch({ control, name: ['query', 'count'] })
  const tooLong = query.length > QUERY_MAX
  const fieldError = tooLong ? queryTooLongText(query.length) : (queryError ?? undefined)

  const reason = block
    ? REASONS[block]
    : usage.status === 'loading'
      ? 'Cargando tus consultas…'
      : tooLong
        ? `Acortá la consulta a ${QUERY_MAX} caracteres o menos.`
        : null

  return (
    <form className={screenStyles.form} onSubmit={handleSubmit(onSubmit)} noValidate>
      {notice && <Notice {...notice} />}
      <IdeasUsage state={usage} />
      <TextAreaField
        label="¿Qué te gustaría hacer? (opcional)"
        placeholder="Ej.: algo con textura, para dos clases"
        hint={`Hasta ${QUERY_MAX} caracteres · ${query.length} / ${QUERY_MAX}`}
        error={fieldError}
        {...register('query')}
      />
      <SegmentedRadio
        legend="Cantidad de ideas"
        values={IDEA_COUNTS}
        value={count}
        onChange={(value) => setValue('count', value)}
      />
      <Notice
        kind="info"
        text="Qué se envía"
        footer="El nombre, las notas y el estado de tus piezas, sin tu nombre, email ni teléfono."
      />
      <div className={screenStyles.actions}>
        {reason ? (
          <DisabledReason primary label={ASK} reason={reason} />
        ) : (
          <button type="submit" className={screenStyles.button}>
            {ASK}
          </button>
        )}
        <button type="button" className={screenStyles.secondaryButton} onClick={onToggleSeed}>
          {seedOpen ? 'Ocultar ideas del taller' : 'Ver ideas del taller'}
        </button>
      </div>
      {seedOpen && <SeedIdeasSection focus />}
    </form>
  )
}

