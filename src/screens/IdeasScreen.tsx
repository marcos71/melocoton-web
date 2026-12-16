import { useCallback, useEffect, useRef, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { useAssistantUsageQuery, useSeedIdeasQuery } from '../api/assistant'
import { actionErrorText } from '../api/actionErrors'
import { neverArrived } from '../api/errors'
import { DisabledReason } from '../components/DisabledReason'
import { Notice } from '../components/Notice'
import { useBackTarget } from '../layout/backTarget'
import {
  DEFAULT_IDEA_COUNT,
  blockReason,
  ideasFormSchema,
  quotaNoticeText,
  renewalText,
  type IdeasFormValues,
} from '../lib/assistant'
import { useOnline } from '../lib/useOnline'
import styles from './Ideas.module.css'
import { IdeasForm } from './IdeasForm'
import { IdeasFallback, IdeasLoading, IdeasResult, SeedIdeasSection } from './IdeasOutcome'
import screenStyles from './Screen.module.css'
import { useIdeasRequest, type IdeasPhase } from './useIdeasRequest'

const ASK = 'Pedirle ideas al asistente'

/** 10e and the unavailable assistant: nothing to ask, so the workshop's ideas are offered instead. */
function IdeasBlocked({
  kind,
  quotaText,
  renewsOn,
  focusSeed,
}: {
  kind: 'quota' | 'unavailable'
  quotaText: string
  renewsOn: string | null
  focusSeed: boolean
}) {
  return (
    <div className={styles.section}>
      {kind === 'quota' ? (
        <Notice
          kind="info"
          text={quotaText}
          footer={`${renewsOn ? `${renewalText(renewsOn)} ` : ''}Mientras tanto, mirá las ideas del taller.`}
        />
      ) : (
        <Notice
          kind="warning"
          text="El asistente no está disponible ahora"
          footer="Mientras tanto, mirá las ideas del taller."
        />
      )}
      <DisabledReason
        primary
        label={ASK}
        reason={kind === 'quota' ? 'Ya usaste las consultas de este mes.' : 'El asistente no está disponible ahora.'}
      />
      <SeedIdeasSection focus={focusSeed} />
    </div>
  )
}

/** Screen 10, CU-IA1: the student asks the assistant for piece ideas, or reads the workshop's own. */
export function IdeasScreen() {
  useBackTarget({ to: '/pieces', label: 'Mis piezas' })
  const headingElement = useRef<HTMLHeadingElement | null>(null)
  // Stable, so React does not call it again (and move the focus) on every render.
  const headingRef = useCallback((element: HTMLHeadingElement | null) => {
    headingElement.current = element
    element?.focus()
  }, [])
  const online = useOnline()
  const usage = useAssistantUsageQuery()
  const seed = useSeedIdeasQuery()
  const { phase, cooldown, ask, cancel, backToForm } = useIdeasRequest()
  const [seedOpen, setSeedOpen] = useState(false)
  const form = useForm<IdeasFormValues>({
    resolver: zodResolver(ideasFormSchema),
    defaultValues: { query: '', count: DEFAULT_IDEA_COUNT },
  })

  // After a cancel the form comes back: the focus goes to the top, where the notice is.
  const cancelled = phase.kind === 'form' && phase.afterCancel
  useEffect(() => {
    if (cancelled) headingElement.current?.focus()
  }, [cancelled])

  function submit({ query, count }: IdeasFormValues) {
    const trimmed = query.trim()
    ask({ count, ...(trimmed === '' ? {} : { query: trimmed }) })
  }

  const block = blockReason({ usage: usage.data, online, cooldown })
  const usageState = usage.data
    ? ({ status: 'ready', usage: usage.data } as const)
    : usage.isError
      ? ({ status: 'error', error: usage.error, onRetry: () => void usage.refetch(), retrying: usage.isFetching } as const)
      : ({ status: 'loading' } as const)

  // Without the workshop's ideas to fall back on (their read failed), a failed call keeps the form and says why.
  const shown: IdeasPhase =
    phase.kind === 'failure' && seed.isError
      ? { kind: 'form', notice: { kind: 'error', text: actionErrorText(phase.error) }, queryError: null, afterCancel: false }
      : phase

  function body() {
    switch (shown.kind) {
      case 'loading':
        return <IdeasLoading onCancel={cancel} />
      case 'result':
        return <IdeasResult data={shown.data} onAgain={backToForm} />
      case 'failure':
        return <IdeasFallback neverArrived={neverArrived(shown.error)} onAgain={backToForm} />
      case 'quota':
        return (
          <IdeasBlocked
            kind="quota"
            quotaText={quotaNoticeText(usage.data, shown.renewsOn ?? usage.data?.renewsOn ?? null)}
            renewsOn={shown.renewsOn ?? usage.data?.renewsOn ?? null}
            focusSeed
          />
        )
      case 'form':
        if (block === 'quota' || block === 'unavailable') {
          return (
            <IdeasBlocked
              kind={block}
              quotaText={quotaNoticeText(usage.data, usage.data?.renewsOn ?? null)}
              renewsOn={usage.data?.renewsOn ?? null}
              focusSeed={false}
            />
          )
        }
        return (
          <IdeasForm
            form={form}
            usage={usageState}
            block={block}
            notice={shown.notice}
            queryError={shown.queryError}
            seedOpen={seedOpen}
            onToggleSeed={() => setSeedOpen((open) => !open)}
            onSubmit={submit}
          />
        )
    }
  }

  return (
    <section className={styles.page}>
      <h1
        ref={headingRef}
        tabIndex={-1}
        className={screenStyles.title}
      >
        Ideas
      </h1>
      {body()}
    </section>
  )
}

