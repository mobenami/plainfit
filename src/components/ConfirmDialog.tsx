import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { Button } from './Button'
import styles from './ConfirmDialog.module.css'

interface ConfirmDialogProps {
  /** Text, or text with an embedded <bdi> (an email in a Hebrew title). */
  title: ReactNode
  children: ReactNode
  confirmLabel: string
  /** The safe choice. Focus starts here. */
  cancelLabel: string
  onConfirm: () => void
  onCancel: () => void
  confirmVariant?: 'primary' | 'danger'
  /** The confirm action is running: shows busy and ignores taps. */
  busy?: boolean
  /** A message shown with role="alert" when the confirm action failed. */
  error?: string | null
}

/**
 * A modal confirmation. It renders at the end of <body> and makes everything
 * else `inert`, so focus and taps stay inside. Focus starts on the safe
 * option, Escape cancels (not while busy), and focus returns to the control
 * that opened it, or to the screen's h1 if that control is gone. Render it
 * only while open.
 */
export function ConfirmDialog({
  title,
  children,
  confirmLabel,
  cancelLabel,
  onConfirm,
  onCancel,
  confirmVariant = 'primary',
  busy = false,
  error = null,
}: ConfirmDialogProps) {
  const titleId = useId()
  const cancelRef = useRef<HTMLButtonElement>(null)
  const onCancelRef = useRef(onCancel)
  const busyRef = useRef(busy)
  const [host] = useState(() => document.createElement('div'))

  useEffect(() => {
    onCancelRef.current = onCancel
    busyRef.current = busy
  })

  useEffect(() => {
    // Remember the opener before the page goes inert (which would blur it).
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null
    document.body.append(host)
    const background = [...document.body.children].filter(
      (el) => el !== host && !el.hasAttribute('inert'),
    )
    for (const el of background) el.setAttribute('inert', '')
    cancelRef.current?.focus()
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !busyRef.current) onCancelRef.current()
    }
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('keydown', onKey)
      for (const el of background) el.removeAttribute('inert')
      host.remove()
      // The confirm action may have replaced the opener (a new set screen):
      // then focus the screen's heading so keyboard users keep their place.
      if (opener?.isConnected) {
        opener.focus()
      } else {
        const heading = document.querySelector<HTMLElement>('main h1')
        if (heading) {
          heading.tabIndex = -1
          heading.focus()
        }
      }
    }
  }, [host])

  return createPortal(
    <div className={styles.backdrop}>
      <div role="dialog" aria-modal="true" aria-labelledby={titleId} className={styles.dialog}>
        <h2 id={titleId} className={styles.title}>
          {title}
        </h2>
        <div className={styles.body}>{children}</div>
        {error && (
          <p role="alert" className={styles.alert}>
            {error}
          </p>
        )}
        <div className={styles.actions}>
          <Button variant={confirmVariant} busy={busy} onClick={onConfirm}>
            {confirmLabel}
          </Button>
          <Button ref={cancelRef} variant="secondary" onClick={onCancel}>
            {cancelLabel}
          </Button>
        </div>
      </div>
    </div>,
    host,
  )
}
