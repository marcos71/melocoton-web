import { useEffect, useRef } from 'react'
import { Notice } from './Notice'

/**
 * The Error block of a failed action, drawn in place. It takes the focus when it shows (or its
 * text changes), so a dialog that closed because of the failure does not leave the focus behind.
 */
export function ActionError({ text, footer }: { text: string; footer?: string }) {
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    ref.current?.focus()
  }, [text])
  return (
    <div ref={ref} tabIndex={-1}>
      <Notice kind="error" text={text} footer={footer} />
    </div>
  )
}
